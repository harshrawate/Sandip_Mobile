from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import log_action
from app.db import get_session
from app.deps import require_role
from app.limiter import limiter
from app.models.booking import BookingStatus, VisitBooking
from app.models.catalog import Product
from app.models.user import Role, User
from app.phone import normalize_phone

public_router = APIRouter(prefix="/api/bookings", tags=["bookings"])
admin_router = APIRouter(prefix="/api/admin/bookings", tags=["admin-bookings"])

_staff = require_role(Role.admin, Role.employee)


class BookingIn(BaseModel):
    name: str = Field(max_length=100)
    phone: str
    product_id: int | None = None
    website: str | None = None  # honeypot

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name required")
        return v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        return normalize_phone(v)


class BookingPublicOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    status: BookingStatus
    created_at: datetime


class BookingOut(BookingPublicOut):
    product_id: int | None
    name: str
    phone: str
    note: str
    handled_by: int | None


class BookingPatch(BaseModel):
    status: BookingStatus | None = None
    note: str | None = Field(default=None, max_length=2000)


@public_router.post("", response_model=BookingPublicOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
def create_booking(request: Request, body: BookingIn, db: Session = Depends(get_session)):
    if body.website:
        return BookingPublicOut(id=0, status=BookingStatus.new, created_at=datetime.now(timezone.utc))
    if body.product_id is not None:
        p = db.get(Product, body.product_id)
        if p is None or p.is_hidden:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found")
    booking = VisitBooking(name=body.name, phone=body.phone, product_id=body.product_id)
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


@admin_router.get("", response_model=list[BookingOut])
def list_bookings(status: BookingStatus | None = None, db: Session = Depends(get_session),
                  _: User = Depends(_staff)):
    q = select(VisitBooking).order_by(VisitBooking.created_at.desc(), VisitBooking.id.desc())
    if status is not None:
        q = q.where(VisitBooking.status == status)
    return db.scalars(q).all()


@admin_router.patch("/{booking_id}", response_model=BookingOut)
def update_booking(booking_id: int, body: BookingPatch, db: Session = Depends(get_session),
                   user: User = Depends(_staff)):
    booking = db.get(VisitBooking, booking_id)
    if booking is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Booking not found")
    if body.status is not None:
        booking.status = body.status
    if body.note is not None:
        booking.note = body.note
    booking.handled_by = user.id
    log_action(db, user, "update", "booking", booking.id)
    db.commit()
    db.refresh(booking)
    return booking
