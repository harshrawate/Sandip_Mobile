from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.audit import log_action
from app.config import settings
from app.db import get_session
from app.deps import require_role
from app.images import save_image
from app.models.offer import Offer
from app.models.user import Role, User
from app.pagination import Page, page_params, paginate
from app.schemas.offer import MoveIn, OfferAdmin, OfferCreate, OfferPublic, OfferUpdate, ReorderIn

public_router = APIRouter(prefix="/api/offers", tags=["offers"])
admin_router = APIRouter(prefix="/api/admin/offers", tags=["admin-offers"])

_staff = require_role(Role.admin, Role.employee)
_admin = require_role(Role.admin)
_IST = timezone(timedelta(hours=5, minutes=30))
_ORDER = (Offer.sort_order.asc(), Offer.id.asc())


def today_ist(now: datetime | None = None) -> date:
    return (now or datetime.now(timezone.utc)).astimezone(_IST).date()


def _url(path: str) -> str:
    return f"/uploads/{path}"


def _pub(o: Offer) -> OfferPublic:
    return OfferPublic(id=o.id, title=o.title, image_url=_url(o.image_path), link_url=o.link_url)


def _adm(o: Offer) -> OfferAdmin:
    return OfferAdmin(id=o.id, title=o.title, image_url=_url(o.image_path), link_url=o.link_url,
                      starts_on=o.starts_on, ends_on=o.ends_on, is_active=o.is_active,
                      sort_order=o.sort_order, created_at=o.created_at)


def _remove_file(name: str | None) -> None:
    if name:
        (Path(settings.upload_dir) / name).unlink(missing_ok=True)


def _get(db: Session, offer_id: int) -> Offer:
    o = db.get(Offer, offer_id)
    if o is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Offer not found")
    return o


def _save(file: UploadFile) -> str:
    try:
        return save_image(file, Path(settings.upload_dir))
    except ValueError as e:
        raise HTTPException(422, str(e))


@public_router.get("", response_model=list[OfferPublic])
def list_public(db: Session = Depends(get_session)):
    today = today_ist()
    stmt = (select(Offer).where(Offer.is_active.is_(True))
            .where((Offer.starts_on.is_(None)) | (Offer.starts_on <= today))
            .where((Offer.ends_on.is_(None)) | (Offer.ends_on >= today))
            .order_by(*_ORDER).limit(20))
    return [_pub(o) for o in db.scalars(stmt)]


@admin_router.get("", response_model=list[OfferAdmin])
def admin_list(response: Response, page: Page = Depends(page_params), db: Session = Depends(get_session),
               _: User = Depends(_staff)):
    return [_adm(o) for o in paginate(db, select(Offer).order_by(*_ORDER), page, response).all()]


@admin_router.post("", response_model=OfferAdmin, status_code=status.HTTP_201_CREATED)
def create_offer(
    title: str = Form(...), link_url: str = Form(""), starts_on: str = Form(""), ends_on: str = Form(""),
    is_active: bool = Form(True), file: UploadFile = File(...),
    db: Session = Depends(get_session), user: User = Depends(_staff),
):
    try:
        body = OfferCreate(title=title, link_url=link_url or None, starts_on=starts_on or None,
                           ends_on=ends_on or None, is_active=is_active)
    except ValidationError as e:
        raise HTTPException(422, "; ".join(f"{err['loc'][0] if err['loc'] else 'body'}: {err['msg']}"
                                           for err in e.errors()))
    name = _save(file)
    try:
        nxt = db.scalar(select(func.max(Offer.sort_order)))
        o = Offer(**body.model_dump(), image_path=name, sort_order=0 if nxt is None else nxt + 1)
        db.add(o)
        db.flush()
        log_action(db, user, "create", "offer", o.id)
        db.commit()
    except Exception:
        db.rollback()
        _remove_file(name)
        raise
    return _adm(o)


@admin_router.post("/reorder", status_code=status.HTTP_204_NO_CONTENT)
def reorder(body: ReorderIn, db: Session = Depends(get_session), user: User = Depends(_staff)):
    offers = {o.id: o for o in db.scalars(select(Offer))}
    if len(set(body.ids)) != len(body.ids) or set(body.ids) != set(offers):
        raise HTTPException(422, "ids must list every offer exactly once")
    for i, oid in enumerate(body.ids):
        offers[oid].sort_order = i
    log_action(db, user, "update", "offer", None)
    db.commit()


@admin_router.post("/{offer_id}/move", response_model=list[OfferAdmin])
def move(offer_id: int, body: MoveIn, db: Session = Depends(get_session), user: User = Depends(_staff)):
    _get(db, offer_id)
    offers = list(db.scalars(select(Offer).order_by(*_ORDER)))
    i = next(n for n, o in enumerate(offers) if o.id == offer_id)
    j = i - 1 if body.direction == "up" else i + 1
    if 0 <= j < len(offers):
        offers[i], offers[j] = offers[j], offers[i]
    for n, o in enumerate(offers):
        o.sort_order = n
    log_action(db, user, "update", "offer", offer_id)
    db.commit()
    return [_adm(o) for o in offers]


@admin_router.patch("/{offer_id}", response_model=OfferAdmin)
def update_offer(offer_id: int, body: OfferUpdate, db: Session = Depends(get_session),
                 user: User = Depends(_staff)):
    o = _get(db, offer_id)
    data = body.model_dump(exclude_unset=True)
    for k in ("title", "is_active", "sort_order"):
        if k in data and data[k] is None:
            del data[k]
    start = data["starts_on"] if "starts_on" in data else o.starts_on
    end = data["ends_on"] if "ends_on" in data else o.ends_on
    if start and end and end < start:
        raise HTTPException(422, "ends_on must not be before starts_on")
    for k, v in data.items():
        setattr(o, k, v)
    log_action(db, user, "update", "offer", o.id)
    db.commit()
    return _adm(o)


@admin_router.post("/{offer_id}/image", response_model=OfferAdmin)
def replace_image(offer_id: int, file: UploadFile = File(...), db: Session = Depends(get_session),
                  user: User = Depends(_staff)):
    o = _get(db, offer_id)
    name = _save(file)
    old, o.image_path = o.image_path, name
    log_action(db, user, "update", "offer", o.id)
    try:
        db.commit()
    except Exception:
        db.rollback()
        _remove_file(name)
        raise
    _remove_file(old)
    return _adm(o)


@admin_router.delete("/{offer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_offer(offer_id: int, db: Session = Depends(get_session), user: User = Depends(_admin)):
    o = _get(db, offer_id)
    name = o.image_path
    db.delete(o)
    log_action(db, user, "delete", "offer", offer_id)
    db.commit()
    _remove_file(name)
