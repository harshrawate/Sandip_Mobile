from sqlalchemy import select

from app.models.audit import AuditLog
from app.models.user import Role

NEW = {"name": "Ravi", "email": "Ravi@Example.com ", "password": "longenough1"}


def test_employee_cannot_access_employees_403(client, make_user, auth_header):
    emp = make_user(Role.employee)
    assert client.get("/api/employees", headers=auth_header(emp)).status_code == 403
    assert client.post("/api/employees", json=NEW, headers=auth_header(emp)).status_code == 403


def test_admin_creates_employee_role_is_employee(client, make_user, auth_header):
    admin = make_user(Role.admin)
    r = client.post("/api/employees", json=NEW, headers=auth_header(admin))
    assert r.status_code == 201
    body = r.json()
    assert body["role"] == "employee"
    assert body["email"] == "ravi@example.com"
    assert "password" not in body and "password_hash" not in body
    lst = client.get("/api/employees", headers=auth_header(admin))
    assert lst.status_code == 200
    assert any(u["id"] == body["id"] for u in lst.json())
    assert all("password_hash" not in u for u in lst.json())


def test_duplicate_email_409(client, make_user, auth_header):
    admin = make_user(Role.admin)
    h = auth_header(admin)
    assert client.post("/api/employees", json=NEW, headers=h).status_code == 201
    dup = {**NEW, "email": "RAVI@example.com"}
    assert client.post("/api/employees", json=dup, headers=h).status_code == 409


def test_short_password_422(client, make_user, auth_header):
    admin = make_user(Role.admin)
    r = client.post("/api/employees", json={**NEW, "password": "short"}, headers=auth_header(admin))
    assert r.status_code == 422


def test_deactivate_employee_then_login_fails(client, make_user, auth_header):
    admin = make_user(Role.admin)
    emp = make_user(Role.employee)
    r = client.patch(f"/api/employees/{emp.id}", json={"is_active": False}, headers=auth_header(admin))
    assert r.status_code == 200 and r.json()["is_active"] is False
    login = client.post("/api/auth/login", json={"email": emp.email, "password": "secret123"})
    assert login.status_code == 401


def test_cannot_deactivate_last_active_admin_400(client, make_user, auth_header):
    admin = make_user(Role.admin)
    r = client.patch(f"/api/employees/{admin.id}", json={"is_active": False}, headers=auth_header(admin))
    assert r.status_code == 400


def test_can_deactivate_admin_when_another_active(client, make_user, auth_header):
    a1, a2 = make_user(Role.admin), make_user(Role.admin)
    r = client.patch(f"/api/employees/{a2.id}", json={"is_active": False}, headers=auth_header(a1))
    assert r.status_code == 200


def test_patch_email_normalized_and_duplicate_409(client, make_user, auth_header):
    admin = make_user(Role.admin)
    e1, e2 = make_user(Role.employee), make_user(Role.employee)
    h = auth_header(admin)
    r = client.patch(f"/api/employees/{e1.id}", json={"email": " New@Example.COM "}, headers=h)
    assert r.status_code == 200 and r.json()["email"] == "new@example.com"
    r = client.patch(f"/api/employees/{e2.id}", json={"email": "NEW@example.com"}, headers=h)
    assert r.status_code == 409


def test_patch_missing_404(client, make_user, auth_header):
    admin = make_user(Role.admin)
    assert client.patch("/api/employees/9999", json={"name": "x"}, headers=auth_header(admin)).status_code == 404


def test_reset_password_allows_new_login(client, make_user, auth_header):
    admin = make_user(Role.admin)
    emp = make_user(Role.employee)
    h = auth_header(admin)
    assert client.post(f"/api/employees/{emp.id}/reset-password", json={"password": "short"}, headers=h).status_code == 422
    r = client.post(f"/api/employees/{emp.id}/reset-password", json={"password": "brandnew99"}, headers=h)
    assert r.status_code == 200
    assert "password" not in r.json() and "password_hash" not in r.json()
    ok = client.post("/api/auth/login", json={"email": emp.email, "password": "brandnew99"})
    assert ok.status_code == 200
    old = client.post("/api/auth/login", json={"email": emp.email, "password": "secret123"})
    assert old.status_code == 401


def test_create_writes_audit_row(client, db, make_user, auth_header):
    admin = make_user(Role.admin)
    r = client.post("/api/employees", json=NEW, headers=auth_header(admin))
    rows = db.scalars(select(AuditLog).where(AuditLog.entity == "user")).all()
    assert len(rows) == 1
    assert rows[0].action == "create" and rows[0].entity_id == r.json()["id"] and rows[0].user_id == admin.id


def test_admin_cannot_deactivate_self_400(client, make_user, auth_header):
    a1, _a2 = make_user(Role.admin), make_user(Role.admin)
    r = client.patch(f"/api/employees/{a1.id}", json={"is_active": False}, headers=auth_header(a1))
    assert r.status_code == 400 and "own account" in r.json()["detail"]
