from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from app.models.catalog import Category, Product
from app.models.stock import StockEntry
from app.models.user import Role
from app.routers import dashboard

IST = timezone(timedelta(hours=5, minutes=30))
URL = "/api/admin/stock"


def _entry(db, d, qty=1, cost="0", name="Cover", **kw):
    e = StockEntry(entry_date=d, item_name=name, quantity=qty, unit_cost=Decimal(cost), **kw)
    db.add(e)
    db.commit()
    return e


def _admin(make_user, auth_header):
    return auth_header(make_user(Role.admin))


def _report(client, h, period, d=None):
    params = {"period": period}
    if d:
        params["date"] = d
    return client.get(f"{URL}/report", params=params, headers=h)


def test_report_day_sums_only_that_date(client, db, make_user, auth_header):
    _entry(db, date(2026, 12, 18), 5, "10")
    _entry(db, date(2026, 12, 19), 3, "100")
    _entry(db, date(2026, 12, 19), 2, "50")
    _entry(db, date(2026, 12, 20), 9, "1")
    r = _report(client, _admin(make_user, auth_header), "day", "2026-12-19")
    assert r.status_code == 200
    b = r.json()
    assert (b["from"], b["to"]) == ("2026-12-19", "2026-12-19")
    assert b["total_items"] == 5
    assert b["total_value"] == "400.00"
    assert len(b["entries"]) == 2


def test_report_week_is_monday_to_sunday(client, db, make_user, auth_header):
    # 2026-12-16 is a Wednesday; week is Mon 14 .. Sun 20.
    for d in (13, 14, 20, 21):
        _entry(db, date(2026, 12, d), 1, "10")
    b = _report(client, _admin(make_user, auth_header), "week", "2026-12-16").json()
    assert (b["from"], b["to"]) == ("2026-12-14", "2026-12-20")
    assert b["total_items"] == 2
    # Sunday itself belongs to the week that started Monday.
    b = _report(client, _admin(make_user, auth_header), "week", "2026-12-20").json()
    assert (b["from"], b["to"]) == ("2026-12-14", "2026-12-20")
    # Monday starts a new week.
    b = _report(client, _admin(make_user, auth_header), "week", "2026-12-21").json()
    assert (b["from"], b["to"]) == ("2026-12-21", "2026-12-27")


def test_report_month_boundaries(client, db, make_user, auth_header):
    for d in (date(2026, 11, 30), date(2026, 12, 1), date(2026, 12, 31), date(2027, 1, 1)):
        _entry(db, d, 1, "10")
    b = _report(client, _admin(make_user, auth_header), "month", "2026-12-15").json()
    assert (b["from"], b["to"]) == ("2026-12-01", "2026-12-31")
    assert b["total_items"] == 2


def test_report_month_december_to_january_and_leap_february(client, make_user, auth_header):
    h = _admin(make_user, auth_header)
    b = _report(client, h, "month", "2026-12-31").json()
    assert (b["from"], b["to"]) == ("2026-12-01", "2026-12-31")
    b = _report(client, h, "month", "2028-02-10").json()
    assert (b["from"], b["to"]) == ("2028-02-01", "2028-02-29")
    b = _report(client, h, "month", "2027-02-10").json()
    assert b["to"] == "2027-02-28"
    b = _report(client, h, "month", "2027-01-01").json()
    assert (b["from"], b["to"]) == ("2027-01-01", "2027-01-31")


def test_total_value_is_quantity_times_unit_cost(client, db, make_user, auth_header):
    _entry(db, date(2026, 12, 19), 3, "0.10")
    _entry(db, date(2026, 12, 19), 7, "19.99")
    b = _report(client, _admin(make_user, auth_header), "day", "2026-12-19").json()
    assert b["total_value"] == "140.23"  # 0.30 + 139.93, exact
    assert isinstance(b["total_items"], int)


def test_empty_period_returns_zero_and_empty_list(client, make_user, auth_header):
    b = _report(client, _admin(make_user, auth_header), "week", "2026-12-19").json()
    assert b["total_items"] == 0
    assert b["total_value"] == "0.00"
    assert b["entries"] == []


def test_report_defaults_to_today_ist(client, make_user, auth_header, monkeypatch):
    monkeypatch.setattr(dashboard, "now_ist", lambda: datetime(2026, 12, 19, 0, 30, tzinfo=IST))
    b = _report(client, _admin(make_user, auth_header), "day").json()
    assert b["from"] == "2026-12-19"


def test_report_invalid_period_422(client, make_user, auth_header):
    h = _admin(make_user, auth_header)
    assert _report(client, h, "year", "2026-12-19").status_code == 422
    assert _report(client, h, "day", "2026-13-01").status_code == 422
    assert _report(client, h, "day", "nope").status_code == 422
    assert client.get(f"{URL}/report", headers=h).status_code == 422


def test_zero_quantity_422(client, make_user, auth_header):
    h = _admin(make_user, auth_header)
    for q in (0, -1, 1_000_001, 1.5):
        r = client.post(URL, headers=h, json={"entry_date": "2026-12-19", "item_name": "x", "quantity": q})
        assert r.status_code == 422, q


def test_future_date_422(client, make_user, auth_header, monkeypatch):
    monkeypatch.setattr(dashboard, "now_ist", lambda: datetime(2026, 12, 19, 10, 0, tzinfo=IST))
    h = _admin(make_user, auth_header)
    ok = client.post(URL, headers=h, json={"entry_date": "2026-12-20", "item_name": "x", "quantity": 1})
    assert ok.status_code == 201
    bad = client.post(URL, headers=h, json={"entry_date": "2026-12-21", "item_name": "x", "quantity": 1})
    assert bad.status_code == 422


