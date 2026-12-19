import io
from datetime import date, datetime, timezone
from pathlib import Path

import pytest
from PIL import Image
from sqlalchemy import select

from app.config import settings
from app.models.audit import AuditLog
from app.models.offer import Offer
from app.models.user import Role
from app.routers import offers as offers_mod


@pytest.fixture(autouse=True)
def upload_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    return tmp_path


@pytest.fixture
def today(monkeypatch):
    monkeypatch.setattr(offers_mod, "today_ist", lambda now=None: date(2026, 12, 19))


def _png(w=1600, h=700):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), "green").save(buf, "PNG")
    buf.seek(0)
    return buf


@pytest.fixture
def staff(make_user, auth_header):
    return auth_header(make_user(Role.employee))


@pytest.fixture
def admin(make_user, auth_header):
    return auth_header(make_user(Role.admin))


def _create(client, h, title="Diwali sale", **form):
    data = {"title": title, **form}
    return client.post("/api/admin/offers", data=data, files={"file": ("a.png", _png(), "image/png")}, headers=h)


def test_create_and_public_shape(client, staff, today, upload_dir):
    r = _create(client, staff, link_url="/p/phone-x")
    assert r.status_code == 201, r.text
    assert r.json()["sort_order"] == 0 and r.json()["is_active"] is True
    assert len(list(upload_dir.glob("*.webp"))) == 1
    pub = client.get("/api/offers").json()
    assert len(pub) == 1
    assert set(pub[0]) == {"id", "title", "image_url", "link_url"}
    assert pub[0]["image_url"].startswith("/uploads/") and pub[0]["link_url"] == "/p/phone-x"



def test_public_filters_active_and_window(client, staff, today, db):
    _create(client, staff, "active")
    _create(client, staff, "off", is_active="false")
    _create(client, staff, "future", starts_on="2026-12-20")
    _create(client, staff, "past", ends_on="2026-12-18")
    _create(client, staff, "last day", ends_on="2026-12-19")
    _create(client, staff, "first day", starts_on="2026-12-19")
    titles = [o["title"] for o in client.get("/api/offers").json()]
    assert titles == ["active", "last day", "first day"]


def test_today_ist_boundary():
    # 18:30 UTC on the 19th is exactly midnight IST of the 20th.
    assert offers_mod.today_ist(datetime(2026, 12, 19, 18, 29, tzinfo=timezone.utc)) == date(2026, 12, 19)
    assert offers_mod.today_ist(datetime(2026, 12, 19, 18, 30, tzinfo=timezone.utc)) == date(2026, 12, 20)


def test_public_needs_no_auth_admin_does(client, make_user, auth_header):
    assert client.get("/api/offers").status_code == 200
    assert client.get("/api/admin/offers").status_code == 401
    assert client.get("/api/admin/offers", headers=auth_header(make_user(Role.user))).status_code == 403
    assert client.post("/api/admin/offers", data={"title": "x"},
                       files={"file": ("a.png", _png(), "image/png")},
                       headers=auth_header(make_user(Role.user))).status_code == 403


@pytest.mark.parametrize("link", ["javascript:alert(1)", "//evil.com", "ftp://x.com/a", "/a b", "http://", "foo",
                                  "/a\\b"])
def test_bad_link_rejected(client, staff, upload_dir, link):
    r = _create(client, staff, link_url=link)
    assert r.status_code == 422
    assert list(upload_dir.iterdir()) == []


@pytest.mark.parametrize("link", ["/category/mobiles", "https://example.com/x?y=1", "http://example.com"])
def test_good_link(client, staff, link):
    assert _create(client, staff, link_url=link).status_code == 201


def test_title_and_dates_validation(client, staff, upload_dir):
    assert _create(client, staff, "x" * 81).status_code == 422
    assert _create(client, staff, "   ").status_code == 422
    assert _create(client, staff, starts_on="2026-12-20", ends_on="2026-12-19").status_code == 422
    assert _create(client, staff, starts_on="not-a-date").status_code == 422
    assert list(upload_dir.iterdir()) == []


def test_bad_and_oversize_image(client, staff, upload_dir):
    r = client.post("/api/admin/offers", data={"title": "x"},
                    files={"file": ("a.png", io.BytesIO(b"nope"), "image/png")}, headers=staff)
    assert r.status_code == 422
    r = client.post("/api/admin/offers", data={"title": "x"},
                    files={"file": ("a.png", io.BytesIO(b"\0" * (5 * 1024 * 1024 + 1)), "image/png")},
                    headers=staff)
    assert r.status_code == 422
    assert client.post("/api/admin/offers", data={"title": "x"}, headers=staff).status_code == 422
    assert list(upload_dir.iterdir()) == []


