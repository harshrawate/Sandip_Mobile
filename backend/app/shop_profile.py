"""Shop profile singleton access and the invoice header built from it."""
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.models.shop_profile import ShopProfile
from app.pdf import ShopInfo


def get_profile(db: Session) -> ShopProfile:
    p = db.get(ShopProfile, 1)
    if p is None:
        db.add(ShopProfile(id=1))
        try:
            db.commit()
        except IntegrityError:  # another request created it first
            db.rollback()
        p = db.get(ShopProfile, 1)
    return p


def display_phone(ten: str) -> str:
    return f"+91 {ten[:5]} {ten[5:]}"


def shop_info(db: Session) -> ShopInfo:
    """Invoice header: profile values win, settings fill any blank field."""
    p = get_profile(db)
    return ShopInfo(
        name=p.shop_name or settings.shop_name,
        address=p.address or settings.shop_address,
        phone=display_phone(p.phone) if p.phone else settings.shop_phone,
        gstin=settings.shop_gstin,
    )
