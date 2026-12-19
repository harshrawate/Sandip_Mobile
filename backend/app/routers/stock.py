import calendar
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.audit import log_action
from app.db import get_session
from app.deps import require_role
from app.models.catalog import Product
from app.models.stock import StockEntry
from app.models.user import Role, User
from app.pagination import Page, page_params, paginate
from app.routers import dashboard

router = APIRouter(prefix="/api/admin/stock", tags=["admin-stock"])

_staff = require_role(Role.admin, Role.employee)
_admin = require_role(Role.admin)

ItemName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Quantity = Annotated[int, Field(gt=0, le=1_000_000)]
Cost = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]


class StockOut(BaseModel):
    id: int
    entry_date: date
    item_name: str
    product_id: int | None
    quantity: int
    unit_cost: Decimal
    supplier: str
    note: str
    created_by: int | None
    created_at: datetime

    model_config = {"from_attributes": True}


class StockCreate(BaseModel):
    entry_date: date
    item_name: ItemName
    product_id: int | None = None
    quantity: Quantity
    unit_cost: Cost = Decimal("0")
    supplier: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    note: str = ""


class StockUpdate(BaseModel):
    entry_date: date | None = None
    item_name: ItemName | None = None
    product_id: int | None = None
    quantity: Quantity | None = None
    unit_cost: Cost | None = None
    supplier: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    note: str | None = None


class ReportOut(BaseModel):
    from_: date = Field(serialization_alias="from")
    to: date
    total_items: int
    total_value: str
    entries: list[StockOut]

    model_config = {"populate_by_name": True}


def _esc(v: str) -> str:
    return v.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def period_bounds(period: str, d: date) -> tuple[date, date]:
    """Inclusive first and last day of the day / Monday-Sunday week / month containing d."""
    if period == "day":
        return d, d
    if period == "week":
        start = d - timedelta(days=d.weekday())
        return start, start + timedelta(days=6)
    return d.replace(day=1), d.replace(day=calendar.monthrange(d.year, d.month)[1])


def stock_total(db: Session, start: date, end: date) -> Decimal:
    """SUM(quantity * unit_cost) for entries dated start..end inclusive, computed in the DB."""
    return db.scalar(
        select(func.coalesce(func.sum(StockEntry.quantity * StockEntry.unit_cost), 0))
        .where(StockEntry.entry_date >= start, StockEntry.entry_date <= end)
    ) or Decimal(0)


def _check_date(d: date) -> None:
    # Typo guard: allow at most one day ahead of today in IST.
    if d > dashboard.now_ist().date() + timedelta(days=1):
        raise HTTPException(422, "Date is too far in the future")


def _check_product(db: Session, product_id: int | None) -> None:
    if product_id is not None and db.get(Product, product_id) is None:
        raise HTTPException(422, "Product not found")


def _get(db: Session, entry_id: int) -> StockEntry:
    e = db.get(StockEntry, entry_id)
    if e is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Stock entry not found")
    return e


_ORDER = (StockEntry.entry_date.desc(), StockEntry.id.desc())


@router.get("", response_model=list[StockOut])
def list_entries(date_from: date | None = None, date_to: date | None = None, q: str | None = None,
                 response: Response = None, page: Page = Depends(page_params),
                 db: Session = Depends(get_session), _: User = Depends(_staff)):
    stmt = select(StockEntry)
    if date_from:
        stmt = stmt.where(StockEntry.entry_date >= date_from)
    if date_to:
        stmt = stmt.where(StockEntry.entry_date <= date_to)
    if q and q.strip():
        like = f"%{_esc(q.strip())}%"
        stmt = stmt.where(or_(StockEntry.item_name.ilike(like, escape="\\"),
                              StockEntry.supplier.ilike(like, escape="\\")))
    return paginate(db, stmt.order_by(*_ORDER), page, response).all()


# Declared before "/{entry_id}" routes so "report" is never read as an id.
@router.get("/report", response_model=ReportOut, response_model_by_alias=True)
def report(period: Literal["day", "week", "month"], date: date | None = None,
           response: Response = None, page: Page = Depends(page_params),
           db: Session = Depends(get_session), _: User = Depends(_staff)):
    day = date or dashboard.now_ist().date()
    start, end = period_bounds(period, day)
    # Totals below cover the whole period; only the entries list is paged (X-Total-Count = all entries).
    entries = paginate(
        db,
        select(StockEntry).where(StockEntry.entry_date >= start, StockEntry.entry_date <= end)
        .order_by(*_ORDER),
        page, response,
    ).all()
    total_items = db.scalar(
        select(func.coalesce(func.sum(StockEntry.quantity), 0))
        .where(StockEntry.entry_date >= start, StockEntry.entry_date <= end)
    )
    return ReportOut(from_=start, to=end, total_items=int(total_items),
                     total_value=f"{stock_total(db, start, end):.2f}", entries=entries)


@router.post("", response_model=StockOut, status_code=status.HTTP_201_CREATED)
def create_entry(body: StockCreate, db: Session = Depends(get_session), user: User = Depends(_staff)):
    _check_date(body.entry_date)
    _check_product(db, body.product_id)
    e = StockEntry(**body.model_dump(), created_by=user.id)
    db.add(e)
    db.flush()
    log_action(db, user, "create", "stock_entry", e.id)
    db.commit()
    db.refresh(e)
    return e


@router.patch("/{entry_id}", response_model=StockOut)
def update_entry(entry_id: int, body: StockUpdate, db: Session = Depends(get_session),
                 user: User = Depends(_admin)):
    e = _get(db, entry_id)
    data = body.model_dump(exclude_unset=True)
    if data.get("entry_date"):
        _check_date(data["entry_date"])
    if data.get("product_id") is not None:
        _check_product(db, data["product_id"])
    for k, v in data.items():
        if v is not None or k == "product_id":
            setattr(e, k, v)
    log_action(db, user, "update", "stock_entry", e.id)
    db.commit()
    db.refresh(e)
    return e


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(entry_id: int, db: Session = Depends(get_session), user: User = Depends(_admin)):
    e = _get(db, entry_id)
    db.delete(e)
    log_action(db, user, "delete", "stock_entry", entry_id)
    db.commit()
