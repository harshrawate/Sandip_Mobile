from datetime import datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.audit import log_action
from app.db import get_session
from app.deps import require_role
from app.models.customer import Customer
from app.models.user import Role, User
from app.pagination import Page, page_params, paginate
from app.phone import normalize_phone

router = APIRouter(prefix="/api/admin/customers", tags=["admin-customers"])

_staff = require_role(Role.admin, Role.employee)
_admin = require_role(Role.admin)

class CustomerOut(BaseModel):
    id: int
    name: str
    phone: str
    address: str
    dues: Decimal
    note: str
    created_at: datetime

    model_config = {"from_attributes": True}


def _phone(v: str) -> str:
    try:
        return normalize_phone(v)
    except ValueError:
        raise ValueError("Invalid phone number")


class CustomerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    phone: str
    address: str = ""
    dues: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=2)
    note: str = ""

    @field_validator("phone")
    @classmethod
    def _p(cls, v):
        return _phone(v)


class CustomerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    phone: str | None = None
    address: str | None = None
    dues: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    note: str | None = None

    @field_validator("phone")
    @classmethod
    def _p(cls, v):
        return None if v is None else _phone(v)


class PaymentIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)


def _esc(v: str) -> str:
    return v.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _get(db: Session, customer_id: int, lock: bool = False) -> Customer:
    stmt = select(Customer).where(Customer.id == customer_id).execution_options(populate_existing=True)
    if lock:
        stmt = stmt.with_for_update()
    c = db.scalar(stmt)
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Customer not found")
    return c


def add_dues(db: Session, customer_id: int, amount: Decimal) -> Customer:
    """Add `amount` (may be negative, to reverse) to a customer's dues under a row lock.

    The result is clamped at 0. The caller commits.
    """
    c = _get(db, customer_id, lock=True)
    c.dues = max(Decimal(0), c.dues + amount)
    db.flush()
    return c


@router.get("", response_model=list[CustomerOut])
def list_customers(q: str | None = None, sort: Literal["dues_desc", "name"] = "name",
                   response: Response = None, page: Page = Depends(page_params),
                   db: Session = Depends(get_session), _: User = Depends(_staff)):
    stmt = select(Customer)
    if q:
        like = f"%{_esc(q.strip())}%"
        stmt = stmt.where(or_(Customer.name.ilike(like, escape="\\"),
                              Customer.phone.ilike(like, escape="\\")))
    order = ((Customer.dues.desc(), Customer.name.asc(), Customer.id.asc()) if sort == "dues_desc"
             else (Customer.name.asc(), Customer.id.asc()))
    return paginate(db, stmt.order_by(*order), page, response).all()


@router.post("", response_model=CustomerOut, status_code=status.HTTP_201_CREATED)
def create_customer(body: CustomerCreate, db: Session = Depends(get_session), user: User = Depends(_staff)):
    c = Customer(**body.model_dump())
    db.add(c)
    db.flush()
    log_action(db, user, "create", "customer", c.id)
    db.commit()
    db.refresh(c)
    return c


@router.patch("/{customer_id}", response_model=CustomerOut)
def update_customer(customer_id: int, body: CustomerUpdate, db: Session = Depends(get_session),
                    user: User = Depends(_staff)):
    c = _get(db, customer_id, lock=True)
    for k, v in body.model_dump(exclude_unset=True).items():
        if v is not None:
            setattr(c, k, v)
    log_action(db, user, "update", "customer", c.id)
    db.commit()
    db.refresh(c)
    return c


@router.delete("/{customer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_customer(customer_id: int, db: Session = Depends(get_session), user: User = Depends(_admin)):
    c = _get(db, customer_id)
    try:
        db.delete(c)
        log_action(db, user, "delete", "customer", customer_id)  # flushes the delete
        db.commit()
    except IntegrityError:
        # invoices.customer_id is ON DELETE RESTRICT
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "This customer has invoices and cannot be deleted") from None


@router.post("/{customer_id}/payment", response_model=CustomerOut)
def receive_payment(customer_id: int, body: PaymentIn, db: Session = Depends(get_session),
                    user: User = Depends(_staff)):
    c = _get(db, customer_id, lock=True)
    if body.amount > c.dues:
        raise HTTPException(422, "Payment is more than the dues")
    c.dues = c.dues - body.amount
    log_action(db, user, "payment", "customer", c.id)
    db.commit()
    db.refresh(c)
    return c
