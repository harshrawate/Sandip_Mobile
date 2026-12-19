from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy.orm import Session

from app.audit import log_action
from app.db import get_session
from app.deps import require_admin
from app.images import commit_or_discard, remove_upload, store_upload
from app.models.shop_profile import ShopProfile
from app.models.user import User
from app.schemas.shop_profile import ShopProfileOut, ShopProfileUpdate
from app.shop_profile import get_profile

public_router = APIRouter(prefix="/api/shop-profile", tags=["shop-profile"])
admin_router = APIRouter(prefix="/api/admin/shop-profile", tags=["admin-shop-profile"])

_FIELDS = ("shop_name", "tagline", "phone", "whatsapp", "address", "hours", "map_url", "about_text",
           "owner_name", "owner_role", "owner_message")


def _out(p: ShopProfile) -> ShopProfileOut:
    return ShopProfileOut(**{f: getattr(p, f) for f in _FIELDS},
                          owner_photo_url=f"/uploads/{p.owner_photo}" if p.owner_photo else None)


@public_router.get("", response_model=ShopProfileOut)
def read_public(db: Session = Depends(get_session)):
    return _out(get_profile(db))


@admin_router.get("", response_model=ShopProfileOut)
def read_admin(db: Session = Depends(get_session), _: User = Depends(require_admin)):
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
def patch_profile(body: ShopProfileUpdate, db: Session = Depends(get_session), user: User = Depends(require_admin)):
    return _update(body, db, user)


@admin_router.put("", response_model=ShopProfileOut)
def put_profile(body: ShopProfileUpdate, db: Session = Depends(get_session), user: User = Depends(require_admin)):
    return _update(body, db, user)


@admin_router.post("/owner-photo", response_model=ShopProfileOut)
def upload_owner_photo(file: UploadFile = File(...), db: Session = Depends(get_session),
                       user: User = Depends(require_admin)):
    p = get_profile(db)
    name = store_upload(file)
    old, p.owner_photo = p.owner_photo, name
    log_action(db, user, "update", "shop_profile", 1)
    commit_or_discard(db, name)
    remove_upload(old)
    return _out(p)


@admin_router.delete("/owner-photo", status_code=status.HTTP_204_NO_CONTENT)
def delete_owner_photo(db: Session = Depends(get_session), user: User = Depends(require_admin)):
    p = get_profile(db)
    old, p.owner_photo = p.owner_photo, None
    log_action(db, user, "update", "shop_profile", 1)
    db.commit()
    remove_upload(old)
