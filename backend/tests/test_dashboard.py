from datetime import datetime, timedelta, timezone

from app.models.booking import BookingStatus, VisitBooking
from app.models.catalog import Category, Product
from app.models.user import Role

IST = timezone(timedelta(hours=5, minutes=30))


def _booking(db, created_at, status=BookingStatus.new, product_id=None, name="Ravi"):
    b = VisitBooking(name=name, phone="9876543210", status=status,
                     created_at=created_at, product_id=product_id)
    db.add(b)
    db.commit()
    return b


def test_dashboard_counts_today_bookings_only(client, db, make_user, auth_header):
    now_ist = datetime.now(IST)
    start_today = now_ist.replace(hour=0, minute=0, second=0, microsecond=0)
    _booking(db, start_today + timedelta(seconds=1))
    _booking(db, start_today - timedelta(seconds=1), status=BookingStatus.contacted)
    _booking(db, start_today - timedelta(days=2))
    staff = make_user(Role.employee)
    r = client.get("/api/admin/dashboard", headers=auth_header(staff))
    assert r.status_code == 200
    body = r.json()
    assert body["new_bookings_today"] == 1
    assert body["bookings_waiting"] == 2
    assert body["total_dues"] == "0.00"
    assert body["stock_in_this_month"] == "0.00"
    assert body["invoices_this_month"] == "0.00"
    assert len(body["latest_bookings"]) == 3


def test_dashboard_today_uses_ist_not_utc(client, db, make_user, auth_header):
    """Created just before IST midnight is yesterday in IST even if same UTC day."""
    now_ist = datetime.now(IST)
    start_today = now_ist.replace(hour=0, minute=0, second=0, microsecond=0)
    # 00:01 IST today is 18:31 UTC the previous day: counts as today in IST.
    _booking(db, (start_today + timedelta(minutes=1)).astimezone(timezone.utc))
    # 23:59 IST yesterday is 18:29 UTC yesterday: not today.
    _booking(db, (start_today - timedelta(minutes=1)).astimezone(timezone.utc))
    staff = make_user(Role.admin)
    r = client.get("/api/admin/dashboard", headers=auth_header(staff))
    assert r.json()["new_bookings_today"] == 1


def test_dashboard_latest_bookings_newest_five_with_product(client, db, make_user, auth_header):
    cat = Category(name="Phones", slug="phones")
    db.add(cat)
    db.flush()
    p = Product(name="Galaxy", slug="galaxy", category_id=cat.id, price=100)
    db.add(p)
    db.commit()
    base = datetime.now(timezone.utc) - timedelta(hours=1)
    for i in range(6):
        _booking(db, base + timedelta(minutes=i), name=f"N{i}",
                 product_id=p.id if i == 5 else None)
    staff = make_user(Role.admin)
    latest = client.get("/api/admin/dashboard", headers=auth_header(staff)).json()["latest_bookings"]
    assert [b["name"] for b in latest] == ["N5", "N4", "N3", "N2", "N1"]
    assert latest[0]["product_name"] == "Galaxy"
    assert latest[1]["product_name"] is None
    assert set(latest[0]) == {"id", "name", "phone", "product_name", "status", "created_at"}


def test_dashboard_requires_staff_role(client, make_user, auth_header):
    assert client.get("/api/admin/dashboard").status_code == 401
    user = make_user(Role.user)
    assert client.get("/api/admin/dashboard", headers=auth_header(user)).status_code == 403