def test_ordering_move_reorder(client, staff, today):
    ids = [_create(client, staff, t).json()["id"] for t in "abc"]
    assert [o["title"] for o in client.get("/api/offers").json()] == ["a", "b", "c"]
    r = client.post(f"/api/admin/offers/{ids[2]}/move", json={"direction": "up"}, headers=staff)
    assert [o["title"] for o in r.json()] == ["a", "c", "b"]
    client.post(f"/api/admin/offers/{ids[0]}/move", json={"direction": "up"}, headers=staff)  # no-op at top
    assert [o["title"] for o in client.get("/api/offers").json()] == ["a", "c", "b"]
    assert client.post("/api/admin/offers/reorder", json={"ids": [ids[1], ids[0], ids[2]]},
                       headers=staff).status_code == 204
    assert [o["title"] for o in client.get("/api/offers").json()] == ["b", "a", "c"]
    assert client.post("/api/admin/offers/reorder", json={"ids": [ids[0]]}, headers=staff).status_code == 422
    assert client.post("/api/admin/offers/reorder", json={"ids": [ids[0]] * 3}, headers=staff).status_code == 422
    assert client.post(f"/api/admin/offers/{ids[0]}/move", json={"direction": "sideways"},
                       headers=staff).status_code == 422


def test_admin_list_paginated(client, staff):
    for i in range(3):
        _create(client, staff, f"o{i}")
    r = client.get("/api/admin/offers?limit=2&offset=0", headers=staff)
    assert len(r.json()) == 2 and r.headers["X-Total-Count"] == "3"
    assert client.get("/api/admin/offers?limit=2&offset=2", headers=staff).json()[0]["title"] == "o2"


def test_patch_toggle_and_validation(client, staff, today):
    oid = _create(client, staff, link_url="/x").json()["id"]
    r = client.patch(f"/api/admin/offers/{oid}", json={"is_active": False, "link_url": None, "title": "New"},
                     headers=staff)
    assert r.status_code == 200 and r.json()["link_url"] is None and r.json()["title"] == "New"
    assert client.get("/api/offers").json() == []
    assert client.patch(f"/api/admin/offers/{oid}", json={"link_url": "javascript:x"}, headers=staff).status_code == 422
    client.patch(f"/api/admin/offers/{oid}", json={"starts_on": "2026-12-10"}, headers=staff)
    assert client.patch(f"/api/admin/offers/{oid}", json={"ends_on": "2026-12-01"}, headers=staff).status_code == 422
    assert client.patch("/api/admin/offers/999", json={"title": "x"}, headers=staff).status_code == 404


def test_replace_image_removes_old_file(client, staff, upload_dir):
    oid = _create(client, staff).json()["id"]
    old = next(upload_dir.glob("*.webp"))
    r = client.post(f"/api/admin/offers/{oid}/image", files={"file": ("b.png", _png(), "image/png")}, headers=staff)
    assert r.status_code == 200
    files = list(upload_dir.glob("*.webp"))
    assert len(files) == 1 and files[0] != old
    bad = client.post(f"/api/admin/offers/{oid}/image", files={"file": ("b.png", io.BytesIO(b"x"), "image/png")},
                      headers=staff)
    assert bad.status_code == 422 and len(list(upload_dir.glob("*.webp"))) == 1


def test_delete_admin_only_removes_file(client, staff, admin, upload_dir):
    oid = _create(client, staff).json()["id"]
    assert client.delete(f"/api/admin/offers/{oid}", headers=staff).status_code == 403
    assert len(list(upload_dir.glob("*.webp"))) == 1
    assert client.delete(f"/api/admin/offers/{oid}", headers=admin).status_code == 204
    assert list(upload_dir.iterdir()) == []
    assert client.delete(f"/api/admin/offers/{oid}", headers=admin).status_code == 404


def test_writes_audited(client, staff, admin, db):
    oid = _create(client, staff).json()["id"]
    client.patch(f"/api/admin/offers/{oid}", json={"title": "z"}, headers=staff)
    client.delete(f"/api/admin/offers/{oid}", headers=admin)
    acts = [(a.action, a.entity) for a in db.scalars(select(AuditLog).order_by(AuditLog.id))]
    assert acts == [("create", "offer"), ("update", "offer"), ("delete", "offer")]
