import uuid

from fastapi import Depends

from app.deps import require_role
from app.main import app
from app.models.user import Role, User
from app.security import hash_password


def _email():
    return f"u{uuid.uuid4().hex[:8]}@example.com"


def _make(db, active=True, password="secret123"):
    u = User(name="T", email=_email(), password_hash=hash_password(password),
             role=Role.employee, is_active=active)
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def test_login_success_returns_tokens(client, db):
    u = _make(db)
    r = client.post("/api/auth/login", json={"email": u.email, "password": "secret123"})
    assert r.status_code == 200
    body = r.json()
    assert body["access_token"] and body["refresh_token"]
    assert body["user"]["email"] == u.email
    assert "password_hash" not in body["user"]


def test_login_wrong_password_401(client, db):
    u = _make(db)
    r = client.post("/api/auth/login", json={"email": u.email, "password": "nope"})
    assert r.status_code == 401


def test_login_inactive_user_401(client, db):
    u = _make(db, active=False)
    r = client.post("/api/auth/login", json={"email": u.email, "password": "secret123"})
    assert r.status_code == 401


def test_me_requires_token_401(client):
    assert client.get("/api/auth/me").status_code == 401


def test_me_and_refresh(client, db):
    u = _make(db)
    tok = client.post("/api/auth/login", json={"email": u.email, "password": "secret123"}).json()
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok['access_token']}"})
    assert r.status_code == 200 and r.json()["id"] == u.id
    r = client.post("/api/auth/refresh", json={"refresh_token": tok["refresh_token"]})
    assert r.status_code == 200 and r.json()["access_token"]
    # access token must not work as refresh token
    r = client.post("/api/auth/refresh", json={"refresh_token": tok["access_token"]})
    assert r.status_code == 401
    # refresh token must not work as access token
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok['refresh_token']}"})
    assert r.status_code == 401


def test_deactivated_user_token_rejected_on_next_request(client, db):
    u = _make(db)
    tok = client.post("/api/auth/login", json={"email": u.email, "password": "secret123"}).json()
    h = {"Authorization": f"Bearer {tok['access_token']}"}
    assert client.get("/api/auth/me", headers=h).status_code == 200
    u.is_active = False
    db.commit()
    assert client.get("/api/auth/me", headers=h).status_code == 401


def test_require_role_blocks_employee_403(client, make_user, auth_header):
    @app.get("/api/_test/admin-only", dependencies=[Depends(require_role(Role.admin))])
    def admin_only():
        return {"ok": True}

    try:
        emp = make_user(Role.employee)
        adm = make_user(Role.admin)
        assert client.get("/api/_test/admin-only", headers=auth_header(emp)).status_code == 403
        assert client.get("/api/_test/admin-only", headers=auth_header(adm)).status_code == 200
    finally:
        app.router.routes[:] = [r for r in app.router.routes
                                if getattr(r, "path", "") != "/api/_test/admin-only"]


def test_login_rate_limited_after_10_attempts_429(client):
    codes = [client.post("/api/auth/login", json={"email": "x@example.com", "password": "bad"}).status_code
             for _ in range(11)]
    assert codes[:10] == [401] * 10
    assert codes[10] == 429


def test_password_hash_is_not_plaintext():
    from app.security import verify_password
    h = hash_password("secret123")
    assert h != "secret123" and "secret123" not in h
    assert verify_password("secret123", h)
    assert not verify_password("other", h)


def test_log_action_writes_row(db, make_user):
    from app.audit import log_action
    from app.models.audit import AuditLog
    u = make_user(Role.admin)
    log_action(db, u, "create", "product", 5)
    db.commit()
    row = db.query(AuditLog).one()
    assert (row.user_id, row.action, row.entity, row.entity_id) == (u.id, "create", "product", 5)


def test_login_email_case_insensitive(client, db):
    u = User(name="A", email="alice@x.com", password_hash=hash_password("secret123"), role=Role.user)
    db.add(u)
    db.commit()
    r = client.post("/api/auth/login", json={"email": " Alice@X.com ", "password": "secret123"})
    assert r.status_code == 200


def test_deactivation_revokes_existing_tokens(client, db, make_user, auth_header):
    admin, emp = make_user(Role.admin), make_user(Role.employee)
    old_access = auth_header(emp)
    old_refresh = client.post("/api/auth/login", json={"email": emp.email, "password": "secret123"}).json()["refresh_token"]
    assert client.get("/api/auth/me", headers=old_access).status_code == 200
    client.patch(f"/api/employees/{emp.id}", json={"is_active": False}, headers=auth_header(admin))
    client.patch(f"/api/employees/{emp.id}", json={"is_active": True}, headers=auth_header(admin))
    # reactivated, but the old tokens carry a stale version
    assert client.get("/api/auth/me", headers=old_access).status_code == 401
    assert client.post("/api/auth/refresh", json={"refresh_token": old_refresh}).status_code == 401
    fresh = client.post("/api/auth/login", json={"email": emp.email, "password": "secret123"})
    assert fresh.status_code == 200
    h = {"Authorization": f"Bearer {fresh.json()['access_token']}"}
    assert client.get("/api/auth/me", headers=h).status_code == 200


def test_password_reset_revokes_existing_tokens(client, make_user, auth_header):
    admin, emp = make_user(Role.admin), make_user(Role.employee)
    old = auth_header(emp)
    login = client.post("/api/auth/login", json={"email": emp.email, "password": "secret123"}).json()
    r = client.post(f"/api/employees/{emp.id}/reset-password", json={"password": "brandnew99"}, headers=auth_header(admin))
    assert r.status_code == 200
    assert client.get("/api/auth/me", headers=old).status_code == 401
    assert client.post("/api/auth/refresh", json={"refresh_token": login["refresh_token"]}).status_code == 401
    new = client.post("/api/auth/login", json={"email": emp.email, "password": "brandnew99"}).json()
    assert client.post("/api/auth/refresh", json={"refresh_token": new["refresh_token"]}).status_code == 200


def test_tokens_carry_tv_claim_and_missing_claim_means_zero():
    import jwt as pyjwt

    from app.config import settings
    from app.security import create_token, decode_claims
    assert decode_claims(create_token(5, "access", 3), "access") == (5, 3)
    legacy = pyjwt.encode({"sub": "5", "kind": "access"}, settings.jwt_secret, algorithm="HS256")
    assert decode_claims(legacy, "access") == (5, 0)


def test_refresh_rate_limited_30_per_minute(client):
    codes = [client.post("/api/auth/refresh", json={"refresh_token": "x"}).status_code for _ in range(31)]
    assert codes[:30] == [401] * 30 and codes[30] == 429


def test_login_unknown_email_still_401(client):
    assert client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "whatever1"}).status_code == 401
