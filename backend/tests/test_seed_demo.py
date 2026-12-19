from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.config import settings
from app.models.catalog import Category, Product, ProductImage
from app.models.user import Role, User
from scripts import seed_demo


def test_seed_creates_products_across_all_three_categories(db, tmp_path):
    counts = seed_demo.run(db, tmp_path)
    assert counts == {"users": 2, "products": 12, "images": 12, "offers": 3, "profile": 1}
    per_cat = dict(db.execute(
        select(Category.slug, func.count(Product.id))
        .join(Product, Product.category_id == Category.id).group_by(Category.slug)).all())
    assert per_cat == {"mobiles": 5, "accessories": 4, "home-appliances": 3}
    prods = db.scalars(select(Product)).all()
    assert sum(p.is_featured for p in prods) == 2
    assert sum(not p.is_available for p in prods) == 1
    assert all(p.mrp >= p.price for p in prods)
    roles = {u.email: u.role for u in db.scalars(select(User)).all()}
    assert roles == {"admin@demo.local": Role.admin, "staff@demo.local": Role.employee}


def test_seed_is_idempotent_second_run_adds_nothing(db, tmp_path):
    seed_demo.run(db, tmp_path)
    again = seed_demo.run(db, tmp_path)
    assert again == {"users": 0, "products": 0, "images": 0, "offers": 0, "profile": 0}
    assert db.scalar(select(func.count(Product.id))) == 12
    assert db.scalar(select(func.count(ProductImage.id))) == 12
    assert len(list(tmp_path.glob("*.webp"))) == 15


def test_seed_refuses_in_production(db, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    with pytest.raises(SystemExit) as e:
        seed_demo.run(db, tmp_path)
    assert e.value.code != 0
    assert db.scalar(select(func.count(Product.id))) == 0
    assert db.scalar(select(func.count(User.id))) == 0
    assert list(tmp_path.iterdir()) == []


def test_seeded_products_visible_on_public_list_and_have_images(client, db, tmp_path):
    seed_demo.run(db, tmp_path)
    items = client.get("/api/products").json()
    assert len(items) == 12
    for p in items:
        assert len(p["images"]) == 1
        assert p["images"][0]["url"].startswith("/uploads/")
        assert (Path(tmp_path) / p["images"][0]["url"].removeprefix("/uploads/")).is_file()


def test_seed_adds_offers_and_keeps_configured_owner(db, tmp_path):
    from app.models.offer import Offer
    from app.models.shop_profile import ShopProfile
    seed_demo.run(db, tmp_path)
    assert db.scalar(select(func.count(Offer.id))) == 3
    assert "placeholder" in db.get(ShopProfile, 1).owner_name.lower()
    db.get(ShopProfile, 1).owner_name = "Real Person"
    db.commit()
    seed_demo.run(db, tmp_path)
    assert db.get(ShopProfile, 1).owner_name == "Real Person"
