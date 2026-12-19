import io
from pathlib import Path

import pytest
from PIL import Image
from sqlalchemy import select

from app.config import settings
from app.models.audit import AuditLog
from app.models.catalog import Category, Product
from app.models.user import Role


@pytest.fixture(autouse=True)
def upload_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    return tmp_path


@pytest.fixture
def cat(db):
    c = Category(name="Mobiles", slug="mobiles", sort_order=1)
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


@pytest.fixture
def cat2(db):
    c = Category(name="Accessories", slug="accessories", sort_order=2)
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


@pytest.fixture
def add_product(db):
    def _add(category, name="Phone", brand="Acme", price="100.00", **kw):
        p = Product(category_id=category.id, name=name, slug=name.lower().replace(" ", "-"),
                    brand=brand, price=price, **kw)
        db.add(p)
        db.commit()
        db.refresh(p)
        return p

    return _add


def _png_bytes(w=50, h=50):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), "blue").save(buf, "PNG")
    return buf.getvalue()


def test_public_list_excludes_hidden(client, cat, add_product):
    add_product(cat, name="Visible")
    hidden = add_product(cat, name="Secret", is_hidden=True)
    names = [p["name"] for p in client.get("/api/products").json()]
    assert names == ["Visible"]
    assert client.get(f"/api/products/{hidden.slug}").status_code == 404


def test_filter_by_category_and_price_range(client, cat, cat2, add_product):
    add_product(cat, name="Cheap", price="50.00")
    add_product(cat, name="Mid", price="150.00")
    add_product(cat, name="Pricey", price="500.00")
    add_product(cat2, name="Case", price="150.00")
    r = client.get("/api/products", params={"category": "mobiles", "min_price": 100, "max_price": 200})
    assert [p["name"] for p in r.json()] == ["Mid"]


def test_search_q_matches_name_and_brand_case_insensitive(client, cat, add_product):
    add_product(cat, name="Galaxy S", brand="Samsung")
    add_product(cat, name="Pixel", brand="Google")
    add_product(cat, name="Samsung Charger", brand="Generic")
    assert {p["name"] for p in client.get("/api/products", params={"q": "samsung"}).json()} == {
        "Galaxy S", "Samsung Charger"}
    assert [p["name"] for p in client.get("/api/products", params={"q": "PIXEL"}).json()] == ["Pixel"]


def test_sort_price_asc(client, cat, add_product):
    add_product(cat, name="B", price="20.00")
    add_product(cat, name="A", price="10.00")
    add_product(cat, name="C", price="30.00")
    asc = [p["name"] for p in client.get("/api/products", params={"sort": "price_asc"}).json()]
    desc = [p["name"] for p in client.get("/api/products", params={"sort": "price_desc"}).json()]
    assert asc == ["A", "B", "C"]
    assert desc == ["C", "B", "A"]


def test_employee_cannot_delete_product_403(client, cat, add_product, make_user, auth_header):
    p = add_product(cat)
    emp = make_user(Role.employee)
    assert client.delete(f"/api/admin/products/{p.id}", headers=auth_header(emp)).status_code == 403
    admin = make_user(Role.admin)
    assert client.delete(f"/api/admin/products/{p.id}", headers=auth_header(admin)).status_code == 204


def test_slug_unique_generated_from_name(client, cat, make_user, auth_header):
    h = auth_header(make_user(Role.employee))
    body = {"category_id": cat.id, "name": "Redmi Note 12!", "price": "199.99", "mrp": "249.00"}
    a = client.post("/api/admin/products", json=body, headers=h)
    b = client.post("/api/admin/products", json=body, headers=h)
    assert a.status_code == 201 and b.status_code == 201
    assert a.json()["slug"] == "redmi-note-12"
    assert b.json()["slug"] == "redmi-note-12-2"
    assert a.json()["price"] == "199.99"


