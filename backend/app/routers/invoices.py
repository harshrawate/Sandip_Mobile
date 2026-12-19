from datetime import date as Date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.audit import log_action
from app.config import settings
from app.db import get_session
from app.deps import require_role
from app.invoice_math import ItemIn, compute
from app.models.customer import Customer
from app.models.invoice import Invoice, InvoiceItem, InvoiceStatus, invoice_number_seq
from app.models.user import Role, User
from app.pagination import Page, page_params, paginate
from app.pdf import ShopInfo, render_invoice
from app.routers import dashboard
from app.routers.customers import _get as _get_customer, add_dues

router = APIRouter(prefix="/api/admin/invoices", tags=["admin-invoices"])

_staff = require_role(Role.admin, Role.employee)
_admin = require_role(Role.admin)

Money = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]
MAX_AMOUNT = Decimal("9999999999.99")  # largest value NUMERIC(12,2) can hold


class InvoiceCreate(BaseModel):
    customer_id: int
    date: Date | None = None
    items: list[ItemIn] = Field(min_length=1, max_length=100)
    discount: Money = Decimal("0")
    amount_paid: Money = Decimal("0")
    add_remainder_to_dues: bool = False


class ItemOut(BaseModel):
    id: int
    description: str
    quantity: int
    unit_price: Decimal
    tax_rate: Decimal
    line_subtotal: Decimal
    line_tax: Decimal
    position: int

    model_config = {"from_attributes": True}


class InvoiceSummary(BaseModel):
    id: int
    number: str
    customer_id: int
    customer_name: str
    customer_phone: str
    date: Date
    subtotal: Decimal
    discount: Decimal
    tax_total: Decimal
    total: Decimal
    amount_paid: Decimal
    add_remainder_to_dues: bool
    dues_added: Decimal
    status: InvoiceStatus
    created_by: int | None
    created_at: datetime
    cancelled_at: datetime | None


class InvoiceDetail(InvoiceSummary):
    customer_address: str
    items: list[ItemOut]


def _summary(inv: Invoice) -> dict:
    d = {k: getattr(inv, k) for k in InvoiceSummary.model_fields
         if k not in ("customer_name", "customer_phone")}
    d["customer_name"] = inv.customer.name
    d["customer_phone"] = inv.customer.phone
    return d


def _detail(inv: Invoice) -> InvoiceDetail:
    return InvoiceDetail(**_summary(inv), customer_address=inv.customer.address,
                         items=[ItemOut.model_validate(i) for i in inv.items])


def _esc(v: str) -> str:
    return v.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _get(db: Session, invoice_id: int, lock: bool = False) -> Invoice:
    stmt = select(Invoice).where(Invoice.id == invoice_id).options(selectinload(Invoice.items))
    if lock:
        stmt = stmt.with_for_update(of=Invoice).execution_options(populate_existing=True)
    inv = db.scalar(stmt)
    if inv is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invoice not found")
    return inv


@router.get("", response_model=list[InvoiceSummary])
def list_invoices(customer_id: int | None = None, status_: InvoiceStatus | None = Query(None, alias="status"),
                  date_from: Date | None = None, date_to: Date | None = None, q: str | None = None,
                  response: Response = None, page: Page = Depends(page_params),
                  db: Session = Depends(get_session), _: User = Depends(_staff)):
    stmt = select(Invoice).join(Customer, Invoice.customer_id == Customer.id)
    if customer_id is not None:
        stmt = stmt.where(Invoice.customer_id == customer_id)
    if status_ is not None:
        stmt = stmt.where(Invoice.status == status_)
    if date_from:
        stmt = stmt.where(Invoice.date >= date_from)
    if date_to:
        stmt = stmt.where(Invoice.date <= date_to)
    if q and q.strip():
        like = f"%{_esc(q.strip())}%"
        stmt = stmt.where(or_(Invoice.number.ilike(like, escape="\\"), Customer.name.ilike(like, escape="\\")))
    rows = paginate(db, stmt.order_by(Invoice.date.desc(), Invoice.id.desc()), page, response).unique().all()
    return [_summary(i) for i in rows]


