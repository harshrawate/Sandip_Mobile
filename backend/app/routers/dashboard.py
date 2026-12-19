from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.deps import require_role
from app.models.booking import BookingStatus, VisitBooking
from app.models.catalog import Product
from app.models.customer import Customer
from app.models.invoice import Invoice, InvoiceStatus
from app.models.stock import StockEntry
from app.models.user import Role, User

router = APIRouter(prefix="/api/admin/dashboard", tags=["admin-dashboard"])

_staff = require_role(Role.admin, Role.employee)

IST = timezone(timedelta(hours=5, minutes=30))  # India has no DST


class LatestBooking(BaseModel):
    id: int
    name: str
    phone: str
    product_name: str | None
    status: BookingStatus
    created_at: datetime


class DashboardOut(BaseModel):
    new_bookings_today: int
    bookings_waiting: int
    total_dues: str
    stock_in_this_month: str
    invoices_this_month: str
    latest_bookings: list[LatestBooking]


def now_ist() -> datetime:
    return datetime.now(IST)


def ist_bounds(now: datetime) -> tuple[datetime, datetime]:
    """Start of the IST day and IST month containing `now`, as UTC instants."""
    day_start = now.astimezone(IST).replace(hour=0, minute=0, second=0, microsecond=0)
    month_start = day_start.replace(day=1)
    return day_start.astimezone(timezone.utc), month_start.astimezone(timezone.utc)


def _money(value: Decimal) -> str:
    return f"{value:.2f}"


def total_dues(db: Session) -> str:
    return _money(db.scalar(select(func.coalesce(func.sum(Customer.dues), 0))) or Decimal(0))


def stock_in_this_month(db: Session, month_start: datetime) -> str:
    # month_start is the IST month start as a UTC instant; entry_date is a plain IST date.
    first = month_start.astimezone(IST).date()
    nxt = first.replace(year=first.year + 1, month=1) if first.month == 12 else first.replace(month=first.month + 1)
    total = db.scalar(
        select(func.coalesce(func.sum(StockEntry.quantity * StockEntry.unit_cost), 0))
        .where(StockEntry.entry_date >= first, StockEntry.entry_date < nxt)
    )
    return _money(Decimal(total or 0))


def invoices_this_month(db: Session, month_start: datetime) -> str:
    # Active (not cancelled) invoices dated in the current IST month.
    first = month_start.astimezone(IST).date()
    nxt = first.replace(year=first.year + 1, month=1) if first.month == 12 else first.replace(month=first.month + 1)
    total = db.scalar(
        select(func.coalesce(func.sum(Invoice.total), 0))
        .where(Invoice.status == InvoiceStatus.active, Invoice.date >= first, Invoice.date < nxt)
    )
    return _money(Decimal(total or 0))


@router.get("", response_model=DashboardOut)
def dashboard(db: Session = Depends(get_session), _: User = Depends(_staff)):
    day_start, month_start = ist_bounds(now_ist())

    today = db.scalar(
        select(func.count()).select_from(VisitBooking).where(VisitBooking.created_at >= day_start)
    )
    waiting = db.scalar(
        select(func.count()).select_from(VisitBooking).where(VisitBooking.status == BookingStatus.new)
    )
    rows = db.execute(
        select(VisitBooking, Product.name)
        .outerjoin(Product, VisitBooking.product_id == Product.id)
        .order_by(VisitBooking.created_at.desc(), VisitBooking.id.desc())
        .limit(5)
    ).all()
    return DashboardOut(
        new_bookings_today=today or 0,
        bookings_waiting=waiting or 0,
        total_dues=total_dues(db),
        stock_in_this_month=stock_in_this_month(db, month_start),
        invoices_this_month=invoices_this_month(db, month_start),
        latest_bookings=[
            LatestBooking(id=b.id, name=b.name, phone=b.phone, product_name=pname,
                          status=b.status, created_at=b.created_at)
            for b, pname in rows
        ],
    )
