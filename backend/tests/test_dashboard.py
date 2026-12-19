from datetime import datetime, timedelta, timezone

from app.models.booking import BookingStatus, VisitBooking
from app.models.catalog import Category, Product
from app.models.user import Role
from app.routers import dashboard
from app.routers.dashboard import ist_bounds

IST = timezone(timedelta(hours=5, minutes=30))


def _booking(db, created_at, status=BookingStatus.new, product_id=None, name="Ravi"):
    b = VisitBooking(name=name, phone="9876543210", status=status,
                     created_at=created_at.astimezone(timezone.utc), product_id=product_id)
    db.add(b)
    db.commit()
    return b


def _freeze(monkeypatch, instant):
    monkeypatch.setattr(dashboard, "now_ist", lambda: instant)


def test_dashboard_counts_today_bookings_only(client, db, make_user, auth_header, monkeypatch):
    now = datetime(2026, 12, 19, 10, 0, tzinfo=IST)
    _freeze(monkeypatch, now)
    start_today = datetime(2026, 12, 19, tzinfo=IST)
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


def test_dashboard_today_uses_ist_not_utc(client, db, make_user, auth_header, monkeypatch):
    # 00:30 IST on 19 Dec is 19:00 UTC on 18 Dec.
    _freeze(monkeypatch, datetime(2026, 12, 19, 0, 30, tzinfo=IST))
    _booking(db, datetime(2026, 12, 19, 0, 1, tzinfo=IST).astimezone(timezone.utc))  # 18:31 UTC 18th
    _booking(db, datetime(2026, 12, 18, 23, 59, tzinfo=IST).astimezone(timezone.utc))  # 18:29 UTC 18th
    staff = make_user(Role.admin)
    r = client.get("/api/admin/dashboard", headers=auth_header(staff))
    assert r.json()["new_bookings_today"] == 1


def test_dashboard_just_before_ist_midnight(client, db, make_user, auth_header, monkeypatch):
    _freeze(monkeypatch, datetime(2026, 12, 19, 23, 59, tzinfo=IST))
    _booking(db, datetime(2026, 12, 19, 0, 0, 1, tzinfo=IST))
    _booking(db, datetime(2026, 12, 18, 23, 59, tzinfo=IST))
    staff = make_user(Role.admin)
    r = client.get("/api/admin/dashboard", headers=auth_header(staff))
    assert r.json()["new_bookings_today"] == 1


def test_ist_bounds_month_boundary():
    # 00:30 IST on 1 Jan 2027 is still 31 Dec in UTC; month must be January (IST).
    day, month = ist_bounds(datetime(2027, 1, 1, 0, 30, tzinfo=IST))
    assert day == datetime(2026, 12, 31, 18, 30, tzinfo=timezone.utc)
    assert month == day
    # 23:59 IST on 31 Dec is still December.
    day, month = ist_bounds(datetime(2026, 12, 31, 23, 59, tzinfo=IST))
    assert day == datetime(2026, 12, 30, 18, 30, tzinfo=timezone.utc)
    assert month == datetime(2026, 11, 30, 18, 30, tzinfo=timezone.utc)
    # UTC input is converted to IST first.
    _, month = ist_bounds(datetime(2026, 12, 31, 19, 0, tzinfo=timezone.utc))
    assert month == datetime(2026, 12, 31, 18, 30, tzinfo=timezone.utc)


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
