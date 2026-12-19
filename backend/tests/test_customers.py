import threading
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.customer import Customer
from app.models.user import Role
from app.routers.customers import add_dues

URL = "/api/admin/customers"


def _cust(db, name="Ravi", phone="9876543210", dues="0"):
    c = Customer(name=name, phone=phone, address="", note="", dues=Decimal(dues))
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


def _staff(make_user, auth_header, role=Role.employee):
    return auth_header(make_user(role))


def test_requires_auth_401(client):
    assert client.get(URL).status_code == 401
    assert client.post(URL, json={"name": "A", "phone": "9876543210"}).status_code == 401
    assert client.post(f"{URL}/1/payment", json={"amount": "1"}).status_code == 401


def test_plain_user_403(client, make_user, auth_header):
    assert client.get(URL, headers=auth_header(make_user(Role.user))).status_code == 403


def test_create_customer_normalises_phone(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    r = client.post(URL, headers=h, json={"name": "Ravi", "phone": "+91 98765-43210", "dues": "150.50"})
    assert r.status_code == 201
    body = r.json()
    assert body["phone"] == "9876543210"
    assert body["dues"] == "150.50"
    assert db.query(AuditLog).filter_by(action="create", entity="customer").count() == 1


def test_invalid_phone_422(client, make_user, auth_header):
    h = _staff(make_user, auth_header)
    assert client.post(URL, headers=h, json={"name": "A", "phone": "123"}).status_code == 422


def test_negative_dues_422(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    assert client.post(URL, headers=h, json={"name": "A", "phone": "9876543210", "dues": "-1"}).status_code == 422
    c = _cust(db, dues="5")
    assert client.patch(f"{URL}/{c.id}", headers=h, json={"dues": "-0.01"}).status_code == 422


def test_dues_three_decimals_422(client, make_user, auth_header):
    h = _staff(make_user, auth_header)
    r = client.post(URL, headers=h, json={"name": "A", "phone": "9876543210", "dues": "1.005"})
    assert r.status_code == 422


def test_patch_updates_and_audits(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    c = _cust(db, dues="10")
    r = client.patch(f"{URL}/{c.id}", headers=h, json={"dues": "20.25", "phone": "09123456789"})
    assert r.status_code == 200
    assert r.json()["dues"] == "20.25" and r.json()["phone"] == "9123456789"
    assert db.query(AuditLog).filter_by(action="update", entity="customer").count() == 1
    assert client.patch(f"{URL}/999", headers=h, json={"name": "x"}).status_code == 404


def test_payment_reduces_dues(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    c = _cust(db, dues="500")
    r = client.post(f"{URL}/{c.id}/payment", headers=h, json={"amount": "200.50"})
    assert r.status_code == 200
    assert r.json()["dues"] == "299.50"
    assert db.query(AuditLog).filter_by(action="payment", entity="customer").count() == 1


def test_payment_greater_than_dues_422_and_dues_unchanged(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    c = _cust(db, dues="100")
    assert client.post(f"{URL}/{c.id}/payment", headers=h, json={"amount": "100.01"}).status_code == 422
    db.refresh(c)
    assert c.dues == Decimal("100.00")


def test_payment_zero_or_negative_422(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    c = _cust(db, dues="100")
    for amt in ("0", "-5"):
        assert client.post(f"{URL}/{c.id}/payment", headers=h, json={"amount": amt}).status_code == 422
    db.refresh(c)
    assert c.dues == Decimal("100.00")


def test_concurrent_full_payments_only_one_succeeds(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    c = _cust(db, dues="100")
    cid = c.id
    codes = []
    barrier = threading.Barrier(2)

    def pay():
        barrier.wait()
        codes.append(client.post(f"{URL}/{cid}/payment", headers=h, json={"amount": "100"}).status_code)

    ts = [threading.Thread(target=pay) for _ in range(2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sorted(codes) == [200, 422]
    db.refresh(c)
    assert c.dues == Decimal("0.00")


def test_sort_dues_desc(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    _cust(db, "Asha", dues="10")
    _cust(db, "Bina", dues="300")
    _cust(db, "Chitra", dues="50")
    r = client.get(URL, headers=h, params={"sort": "dues_desc"})
    assert [c["name"] for c in r.json()] == ["Bina", "Chitra", "Asha"]
    r = client.get(URL, headers=h, params={"sort": "name"})
    assert [c["name"] for c in r.json()] == ["Asha", "Bina", "Chitra"]


def test_search_by_phone_and_name(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    _cust(db, "Asha Devi", "9111111111")
    _cust(db, "Bina", "9222222222")
    _cust(db, "100%_x", "9333333333")
    names = lambda q: [c["name"] for c in client.get(URL, headers=h, params={"q": q}).json()]  # noqa: E731
    assert names("asha") == ["Asha Devi"]
    assert names("9222") == ["Bina"]
    assert names("%") == ["100%_x"]
    assert names("_") == ["100%_x"]


def test_employee_cannot_delete_customer_403(client, make_user, auth_header, db):
    c = _cust(db)
    r = client.delete(f"{URL}/{c.id}", headers=auth_header(make_user(Role.employee)))
    assert r.status_code == 403
    assert db.get(Customer, c.id) is not None


def test_admin_can_delete_customer(client, make_user, auth_header, db):
    cid = _cust(db).id
    r = client.delete(f"{URL}/{cid}", headers=auth_header(make_user(Role.admin)))
    assert r.status_code == 204
    db.expire_all()
    assert db.get(Customer, cid) is None
    assert db.query(AuditLog).filter_by(action="delete", entity="customer").count() == 1


def test_add_dues_negative_clamps_at_zero(engine, db):
    c = _cust(db, dues="50")
    cid = c.id
    with Session(engine) as s:
        assert add_dues(s, cid, Decimal("25.50")).dues == Decimal("75.50")
        assert add_dues(s, cid, Decimal("-30")).dues == Decimal("45.50")
        assert add_dues(s, cid, Decimal("-1000")).dues == Decimal("0")
        s.commit()
    db.expire_all()
    assert db.get(Customer, cid).dues == Decimal("0.00")


def test_dashboard_total_dues_sums_customers(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    assert client.get("/api/admin/dashboard", headers=h).json()["total_dues"] == "0.00"
    _cust(db, "A", dues="100.10")
    _cust(db, "B", dues="200.20")
    assert client.get("/api/admin/dashboard", headers=h).json()["total_dues"] == "300.30"


def test_payment_waits_for_row_lock_and_reads_dues_after_it(client, engine, make_user, auth_header, db):
    # Session A (its own connection) locks the row; the request's session comes from the conftest
    # override, which opens a fresh Session(engine) per request, so it is a separate connection.
    h = _staff(make_user, auth_header)
    cid = _cust(db, dues="100").id
    result = {}
    done = threading.Event()

    def pay():
        r = client.post(f"{URL}/{cid}/payment", headers=h, json={"amount": "100"})
        result["code"] = r.status_code
        done.set()

    with Session(engine) as a:
        a.execute(select(Customer).where(Customer.id == cid).with_for_update()).scalar_one()
        t = threading.Thread(target=pay)
        t.start()
        assert not done.wait(0.7), "payment finished while another session held the row lock"
        a.get(Customer, cid).dues = Decimal("40")
        a.commit()
    t.join(5)
    assert done.is_set()
    # Payment of 100 now exceeds the new dues of 40: only possible if dues were read after the lock.
    assert result["code"] == 422
    db.expire_all()
    assert db.get(Customer, cid).dues == Decimal("40.00")


def test_payment_rejects_bad_amounts(client, make_user, auth_header, db):
    h = _staff(make_user, auth_header)
    cid = _cust(db, dues="100").id
    for amt in ("1.005", "NaN", "Infinity", "-Infinity", "0", "0.00"):
        r = client.post(f"{URL}/{cid}/payment", headers=h, json={"amount": amt})
        assert r.status_code == 422, amt
    db.expire_all()
    assert db.get(Customer, cid).dues == Decimal("100.00")
