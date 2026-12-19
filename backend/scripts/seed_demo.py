"""Load demo users and products: python scripts/seed_demo.py (idempotent; refuses when APP_ENV=production)."""
import sys
import textwrap
import uuid
from decimal import Decimal
from pathlib import Path

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.catalog import Category, Product, ProductImage
from app.models.offer import Offer
from app.models.shop_profile import ShopProfile
from app.models.user import Role, User
from app.security import hash_password, normalize_email

CATEGORIES = [("Mobiles", "mobiles", 1), ("Accessories", "accessories", 2),
              ("Home Appliances", "home-appliances", 3)]
TINTS = {"mobiles": "#16a34a", "accessories": "#15803d", "home-appliances": "#22a35a"}

USERS = [
    ("Demo Admin", "admin@demo.local", "admin12345", Role.admin),
    ("Demo Staff", "staff@demo.local", "staff12345", Role.employee),
]


def _mobile(name, brand, price, mrp, ram, storage, battery, camera, desc, **kw):
    return dict(cat="mobiles", name=name, brand=brand, price=price, mrp=mrp, description=desc,
                specs={"RAM": ram, "Storage": storage, "Battery": battery, "Camera": camera}, **kw)


PRODUCTS = [
    _mobile("Samsung Galaxy M35 5G", "Samsung", "18999", "24999", "8 GB", "128 GB", "6000 mAh",
            "50 MP triple", "Big AMOLED display and a battery that lasts two days.", is_featured=True),
    _mobile("Redmi Note 13 Pro", "Redmi", "23999", "28999", "8 GB", "256 GB", "5100 mAh",
            "200 MP main", "Sharp 200 MP camera with fast 67W charging."),
    _mobile("Realme Narzo 70 Pro", "Realme", "16999", "19999", "8 GB", "128 GB", "5000 mAh",
            "50 MP Sony", "Smooth 120 Hz AMOLED screen at a friendly price."),
    _mobile("Vivo T3 5G", "Vivo", "17499", "21999", "8 GB", "128 GB", "5000 mAh",
            "50 MP dual", "Slim, light phone with a bright display.", is_available=False),
    _mobile("Apple iPhone 15", "Apple", "69900", "79900", "6 GB", "128 GB", "3349 mAh",
            "48 MP dual", "A16 Bionic chip with a great camera and USB-C.", is_featured=True),
    dict(cat="accessories", name="boAt Airdopes 141 Earbuds", brand="boAt", price="1299", mrp="4490",
         description="True wireless earbuds with 42 hours of playback.",
         specs={"Battery": "42 hours", "Connectivity": "Bluetooth 5.3", "Water resistance": "IPX4"}),
    dict(cat="accessories", name="Mi 20W Fast Charger", brand="Xiaomi", price="699", mrp="999",
         description="Compact 20W USB-C wall charger for quick top-ups.",
         specs={"Output": "20W", "Port": "USB-C", "Safety": "Over-current protection"}),
    dict(cat="accessories", name="Shockproof Back Cover", brand="Spigen", price="349", mrp="599",
         description="Clear shockproof cover with raised edges to protect the camera.",
         specs={"Material": "TPU", "Fit": "Universal 6.5 inch"}),
    dict(cat="accessories", name="Ambrane 10000 mAh Power Bank", brand="Ambrane", price="999",
         mrp="1799", description="Slim power bank with dual output and fast charging.",
         specs={"Capacity": "10000 mAh", "Ports": "USB-A + USB-C", "Output": "22.5W"}),
    dict(cat="home-appliances", name="LG 242 L Double Door Refrigerator", brand="LG", price="27990",
         mrp="34990", description="Frost-free double door fridge with smart inverter compressor.",
         specs={"Capacity": "242 L", "Rating": "3 star", "Warranty": "1 year + 10 years compressor"}),
    dict(cat="home-appliances", name="Samsung 7 kg Front Load Washing Machine", brand="Samsung",
         price="29490", mrp="38990",
         description="Front load washer with hygiene steam and quiet digital inverter motor.",
         specs={"Capacity": "7 kg", "Spin speed": "1200 rpm", "Rating": "5 star"}),
    dict(cat="home-appliances", name="Mi 43 inch 4K LED Smart TV", brand="Xiaomi", price="26999",
         mrp="39999", description="4K Ultra HD smart TV with Dolby Vision and built-in streaming apps.",
         specs={"Screen": "43 inch", "Resolution": "3840 x 2160", "Refresh rate": "60 Hz"},
        ),
]


