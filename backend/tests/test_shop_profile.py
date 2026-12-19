import io

import pytest
from PIL import Image
from sqlalchemy import func, select

from app.config import settings
from app.models.audit import AuditLog
from app.models.shop_profile import ShopProfile
from app.models.user import Role

PUBLIC_KEYS = {"shop_name", "tagline", "phone", "whatsapp", "address", "hours", "map_url", "about_text",
               "owner_name", "owner_role", "owner_message", "owner_photo_url"}


@pytest.fixture(autouse=True)
def upload_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    return tmp_path


@pytest.fixture
def admin(make_user, auth_header):
    return auth_header(make_user(Role.admin))


@pytest.fixture
def staff(make_user, auth_header):
    return auth_header(make_user(Role.employee))


def _png():
    buf = io.BytesIO()
    Image.new("RGB", (400, 400), "blue").save(buf, "PNG")
    buf.seek(0)
    return buf


def _photo(client, h):
    return client.post("/api/admin/shop-profile/owner-photo", files={"file": ("o.png", _png(), "image/png")},
                       headers=h)


def test_public_defaults_lazy_singleton(client, db):
    assert db.scalar(select(func.count()).select_from(ShopProfile)) == 0
    r = client.get("/api/shop-profile")
    assert r.status_code == 200
    body = r.json()
    assert set(body) == PUBLIC_KEYS
    assert body["owner_role"] == "Owner" and body["owner_photo_url"] is None and body["shop_name"] == ""
    client.get("/api/shop-profile")
    assert db.scalar(select(func.count()).select_from(ShopProfile)) == 1


def test_public_never_exposes_gstin(client, monkeypatch):
    monkeypatch.setattr(settings, "shop_gstin", "27ABCDE1234F1Z5")
    assert "27ABCDE1234F1Z5" not in client.get("/api/shop-profile").text


def test_roles(client, make_user, auth_header, staff):
    assert client.get("/api/admin/shop-profile").status_code == 401
    for h in (staff, auth_header(make_user(Role.user))):
        assert client.get("/api/admin/shop-profile", headers=h).status_code == 403
        assert client.patch("/api/admin/shop-profile", json={"tagline": "x"}, headers=h).status_code == 403
        assert client.put("/api/admin/shop-profile", json={"tagline": "x"}, headers=h).status_code == 403
        assert _photo(client, h).status_code == 403
        assert client.delete("/api/admin/shop-profile/owner-photo", headers=h).status_code == 403


def test_update_and_normalise(client, admin, db):
    r = client.put("/api/admin/shop-profile", headers=admin, json={
        "shop_name": " Sandip Mobile ", "phone": "+91 98765 43210", "whatsapp": "098765-43211",
        "map_url": "https://maps.example.com/x", "owner_name": "Demo Owner", "hours": "10-8"})
    assert r.status_code == 200, r.text
    b = r.json()
    assert (b["shop_name"], b["phone"], b["whatsapp"]) == ("Sandip Mobile", "9876543210", "9876543211")
    assert client.get("/api/shop-profile").json()["owner_name"] == "Demo Owner"
    # PATCH only touches sent fields; empty string clears
    client.patch("/api/admin/shop-profile", json={"tagline": "Hi"}, headers=admin)
    client.patch("/api/admin/shop-profile", json={"hours": ""}, headers=admin)
    b = client.get("/api/shop-profile").json()
    assert b["tagline"] == "Hi" and b["hours"] == "" and b["phone"] == "9876543210"
    client.patch("/api/admin/shop-profile", json={"owner_role": ""}, headers=admin)
    assert client.get("/api/shop-profile").json()["owner_role"] == "Owner"
    assert db.scalar(select(func.count()).select_from(ShopProfile)) == 1


@pytest.mark.parametrize("body", [
    {"phone": "12345"}, {"whatsapp": "abc"}, {"map_url": "javascript:alert(1)"}, {"map_url": "maps.google.com"},
    {"shop_name": "x" * 121}, {"tagline": "x" * 161}, {"owner_message": "x" * 1501}, {"about_text": "x" * 3001},
    {"owner_name": "bad\x00name"}, {"unknown": "x"},
])
def test_validation_422(client, admin, body):
    assert client.patch("/api/admin/shop-profile", json=body, headers=admin).status_code == 422


def test_photo_upload_replace_delete(client, admin, upload_dir):
    r = _photo(client, admin)
    assert r.status_code == 200 and r.json()["owner_photo_url"].startswith("/uploads/")
    first = list(upload_dir.glob("*.webp"))
    assert len(first) == 1
    r2 = _photo(client, admin)
    second = list(upload_dir.glob("*.webp"))
    assert len(second) == 1 and second != first
    assert client.get("/api/shop-profile").json()["owner_photo_url"] == r2.json()["owner_photo_url"]
    assert client.delete("/api/admin/shop-profile/owner-photo", headers=admin).status_code == 204
    assert list(upload_dir.iterdir()) == []
    assert client.get("/api/shop-profile").json()["owner_photo_url"] is None
    assert client.delete("/api/admin/shop-profile/owner-photo", headers=admin).status_code == 204


def test_photo_rejects_bad_and_oversize_keeps_old(client, admin, upload_dir):
    _photo(client, admin)
    for blob in (b"nope", b"\0" * (5 * 1024 * 1024 + 1)):
        r = client.post("/api/admin/shop-profile/owner-photo",
                        files={"file": ("o.png", io.BytesIO(blob), "image/png")}, headers=admin)
        assert r.status_code == 422
    assert len(list(upload_dir.glob("*.webp"))) == 1
    assert client.get("/api/shop-profile").json()["owner_photo_url"] is not None


def test_writes_audited(client, admin, db):
    client.patch("/api/admin/shop-profile", json={"tagline": "x"}, headers=admin)
    _photo(client, admin)
    acts = [(a.action, a.entity) for a in db.scalars(select(AuditLog).order_by(AuditLog.id))]
    assert acts == [("update", "shop_profile")] * 2


def test_invoice_pdf_prefers_profile_with_settings_fallback(db):
    from app.shop_profile import shop_info
    s = shop_info(db)
    assert (s.name, s.address, s.phone) == (settings.shop_name, settings.shop_address, settings.shop_phone)
    p = db.get(ShopProfile, 1)
    p.shop_name, p.phone = "Profile Shop", "9876543210"
    db.commit()
    s = shop_info(db)
    assert (s.name, s.phone, s.address) == ("Profile Shop", "+91 98765 43210", settings.shop_address)
    assert s.gstin == settings.shop_gstin
