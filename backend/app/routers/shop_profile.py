from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.audit import log_action
from app.config import settings
from app.db import get_session
from app.deps import require_role
from app.images import save_image
from app.models.shop_profile import ShopProfile
from app.models.user import Role, User
from app.schemas.shop_profile import ShopProfileOut, ShopProfileUpdate
from app.shop_profile import get_profile

public_router = APIRouter(prefix="/api/shop-profile", tags=["shop-profile"])
admin_router = APIRouter(prefix="/api/admin/shop-profile", tags=["admin-shop-profile"])

_admin = require_role(Role.admin)
_FIELDS = ("shop_name", "tagline", "phone", "whatsapp", "address", "hours", "map_url", "about_text",
           "owner_name", "owner_role", "owner_message")


def _out(p: ShopProfile) -> ShopProfileOut:
    return ShopProfileOut(**{f: getattr(p, f) for f in _FIELDS},
                          owner_photo_url=f"/uploads/{p.owner_photo}" if p.owner_photo else None)


def _remove_file(name: str | None) -> None:
    if name:
        (Path(settings.upload_dir) / name).unlink(missing_ok=True)


@public_router.get("", response_model=ShopProfileOut)
def read_public(db: Session = Depends(get_session)):
    return _out(get_profile(db))


@admin_router.get("", response_model=ShopProfileOut)
def read_admin(db: Session = Depends(get_session), _: User = Depends(_admin)):
    return _out(get_profile(db))


def _update(body: ShopProfileUpdate, db: Session, user: User) -> ShopProfileOut:
    p = get_profile(db)
    for k, v in body.model_dump(exclude_unset=True).items():
        if v is None:
            continue
        if k == "owner_role" and not v:
            v = "Owner"
        setattr(p, k, v)
    log_action(db, user, "update", "shop_profile", 1)
    db.commit()
    return _out(p)


@admin_router.patch("", response_model=ShopProfileOut)
def patch_profile(body: ShopProfileUpdate, db: Session = Depends(get_session), user: User = Depends(_admin)):
    return _update(body, db, user)


@admin_router.put("", response_model=ShopProfileOut)
def put_profile(body: ShopProfileUpdate, db: Session = Depends(get_session), user: User = Depends(_admin)):
    return _update(body, db, user)


@admin_router.post("/owner-photo", response_model=ShopProfileOut)
def upload_owner_photo(file: UploadFile = File(...), db: Session = Depends(get_session),
                       user: User = Depends(_admin)):
    p = get_profile(db)
    try:
        name = save_image(file, Path(settings.upload_dir))
    except ValueError as e:
        raise HTTPException(422, str(e))
    old, p.owner_photo = p.owner_photo, name
    log_action(db, user, "update", "shop_profile", 1)
    try:
        db.commit()
    except Exception:
        db.rollback()
        _remove_file(name)
        raise
    _remove_file(old)
    return _out(p)


@admin_router.delete("/owner-photo", status_code=status.HTTP_204_NO_CONTENT)
def delete_owner_photo(db: Session = Depends(get_session), user: User = Depends(_admin)):
    p = get_profile(db)
    old, p.owner_photo = p.owner_photo, None
    log_action(db, user, "update", "shop_profile", 1)
    db.commit()
    _remove_file(old)