def test_item_name_validation_and_trim(client, make_user, auth_header):
    h = _admin(make_user, auth_header)
    base = {"entry_date": "2026-12-19", "quantity": 1}
    assert client.post(URL, headers=h, json={**base, "item_name": "   "}).status_code == 422
    assert client.post(URL, headers=h, json={**base, "item_name": "a" * 201}).status_code == 422
    r = client.post(URL, headers=h, json={**base, "item_name": "  Case  ", "unit_cost": "12.5"})
    assert r.status_code == 201
    assert r.json()["item_name"] == "Case"
    assert r.json()["unit_cost"] == "12.50"
    assert client.post(URL, headers=h, json={**base, "item_name": "x", "unit_cost": "-1"}).status_code == 422


def test_employee_can_create_entry_201(client, db, make_user, auth_header):
    emp = make_user(Role.employee)
    r = client.post(URL, headers=auth_header(emp), json={
        "entry_date": "2026-12-19", "item_name": "Charger", "quantity": 4, "unit_cost": "250", "supplier": "ACME"})
    assert r.status_code == 201
    assert r.json()["created_by"] == emp.id
    assert client.get(URL, headers=auth_header(emp)).status_code == 200


def test_employee_cannot_edit_entry_403(client, db, make_user, auth_header):
    e = _entry(db, date(2026, 12, 19))
    h = auth_header(make_user(Role.employee))
    assert client.patch(f"{URL}/{e.id}", headers=h, json={"quantity": 9}).status_code == 403


def test_employee_cannot_delete_403(client, db, make_user, auth_header):
    e = _entry(db, date(2026, 12, 19))
    h = auth_header(make_user(Role.employee))
    assert client.delete(f"{URL}/{e.id}", headers=h).status_code == 403


def test_admin_patch_and_delete(client, db, make_user, auth_header):
    e = _entry(db, date(2026, 12, 19), 2, "10")
    h = _admin(make_user, auth_header)
    r = client.patch(f"{URL}/{e.id}", headers=h, json={"quantity": 5, "item_name": "New"})
    assert r.status_code == 200 and r.json()["quantity"] == 5 and r.json()["item_name"] == "New"
    assert client.patch(f"{URL}/{e.id}", headers=h, json={"quantity": 0}).status_code == 422
    assert client.delete(f"{URL}/{e.id}", headers=h).status_code == 204
    assert client.delete(f"{URL}/{e.id}", headers=h).status_code == 404
    assert client.patch(f"{URL}/{e.id}", headers=h, json={"quantity": 1}).status_code == 404


def test_list_filters(client, db, make_user, auth_header):
    _entry(db, date(2026, 12, 1), name="Alpha cover")
    _entry(db, date(2026, 12, 10), name="Beta 100%", supplier="Zed")
    _entry(db, date(2026, 12, 20), name="Gamma")
    h = _admin(make_user, auth_header)
    def names(r):
        return [x["item_name"] for x in r.json()]
    r = client.get(URL, params={"date_from": "2026-12-05", "date_to": "2026-12-15"}, headers=h)
    assert names(r) == ["Beta 100%"]
    assert names(client.get(URL, params={"q": "alpha"}, headers=h)) == ["Alpha cover"]
    assert names(client.get(URL, params={"q": "zed"}, headers=h)) == ["Beta 100%"]
    assert names(client.get(URL, params={"q": "%"}, headers=h)) == ["Beta 100%"]
    # newest first
    assert names(client.get(URL, headers=h)) == ["Gamma", "Beta 100%", "Alpha cover"]


def test_requires_auth_401(client):
    assert client.get(URL).status_code == 401
    assert client.post(URL, json={}).status_code == 401
    assert client.get(f"{URL}/report?period=day").status_code == 401
    assert client.patch(f"{URL}/1", json={}).status_code == 401
    assert client.delete(f"{URL}/1").status_code == 401


def test_customer_role_403(client, make_user, auth_header):
    assert client.get(URL, headers=auth_header(make_user(Role.user))).status_code == 403


def test_stock_entry_does_not_change_product_availability(client, db, make_user, auth_header):
    cat = Category(name="Phones", slug="phones")
    db.add(cat)
    db.flush()
    p = Product(name="Galaxy", slug="galaxy", category_id=cat.id, price=100, is_available=False)
    db.add(p)
    db.commit()
    h = _admin(make_user, auth_header)
    r = client.post(URL, headers=h, json={"entry_date": "2026-12-19", "item_name": "Galaxy",
                                          "product_id": p.id, "quantity": 10, "unit_cost": "90"})
    assert r.status_code == 201
    db.expire_all()
    assert db.get(Product, p.id).is_available is False
    # Deleting the product keeps the log row, unlinked.
    db.delete(db.get(Product, p.id))
    db.commit()
    db.expire_all()
    assert db.get(StockEntry, r.json()["id"]).product_id is None


def test_unknown_product_422(client, make_user, auth_header):
    r = client.post(URL, headers=_admin(make_user, auth_header),
                    json={"entry_date": "2026-12-19", "item_name": "x", "quantity": 1, "product_id": 9999})
    assert r.status_code == 422


def test_dashboard_stock_in_this_month_sums_ist_month(client, db, make_user, auth_header, monkeypatch):
    monkeypatch.setattr(dashboard, "now_ist", lambda: datetime(2026, 12, 19, 10, 0, tzinfo=IST))
    _entry(db, date(2026, 11, 30), 100, "100")   # previous month: excluded
    _entry(db, date(2026, 12, 1), 2, "10.50")
    _entry(db, date(2026, 12, 31), 1, "0.25")
    _entry(db, date(2027, 1, 1), 100, "100")     # next month: excluded
    r = client.get("/api/admin/dashboard", headers=_admin(make_user, auth_header))
    assert r.json()["stock_in_this_month"] == "21.25"
