import threading
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

import pytest

from app.models.audit import AuditLog
from app.models.customer import Customer
from app.models.invoice import Invoice, InvoiceStatus
from app.models.user import Role
from app.routers import dashboard, invoices

IST = timezone(timedelta(hours=5, minutes=30))
URL = "/api/admin/invoices"


def _customer(db, dues="0"):
    c = Customer(name="Ravi Kumar", phone="9876543210", address="12 Park St", dues=Decimal(dues))
    db.add(c)
    db.commit()
    return c


def _admin(make_user, auth_header):
    return auth_header(make_user(Role.admin))


def _body(cid, qty=2, price="500.00", tax="18", **kw):
    b = {"customer_id": cid, "items": [{"description": "Phone", "quantity": qty, "unit_price": price,
                                        "tax_rate": tax}]}
    b.update(kw)
    return b


def _dues(db, cid):
    db.expire_all()
    return db.get(Customer, cid).dues


def test_creates_invoice_with_number_inv_0001_then_0002(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    r1 = client.post(URL, json=_body(c.id), headers=h)
    r2 = client.post(URL, json=_body(c.id), headers=h)
    assert r1.status_code == 201, r1.text
    assert (r1.json()["number"], r2.json()["number"]) == ("INV-0001", "INV-0002")
    b = r1.json()
    assert (b["subtotal"], b["tax_total"], b["total"], b["amount_paid"]) == ("1000.00", "180.00", "1180.00", "0.00")
    assert b["status"] == "active" and b["date"] == dashboard.now_ist().date().isoformat()
    assert b["customer_name"] == "Ravi Kumar" and len(b["items"]) == 1
    assert db.query(AuditLog).filter_by(action="create", entity="invoice").count() == 2


def test_employee_can_create_list_view(client, db, make_user, auth_header):
    c, h = _customer(db), auth_header(make_user(Role.employee))
    r = client.post(URL, json=_body(c.id), headers=h)
    assert r.status_code == 201
    assert client.get(URL, headers=h).status_code == 200
    assert client.get(f"{URL}/{r.json()['id']}", headers=h).status_code == 200
    assert client.get(f"{URL}/999", headers=h).status_code == 404


def test_requires_auth_401(client, db):
    assert client.get(URL).status_code == 401
    assert client.post(URL, json={}).status_code == 401
    assert client.get(f"{URL}/1").status_code == 401
    assert client.get(f"{URL}/1/pdf").status_code == 401
    assert client.post(f"{URL}/1/cancel").status_code == 401


def test_regular_user_403(client, db, make_user, auth_header):
    assert client.get(URL, headers=auth_header(make_user(Role.user))).status_code == 403


def test_amount_paid_greater_than_total_422(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    r = client.post(URL, json=_body(c.id, amount_paid="1180.01"), headers=h)
    assert r.status_code == 422
    assert client.post(URL, json=_body(c.id, amount_paid="1180.00"), headers=h).status_code == 201
    assert client.post(URL, json=_body(c.id, amount_paid="-1"), headers=h).status_code == 422


def test_zero_items_422(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    assert client.post(URL, json={"customer_id": c.id, "items": []}, headers=h).status_code == 422


def test_discount_greater_than_subtotal_plus_tax_422(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    assert client.post(URL, json=_body(c.id, discount="1180.01"), headers=h).status_code == 422
    r = client.post(URL, json=_body(c.id, discount="1180.00"), headers=h)
    assert r.status_code == 201 and r.json()["total"] == "0.00"
    assert client.post(URL, json=_body(c.id, discount="-1"), headers=h).status_code == 422


@pytest.mark.parametrize("item", [
    {"description": "x", "quantity": 0, "unit_price": "1"},
    {"description": "x", "quantity": -1, "unit_price": "1"},
    {"description": "x", "quantity": 1, "unit_price": "-1"},
    {"description": "x", "quantity": 1, "unit_price": "1", "tax_rate": "100.01"},
    {"description": "x", "quantity": 1, "unit_price": "1", "tax_rate": "-1"},
    {"description": "  ", "quantity": 1, "unit_price": "1"},
    {"description": "x", "quantity": 1, "unit_price": "99999999999"},
])
def test_bad_items_422(client, db, make_user, auth_header, item):
    c, h = _customer(db), _admin(make_user, auth_header)
    assert client.post(URL, json={"customer_id": c.id, "items": [item]}, headers=h).status_code == 422


def test_three_decimal_inputs_422(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    assert client.post(URL, json=_body(c.id, price="10.005"), headers=h).status_code == 422
    assert client.post(URL, json=_body(c.id, tax="18.005"), headers=h).status_code == 422
    assert client.post(URL, json=_body(c.id, discount="0.005"), headers=h).status_code == 422
    assert client.post(URL, json=_body(c.id, amount_paid="0.005"), headers=h).status_code == 422
    assert client.post(URL, json=_body(c.id, price="10.50", tax="2.5"), headers=h).status_code == 201


def test_total_overflow_422(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    r = client.post(URL, json=_body(c.id, qty=100000, price="9999999999.00", tax="0"), headers=h)
    assert r.status_code == 422


def test_more_than_100_items_422(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    it = {"description": "x", "quantity": 1, "unit_price": "1"}
    assert client.post(URL, json={"customer_id": c.id, "items": [it] * 101}, headers=h).status_code == 422
    assert client.post(URL, json={"customer_id": c.id, "items": [it] * 100}, headers=h).status_code == 201


def test_unknown_customer_404(client, db, make_user, auth_header):
    assert client.post(URL, json=_body(999), headers=_admin(make_user, auth_header)).status_code == 404


def test_date_default_and_future_guard(client, db, make_user, auth_header, monkeypatch):
    monkeypatch.setattr(dashboard, "now_ist", lambda: datetime(2026, 12, 19, 10, 0, tzinfo=IST))
    c, h = _customer(db), _admin(make_user, auth_header)
    assert client.post(URL, json=_body(c.id), headers=h).json()["date"] == "2026-12-19"
    assert client.post(URL, json=_body(c.id, date="2026-12-20"), headers=h).status_code == 201
    assert client.post(URL, json=_body(c.id, date="2026-12-21"), headers=h).status_code == 422
    assert client.post(URL, json=_body(c.id, date="2026-01-01"), headers=h).status_code == 201


def test_remainder_added_to_customer_dues_when_flag_true(client, db, make_user, auth_header):
    c, h = _customer(db, "100.00"), _admin(make_user, auth_header)
    r = client.post(URL, json=_body(c.id, amount_paid="1000", add_remainder_to_dues=True), headers=h)
    assert r.status_code == 201
    assert r.json()["dues_added"] == "180.00"
    assert _dues(db, c.id) == Decimal("280.00")


def test_remainder_not_added_when_flag_false(client, db, make_user, auth_header):
    c, h = _customer(db, "100.00"), _admin(make_user, auth_header)
    r = client.post(URL, json=_body(c.id, amount_paid="1000"), headers=h)
    assert r.json()["dues_added"] == "0.00"
    assert _dues(db, c.id) == Decimal("100.00")


def test_flag_true_but_fully_paid_adds_nothing(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    r = client.post(URL, json=_body(c.id, amount_paid="1180", add_remainder_to_dues=True), headers=h)
    assert r.json()["dues_added"] == "0.00" and _dues(db, c.id) == 0


def test_invoice_does_not_touch_stock_tables(client, db, make_user, auth_header):
    from app.models.stock import StockEntry
    c, h = _customer(db), _admin(make_user, auth_header)
    client.post(URL, json=_body(c.id), headers=h)
    assert db.query(StockEntry).count() == 0


def test_failed_create_does_not_change_dues(client, db, make_user, auth_header, monkeypatch):
    c, h = _customer(db, "50.00"), _admin(make_user, auth_header)

    def boom(*a, **k):
        raise RuntimeError("boom")

    monkeypatch.setattr(invoices, "log_action", boom)
    with pytest.raises(RuntimeError):
        client.post(URL, json=_body(c.id, add_remainder_to_dues=True), headers=h)
    assert _dues(db, c.id) == Decimal("50.00")
    assert db.query(Invoice).count() == 0


def test_cancel_reverses_dues_and_marks_cancelled(client, db, make_user, auth_header):
    c, h = _customer(db, "100.00"), _admin(make_user, auth_header)
    inv = client.post(URL, json=_body(c.id, amount_paid="1000", add_remainder_to_dues=True), headers=h).json()
    assert _dues(db, c.id) == Decimal("280.00")
    r = client.post(f"{URL}/{inv['id']}/cancel", headers=h)
    assert r.status_code == 200
    assert r.json()["status"] == "cancelled" and r.json()["cancelled_at"]
    assert _dues(db, c.id) == Decimal("100.00")
    assert db.query(AuditLog).filter_by(action="cancel", entity="invoice").count() == 1
    # stays listed
    assert [i["id"] for i in client.get(URL, headers=h).json()] == [inv["id"]]


def test_cancel_twice_409(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    inv = client.post(URL, json=_body(c.id, add_remainder_to_dues=True), headers=h).json()
    assert client.post(f"{URL}/{inv['id']}/cancel", headers=h).status_code == 200
    assert client.post(f"{URL}/{inv['id']}/cancel", headers=h).status_code == 409
    assert _dues(db, c.id) == 0


def test_cancel_unknown_404(client, db, make_user, auth_header):
    assert client.post(f"{URL}/999/cancel", headers=_admin(make_user, auth_header)).status_code == 404


def test_employee_cannot_cancel_403(client, db, make_user, auth_header):
    c = _customer(db)
    inv = client.post(URL, json=_body(c.id), headers=_admin(make_user, auth_header)).json()
    r = client.post(f"{URL}/{inv['id']}/cancel", headers=auth_header(make_user(Role.employee)))
    assert r.status_code == 403


def test_cancel_after_customer_dues_were_paid_down_clamps_at_zero(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    inv = client.post(URL, json=_body(c.id, add_remainder_to_dues=True), headers=h).json()
    assert _dues(db, c.id) == Decimal("1180.00")
    client.post(f"/api/admin/customers/{c.id}/payment", json={"amount": "1100"}, headers=h)
    assert _dues(db, c.id) == Decimal("80.00")
    assert client.post(f"{URL}/{inv['id']}/cancel", headers=h).status_code == 200
    assert _dues(db, c.id) == Decimal("0.00")


def test_cancel_without_dues_added_leaves_dues(client, db, make_user, auth_header):
    c, h = _customer(db, "75.00"), _admin(make_user, auth_header)
    inv = client.post(URL, json=_body(c.id), headers=h).json()
    client.post(f"{URL}/{inv['id']}/cancel", headers=h)
    assert _dues(db, c.id) == Decimal("75.00")


def test_pdf_endpoint_returns_pdf_bytes_starting_with_percent_pdf(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    inv = client.post(URL, json=_body(c.id), headers=h).json()
    r = client.get(f"{URL}/{inv['id']}/pdf", headers=h)
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert r.headers["content-disposition"] == 'inline; filename="INV-0001.pdf"'
    assert r.content.startswith(b"%PDF")
    assert client.get(f"{URL}/999/pdf", headers=h).status_code == 404


def test_pdf_for_cancelled_invoice_and_many_items_ok(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    items = [{"description": f"Item {n} \U0001F4F1 " + "long " * 30, "quantity": 1, "unit_price": "10",
              "tax_rate": "5"} for n in range(100)]
    inv = client.post(URL, json={"customer_id": c.id, "items": items}, headers=h).json()
    client.post(f"{URL}/{inv['id']}/cancel", headers=h)
    r = client.get(f"{URL}/{inv['id']}/pdf", headers=h)
    assert r.status_code == 200 and r.content.startswith(b"%PDF")


def test_gst_invoice_heading_vs_plain(client, db, make_user, auth_header, monkeypatch):
    from app.config import settings
    from tests.test_pdf import _text
    c, h = _customer(db), _admin(make_user, auth_header)
    monkeypatch.setattr(settings, "shop_gstin", "22AAAAA0000A1Z5")
    gst = client.post(URL, json=_body(c.id), headers=h).json()
    assert "TAX INVOICE" in _text(client.get(f"{URL}/{gst['id']}/pdf", headers=h).content)
    monkeypatch.setattr(settings, "shop_gstin", "")
    assert "TAX INVOICE" not in _text(client.get(f"{URL}/{gst['id']}/pdf", headers=h).content)


def test_list_filters(client, db, make_user, auth_header):
    a, h = _customer(db), _admin(make_user, auth_header)
    b = Customer(name="Sita Devi", phone="9123456789")
    db.add(b)
    db.commit()
    i1 = client.post(URL, json=_body(a.id, date="2026-12-01"), headers=h).json()
    i2 = client.post(URL, json=_body(b.id, date="2026-12-10"), headers=h).json()
    i3 = client.post(URL, json=_body(a.id, date="2026-12-15"), headers=h).json()
    client.post(f"{URL}/{i3['id']}/cancel", headers=h)

    def ids(**p):
        return [i["id"] for i in client.get(URL, params=p, headers=h).json()]

    assert ids() == [i3["id"], i2["id"], i1["id"]]
    assert ids(customer_id=a.id) == [i3["id"], i1["id"]]
    assert ids(status="cancelled") == [i3["id"]]
    assert ids(status="active") == [i2["id"], i1["id"]]
    assert ids(date_from="2026-12-05", date_to="2026-12-12") == [i2["id"]]
    assert ids(q="INV-0002") == [i2["id"]]
    assert ids(q="sita") == [i2["id"]]
    assert ids(q="%") == []
    assert client.get(URL, params={"status": "nope"}, headers=h).status_code == 422
    row = client.get(URL, headers=h).json()[0]
    assert row["customer_name"] == "Ravi Kumar" and "items" not in row


def test_dashboard_invoices_this_month_excludes_cancelled_and_other_months(client, db, make_user, auth_header,
                                                                           monkeypatch):
    monkeypatch.setattr(dashboard, "now_ist", lambda: datetime(2026, 12, 19, 10, 0, tzinfo=IST))
    c, h = _customer(db), _admin(make_user, auth_header)
    client.post(URL, json=_body(c.id, date="2026-12-01"), headers=h)              # 1180
    client.post(URL, json=_body(c.id, date="2026-12-20", tax="0"), headers=h)     # 1000
    other = client.post(URL, json=_body(c.id, date="2026-11-30"), headers=h)
    dead = client.post(URL, json=_body(c.id, date="2026-12-05"), headers=h).json()
    client.post(f"{URL}/{dead['id']}/cancel", headers=h)
    assert other.status_code == 201
    r = client.get("/api/admin/dashboard", headers=h)
    assert r.json()["invoices_this_month"] == "2180.00"


def test_delete_customer_with_invoices_blocked(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    client.post(URL, json=_body(c.id), headers=h)
    r = client.delete(f"/api/admin/customers/{c.id}", headers=h)
    assert r.status_code == 409
    assert "invoice" in r.json()["detail"].lower()
    db.expire_all()
    assert db.get(Customer, c.id) is not None
    assert db.query(AuditLog).filter_by(action="delete", entity="customer").count() == 0


def test_concurrent_creates_get_unique_numbers(client, db, make_user, auth_header):
    c, h = _customer(db), _admin(make_user, auth_header)
    results, errors = [], []

    def post():
        try:
            r = client.post(URL, json=_body(c.id, add_remainder_to_dues=True), headers=h)
            results.append(r)
        except Exception as e:  # pragma: no cover
            errors.append(e)

    ts = [threading.Thread(target=post) for _ in range(8)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert not errors
    assert all(r.status_code == 201 for r in results)
    nums = [r.json()["number"] for r in results]
    assert len(set(nums)) == 8
    assert _dues(db, c.id) == Decimal("8") * Decimal("1180.00")


def test_concurrent_cancel_reverses_dues_once(client, db, make_user, auth_header):
    c, h = _customer(db, "100.00"), _admin(make_user, auth_header)
    inv = client.post(URL, json=_body(c.id, add_remainder_to_dues=True), headers=h).json()
    codes = []

    def cancel():
        codes.append(client.post(f"{URL}/{inv['id']}/cancel", headers=h).status_code)

    ts = [threading.Thread(target=cancel) for _ in range(4)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sorted(codes) == [200, 409, 409, 409]
    assert _dues(db, c.id) == Decimal("100.00")


def test_dues_overflow_422(client, db, make_user, auth_header):
    c, h = _customer(db, "9999999999.00"), _admin(make_user, auth_header)
    r = client.post(URL, json=_body(c.id, add_remainder_to_dues=True), headers=h)
    assert r.status_code == 422 and "dues" in r.json()["detail"].lower()
    assert db.query(Invoice).count() == 0
    assert _dues(db, c.id) == Decimal("9999999999.00")