@router.post("", response_model=InvoiceDetail, status_code=status.HTTP_201_CREATED)
def create_invoice(body: InvoiceCreate, db: Session = Depends(get_session), user: User = Depends(_staff)):
    today = dashboard.now_ist().date()
    day = body.date or today
    if day > today + timedelta(days=1):
        raise HTTPException(422, "Date is too far in the future")

    totals = compute(body.items, body.discount)
    if body.discount > totals.subtotal + totals.tax_total:
        raise HTTPException(422, "Discount is more than the invoice amount")
    if totals.subtotal + totals.tax_total > MAX_AMOUNT:
        raise HTTPException(422, "Invoice amount is too large")
    if body.amount_paid > totals.total:
        raise HTTPException(422, "Amount paid is more than the total")

    remainder = totals.total - body.amount_paid
    dues_added = remainder if (body.add_remainder_to_dues and remainder > 0) else Decimal("0.00")

    # Everything below is one transaction: a failure anywhere rolls back the invoice, its items and the
    # dues change. A rolled-back nextval is not returned, so numbers can have gaps.
    # Lock the customer row BEFORE inserting the invoice: the insert's FK check takes a shared row lock, and
    # upgrading it afterwards deadlocks two concurrent creates for the same customer.
    # Always lock (even when adding no dues) so a concurrent customer delete gives a clean 404.
    customer = _get_customer(db, body.customer_id, lock=True)
    if dues_added > 0:
        if customer.dues + dues_added > MAX_AMOUNT:
            raise HTTPException(422, "Customer dues would be too large")
        add_dues(db, body.customer_id, dues_added)
    number = f"INV-{db.scalar(invoice_number_seq.next_value()):04d}"
    inv = Invoice(
        number=number, customer_id=body.customer_id, date=day, subtotal=totals.subtotal,
        discount=body.discount, tax_total=totals.tax_total, total=totals.total,
        amount_paid=body.amount_paid, add_remainder_to_dues=body.add_remainder_to_dues,
        dues_added=dues_added, created_by=user.id,
        items=[InvoiceItem(description=it.description, quantity=it.quantity, unit_price=it.unit_price,
                           tax_rate=it.tax_rate, line_subtotal=ln.line_subtotal, line_tax=ln.line_tax,
                           position=pos)
               for pos, (it, ln) in enumerate(zip(body.items, totals.lines))],
    )
    db.add(inv)
    db.flush()
    log_action(db, user, "create", "invoice", inv.id)
    db.commit()
    return _detail(_get(db, inv.id))


@router.get("/{invoice_id}", response_model=InvoiceDetail)
def get_invoice(invoice_id: int, db: Session = Depends(get_session), _: User = Depends(_staff)):
    return _detail(_get(db, invoice_id))


@router.get("/{invoice_id}/pdf")
def invoice_pdf(invoice_id: int, db: Session = Depends(get_session), _: User = Depends(_staff)):
    inv = _get(db, invoice_id)
    shop = ShopInfo(name=settings.shop_name, address=settings.shop_address, phone=settings.shop_phone,
                    gstin=settings.shop_gstin)
    return Response(render_invoice(inv, shop), media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="{inv.number}.pdf"'})


@router.post("/{invoice_id}/cancel", response_model=InvoiceDetail)
def cancel_invoice(invoice_id: int, db: Session = Depends(get_session), user: User = Depends(_admin)):
    inv = _get(db, invoice_id, lock=True)
    if inv.status == InvoiceStatus.cancelled:
        raise HTTPException(status.HTTP_409_CONFLICT, "Invoice is already cancelled")
    if inv.dues_added > 0:
        add_dues(db, inv.customer_id, -inv.dues_added)  # clamped at 0
    inv.status = InvoiceStatus.cancelled
    inv.cancelled_at = datetime.now(timezone.utc)
    log_action(db, user, "cancel", "invoice", inv.id)
    db.commit()
    return _detail(_get(db, inv.id))