def test_mrp_below_price_422(client, cat, add_product, make_user, auth_header):
    h = auth_header(make_user(Role.admin))
    body = {"category_id": cat.id, "name": "X", "price": "100.00", "mrp": "90.00"}
    assert client.post("/api/admin/products", json=body, headers=h).status_code == 422
    p = add_product(cat, mrp="150.00")
    r = client.patch(f"/api/admin/products/{p.id}", json={"price": "200.00"}, headers=h)
    assert r.status_code == 422


def test_admin_routes_require_auth(client, cat, make_user, auth_header):
    assert client.get("/api/admin/products").status_code == 401
    assert client.get("/api/admin/products", headers=auth_header(make_user(Role.user))).status_code == 403


def test_audit_logged_for_create_update_delete(client, db, cat, make_user, auth_header):
    admin = make_user(Role.admin)
    h = auth_header(admin)
    pid = client.post("/api/admin/products", json={"category_id": cat.id, "name": "P", "price": "5"},
                      headers=h).json()["id"]
    client.patch(f"/api/admin/products/{pid}", json={"name": "P2"}, headers=h)
    client.delete(f"/api/admin/products/{pid}", headers=h)
    actions = [a.action for a in db.scalars(select(AuditLog).where(AuditLog.entity == "product").order_by(AuditLog.id))]
    assert actions == ["create", "update", "delete"]


def test_image_upload_order_serve_and_delete(client, cat, add_product, make_user, auth_header, upload_dir):
    p = add_product(cat)
    emp = auth_header(make_user(Role.employee))
    for _ in range(2):
        r = client.post(f"/api/admin/products/{p.id}/images", headers=emp,
                        files={"file": ("a.png", _png_bytes(), "image/png")})
        assert r.status_code == 201
    images = client.get(f"/api/products/{p.slug}").json()["images"]
    assert [i["sort_order"] for i in images] == [0, 1]
    assert len(list(Path(upload_dir).glob("*.webp"))) == 2
    bad = client.post(f"/api/admin/products/{p.id}/images", headers=emp,
                      files={"file": ("a.png", b"junk", "image/png")})
    assert bad.status_code == 422
    assert len(list(Path(upload_dir).glob("*"))) == 2
    assert client.delete(f"/api/admin/products/{p.id}/images/{images[0]['id']}", headers=emp).status_code == 403
    admin = auth_header(make_user(Role.admin))
    assert client.delete(f"/api/admin/products/{p.id}/images/{images[0]['id']}", headers=admin).status_code == 204
    assert len(list(Path(upload_dir).glob("*.webp"))) == 1


def test_categories_list(client, cat, cat2):
    assert [c["slug"] for c in client.get("/api/categories").json()] == ["mobiles", "accessories"]


def test_patch_null_price_ignored(client, cat, add_product, make_user, auth_header):
    p = add_product(cat, price="100.00")
    r = client.patch(f"/api/admin/products/{p.id}", json={"price": None, "name": "N"},
                     headers=auth_header(make_user(Role.admin)))
    assert r.status_code == 200
    assert r.json()["price"] == "100.00"


def test_like_wildcards_escaped(client, cat, add_product):
    add_product(cat, name="Plain")
    add_product(cat, name="100% Cotton")
    assert client.get("/api/products", params={"q": "%"}).json()[0]["name"] == "100% Cotton"
    assert len(client.get("/api/products", params={"q": "%"}).json()) == 1
    assert client.get("/api/products", params={"q": "_"}).json() == []
    assert client.get("/api/products", params={"brand": "%"}).json() == []


def test_delete_product_removes_image_files(client, cat, add_product, make_user, auth_header, upload_dir):
    p = add_product(cat)
    admin = auth_header(make_user(Role.admin))
    client.post(f"/api/admin/products/{p.id}/images", headers=admin,
                files={"file": ("a.png", _png_bytes(), "image/png")})
    assert len(list(Path(upload_dir).glob("*.webp"))) == 1
    assert client.delete(f"/api/admin/products/{p.id}", headers=admin).status_code == 204
    assert list(Path(upload_dir).iterdir()) == []