OFFERS = [
    ("Festive sale: up to 30% off mobiles", "/c/mobiles", "#16a34a"),
    ("Free cover with every phone", "/c/accessories", "#15803d"),
    ("Home appliance exchange offer", None, "#22a35a"),
]

# Clearly fake owner so nobody mistakes it for real shop details.
OWNER = dict(owner_name="Demo Owner (placeholder)", owner_role="Owner",
             owner_message="This is placeholder text. Replace it from Admin > Shop profile.")


def _make_banner(title: str, tint: str, dest_dir: Path) -> str:
    img = Image.new("RGB", (1200, 525), tint)
    d = ImageDraw.Draw(img)
    font = ImageFont.load_default(size=64)
    d.multiline_text((600, 262), "\n".join(textwrap.wrap(title, width=26)), fill="white", font=font,
                     anchor="mm", align="center", spacing=16)
    dest_dir.mkdir(parents=True, exist_ok=True)
    fname = f"{uuid.uuid4().hex}.webp"
    img.save(dest_dir / fname, "WEBP", quality=85)
    return fname


def _slugify(name: str) -> str:
    import re
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def _make_image(name: str, tint: str, dest_dir: Path) -> str:
    img = Image.new("RGB", (800, 800), tint)
    d = ImageDraw.Draw(img)
    font = ImageFont.load_default(size=56)
    text = "\n".join(textwrap.wrap(name, width=16))
    d.multiline_text((400, 400), text, fill="white", font=font, anchor="mm", align="center", spacing=14)
    dest_dir.mkdir(parents=True, exist_ok=True)
    fname = f"{uuid.uuid4().hex}.webp"
    img.save(dest_dir / fname, "WEBP", quality=85)
    return fname


def run(db: Session, upload_dir: Path) -> dict[str, int]:
    if settings.app_env == "production":
        sys.exit("Refusing to seed demo data: APP_ENV=production")
    upload_dir = Path(upload_dir)
    counts = {"users": 0, "products": 0, "images": 0, "offers": 0, "profile": 0}

    for name, email, password, role in USERS:
        email = normalize_email(email)
        if db.scalar(select(User).where(User.email == email)) is None:
            db.add(User(name=name, email=email, password_hash=hash_password(password),
                        role=role, is_active=True))
            counts["users"] += 1

    cats: dict[str, Category] = {}
    for name, slug, order in CATEGORIES:
        c = db.scalar(select(Category).where(Category.slug == slug))
        if c is None:
            c = Category(name=name, slug=slug, sort_order=order)
            db.add(c)
        cats[slug] = c
    db.flush()

    written: list[Path] = []
    try:
        for spec in PRODUCTS:
            slug = _slugify(spec["name"])
            if db.scalar(select(Product.id).where(Product.slug == slug)) is not None:
                continue
            fname = _make_image(spec["name"], TINTS[spec["cat"]], upload_dir)
            written.append(upload_dir / fname)
            p = Product(
                category_id=cats[spec["cat"]].id, name=spec["name"], slug=slug, brand=spec["brand"],
                price=Decimal(spec["price"]), mrp=Decimal(spec["mrp"]), description=spec["description"],
                specs=spec["specs"], is_available=spec.get("is_available", True),
                is_featured=spec.get("is_featured", False),
            )
            p.images.append(ProductImage(file_path=fname, sort_order=0))
            db.add(p)
            counts["products"] += 1
            counts["images"] += 1
        for i, (title, link, tint) in enumerate(OFFERS):
            if db.scalar(select(Offer.id).where(Offer.title == title)) is not None:
                continue
            fname = _make_banner(title, tint, upload_dir)
            written.append(upload_dir / fname)
            db.add(Offer(title=title, link_url=link, image_path=fname, sort_order=i))
            counts["offers"] += 1
        profile = db.get(ShopProfile, 1)
        if profile is None:
            profile = ShopProfile(id=1)
            db.add(profile)
        if not profile.owner_name:  # never overwrite a configured owner
            for k, v in OWNER.items():
                setattr(profile, k, v)
            counts["profile"] = 1
        db.commit()
    except Exception:
        db.rollback()
        for f in written:
            f.unlink(missing_ok=True)
        raise
    return counts


def main() -> None:
    from app.db import engine
    with Session(engine) as db:
        counts = run(db, Path(settings.upload_dir))
    print(f"demo data ready: {counts}")
    print("admin: admin@demo.local / admin12345   staff: staff@demo.local / staff12345")


if __name__ == "__main__":
    main()
