import pytest
from sqlalchemy import select

from app.models.audit import AuditLog
from app.models.booking import BookingStatus, VisitBooking
from app.models.catalog import Category, Product
from app.models.user import Role


@pytest.fixture
def product(db):
    c = Category(name="Mobiles", slug="mobiles", sort_order=1)
    db.add(c)
    db.commit()
    p = Product(category_id=c.id, name="Phone", slug="phone", price=100)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def _body(**kw):
    return {"name": "Ravi", "phone": "+91 98765 43210", **kw}


def test_guest_can_book_returns_201_and_status_new(client, db, product):
    r = client.post("/api/bookings", json=_body(product_id=product.id))
    assert r.status_code == 201
    data = r.json()
    assert set(data) == {"id", "status", "created_at"}
    assert data["status"] == "new"
    b = db.scalar(select(VisitBooking))
    assert b.phone == "9876543210"
    assert b.product_id == product.id


def test_booking_without_product_ok(client):
    assert client.post("/api/bookings", json=_body()).status_code == 201


def test_booking_hidden_product_404(client, db, product):
    product.is_hidden = True
    db.commit()
    assert client.post("/api/bookings", json=_body(product_id=product.id)).status_code == 404


def test_booking_missing_product_404(client):
    assert client.post("/api/bookings", json=_body(product_id=999)).status_code == 404


def test_honeypot_filled_returns_201_but_stores_nothing(client, db):
    r = client.post("/api/bookings", json=_body(website="http://spam"))
    assert r.status_code == 201
    assert set(r.json()) == {"id", "status", "created_at"}
    assert db.scalar(select(VisitBooking)) is None


def test_blank_name_422(client):
    assert client.post("/api/bookings", json=_body(name="   ")).status_code == 422


def test_long_name_422(client):
    assert client.post("/api/bookings", json=_body(name="a" * 101)).status_code == 422


def test_invalid_phone_422(client):
    assert client.post("/api/bookings", json=_body(phone="12345")).status_code == 422


def test_rate_limited_after_5_per_minute_429(client):
    for _ in range(5):
        assert client.post("/api/bookings", json=_body()).status_code == 201
    assert client.post("/api/bookings", json=_body()).status_code == 429


def test_employee_updates_status_sets_handled_by(client, db, make_user, auth_header):
    emp = make_user(Role.employee)
    bid = client.post("/api/bookings", json=_body()).json()["id"]
    r = client.patch(f"/api/admin/bookings/{bid}", headers=auth_header(emp),
                     json={"status": "contacted", "note": "called"})
    assert r.status_code == 200
    assert r.json()["status"] == "contacted"
    assert r.json()["note"] == "called"
    assert r.json()["handled_by"] == emp.id
    db.expire_all()
    assert db.get(VisitBooking, bid).status == BookingStatus.contacted
    assert db.scalar(select(AuditLog).where(AuditLog.entity == "booking")) is not None


def test_admin_list_filter_newest_first(client, make_user, auth_header):
    adm = make_user(Role.admin)
    ids = [client.post("/api/bookings", json=_body()).json()["id"] for _ in range(2)]
    client.patch(f"/api/admin/bookings/{ids[0]}", headers=auth_header(adm), json={"status": "closed"})
    r = client.get("/api/admin/bookings", headers=auth_header(adm))
    assert [b["id"] for b in r.json()] == [ids[1], ids[0]]
    r = client.get("/api/admin/bookings?status=closed", headers=auth_header(adm))
    assert [b["id"] for b in r.json()] == [ids[0]]


def test_patch_missing_booking_404(client, make_user, auth_header):
    adm = make_user(Role.admin)
    assert client.patch("/api/admin/bookings/99", headers=auth_header(adm),
                        json={"status": "closed"}).status_code == 404


def test_plain_user_forbidden(client, make_user, auth_header):
    u = make_user(Role.user)
    assert client.get("/api/admin/bookings", headers=auth_header(u)).status_code == 403


def test_public_cannot_list_bookings_401(client):
    assert client.get("/api/admin/bookings").status_code == 401
