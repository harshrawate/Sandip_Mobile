from datetime import date, timedelta
from decimal import Decimal

import pytest

from app.models.booking import VisitBooking
from app.models.catalog import Category, Product
from app.models.customer import Customer
from app.models.stock import StockEntry
from app.models.user import Role

N = 25


@pytest.fixture
def staff(make_user, auth_header):
    return auth_header(make_user(Role.admin))


def _seed_products(db, hidden_extra=True):
    cat = Category(name="Phones", slug="phones")
    db.add(cat)
    db.flush()
    for i in range(N):
        # identical price and created_at-ish values force the id tiebreaker to matter
        db.add(Product(category_id=cat.id, name=f"Phone {i:02d}", slug=f"phone-{i}", brand="Acme",
                       price=Decimal("100"), is_featured=i % 2 == 0))
    if hidden_extra:
        db.add(Product(category_id=cat.id, name="Secret", slug="secret", brand="Acme",
                       price=Decimal("100"), is_hidden=True))
    db.commit()


def _seed_bookings(db):
    db.add_all([VisitBooking(name=f"B{i}", phone="9876543210") for i in range(N)])
    db.commit()


def _seed_customers(db):
    db.add_all([Customer(name="Same Name", phone="9876543210", dues=Decimal("5")) for _ in range(N)])
    db.commit()


def _seed_stock(db):
    d = date.today()
    db.add_all([StockEntry(entry_date=d, item_name=f"Item {i}", quantity=2, unit_cost=Decimal("10"))
                for i in range(N)])
    db.commit()


def _seed_invoices(client, db, staff):
    c = Customer(name="Ravi", phone="9876543210")
    db.add(c)
    db.commit()
    for _ in range(N):
        r = client.post("/api/admin/invoices", headers=staff, json={
            "customer_id": c.id, "items": [{"description": "X", "quantity": 1, "unit_price": "10",
                                            "tax_rate": "0"}]})
        assert r.status_code == 201


ENDPOINTS = {
    "products": ("/api/products", False, _seed_products, N),
    "admin_products": ("/api/admin/products", True, _seed_products, N + 1),
    "bookings": ("/api/admin/bookings", True, _seed_bookings, N),
    "customers": ("/api/admin/customers", True, _seed_customers, N),
    "stock": ("/api/admin/stock", True, _seed_stock, N),
}


@pytest.fixture(params=[*ENDPOINTS, "invoices", "stock_report"])
def endpoint(request, client, db, staff):
    name = request.param
    if name == "invoices":
        _seed_invoices(client, db, staff)
        return "/api/admin/invoices", staff, N, {}
    if name == "stock_report":
        _seed_stock(db)
        return "/api/admin/stock/report", staff, N, {"period": "day"}
    url, authed, seed, total = ENDPOINTS[name]
    seed(db)
    return url, (staff if authed else {}), total, {}


def _items(r):
    assert r.status_code == 200, r.text
    body = r.json()
    return body["entries"] if isinstance(body, dict) else body


def _get(client, ep, **params):
    url, headers, _, base = ep
    return client.get(url, headers=headers, params={**base, **params})


def test_default_page_is_20_with_total_header(client, endpoint):
    r = _get(client, endpoint)
    assert len(_items(r)) == 20
    assert r.headers["X-Total-Count"] == str(endpoint[2])


def test_pages_do_not_overlap_and_last_is_partial(client, endpoint):
    p1 = _get(client, endpoint, limit=10, offset=0)
    p2 = _get(client, endpoint, limit=10, offset=10)
    p3 = _get(client, endpoint, limit=10, offset=20)
    ids = [[i["id"] for i in _items(p)] for p in (p1, p2, p3)]
    assert [len(x) for x in ids] == [10, 10, endpoint[2] - 20]
    flat = sum(ids, [])
    assert len(flat) == len(set(flat)) == endpoint[2]
    assert p3.headers["X-Total-Count"] == str(endpoint[2])


def test_ordering_is_stable_across_repeated_calls(client, endpoint):
    a = [i["id"] for i in _items(_get(client, endpoint, limit=100))]
    b = [i["id"] for i in _items(_get(client, endpoint, limit=100))]
    paged = []
    for off in (0, 7, 14, 21):
        paged += [i["id"] for i in _items(_get(client, endpoint, limit=7, offset=off))]
    assert a == b == paged


def test_offset_past_end_is_empty_but_total_kept(client, endpoint):
    r = _get(client, endpoint, offset=1000)
    assert _items(r) == []
    assert r.headers["X-Total-Count"] == str(endpoint[2])


@pytest.mark.parametrize("params", [{"limit": 101}, {"limit": 0}, {"limit": -1}, {"offset": -1},
                                    {"limit": "abc"}, {"offset": "x"}])
def test_bad_limit_or_offset_422(client, endpoint, params):
    assert _get(client, endpoint, **params).status_code == 422


def test_limit_100_accepted(client, endpoint):
    assert _get(client, endpoint, limit=100).status_code == 200


def test_public_hidden_products_excluded_from_total(client, db):
    _seed_products(db)
    r = client.get("/api/products", params={"limit": 5})
    assert r.headers["X-Total-Count"] == str(N)


def test_public_products_filters_with_pagination(client, db):
    _seed_products(db)
    r = client.get("/api/products", params={"featured": "true", "limit": 5, "offset": 10})
    assert r.headers["X-Total-Count"] == "13"
    assert len(r.json()) == 3
    r = client.get("/api/products", params={"q": "phone 1", "limit": 3})
    assert r.headers["X-Total-Count"] == "10"  # Phone 10..19
    assert len(r.json()) == 3
    r = client.get("/api/products", params={"category": "phones", "sort": "price_asc", "limit": 4, "offset": 4})
    assert [p["id"] for p in r.json()] == sorted(p["id"] for p in r.json())
    assert r.headers["X-Total-Count"] == str(N)


def test_admin_products_search(client, db, staff):
    _seed_products(db)
    r = client.get("/api/admin/products", headers=staff, params={"q": "secret"})
    assert [p["name"] for p in r.json()] == ["Secret"]
    assert r.headers["X-Total-Count"] == "1"


def test_bookings_status_filter_with_pagination(client, db, staff):
    _seed_bookings(db)
    for b in db.query(VisitBooking).order_by(VisitBooking.id).limit(7).all():
        b.status = "contacted"
    db.commit()
    r = client.get("/api/admin/bookings", headers=staff, params={"status": "contacted", "limit": 5, "offset": 5})
    assert r.headers["X-Total-Count"] == "7"
    assert len(r.json()) == 2


def test_customers_search_and_sort_with_pagination(client, db, staff):
    _seed_customers(db)
    db.add(Customer(name="Zed Unique", phone="9000000001", dues=Decimal("999")))
    db.commit()
    r = client.get("/api/admin/customers", headers=staff, params={"q": "unique", "limit": 5})
    assert r.headers["X-Total-Count"] == "1"
    r = client.get("/api/admin/customers", headers=staff, params={"sort": "dues_desc", "limit": 5})
    assert r.json()[0]["name"] == "Zed Unique"
    assert r.headers["X-Total-Count"] == str(N + 1)


def test_stock_filters_with_pagination(client, db, staff):
    _seed_stock(db)
    old = date.today() - timedelta(days=30)
    db.add_all([StockEntry(entry_date=old, item_name="Old", quantity=1, unit_cost=Decimal("1"))
                for _ in range(3)])
    db.commit()
    r = client.get("/api/admin/stock", headers=staff, params={"date_to": str(old), "limit": 2})
    assert r.headers["X-Total-Count"] == "3"
    assert len(r.json()) == 2
    r = client.get("/api/admin/stock", headers=staff, params={"q": "item 1", "limit": 5})
    assert r.headers["X-Total-Count"] == "11"  # Item 1, Item 10..19


def test_stock_report_totals_cover_whole_period_not_page(client, db, staff):
    _seed_stock(db)
    r = client.get("/api/admin/stock/report", headers=staff, params={"period": "day", "limit": 5, "offset": 20})
    body = r.json()
    assert len(body["entries"]) == 5
    assert body["total_items"] == N * 2
    assert body["total_value"] == f"{N * 20:.2f}"
    assert r.headers["X-Total-Count"] == str(N)


def test_invoices_filters_with_pagination(client, db, staff):
    _seed_invoices(client, db, staff)
    r = client.get("/api/admin/invoices", headers=staff, params={"status": "active", "limit": 10, "offset": 20})
    assert r.headers["X-Total-Count"] == str(N)
    assert len(r.json()) == 5
    r = client.get("/api/admin/invoices", headers=staff, params={"q": "nomatch"})
    assert r.json() == [] and r.headers["X-Total-Count"] == "0"


def test_cors_exposes_total_header(client):
    r = client.options("/api/products", headers={"Origin": "http://localhost:5173",
                                                 "Access-Control-Request-Method": "GET"})
    r = client.get("/api/products", headers={"Origin": "http://localhost:5173"})
    assert "x-total-count" in r.headers.get("access-control-expose-headers", "").lower()


def test_bookings_include_product_name(client, db, staff):
    _seed_products(db)
    pid = db.query(Product).filter_by(slug="phone-3").one().id
    db.add_all([VisitBooking(name="A", phone="9876543210", product_id=pid),
                VisitBooking(name="B", phone="9876543210")])
    db.commit()
    rows = client.get("/api/admin/bookings", headers=staff).json()
    by = {r["name"]: r["product_name"] for r in rows}
    assert by == {"A": "Phone 03", "B": None}


def test_patch_booking_returns_product_name(client, db, staff):
    _seed_products(db)
    pid = db.query(Product).filter_by(slug="phone-3").one().id
    b = VisitBooking(name="A", phone="9876543210", product_id=pid)
    db.add(b)
    db.commit()
    r = client.patch(f"/api/admin/bookings/{b.id}", headers=staff, json={"note": "hi"})
    assert r.json()["product_name"] == "Phone 03"


def _brand_products(db):
    phones = Category(name="Phones", slug="phones")
    audio = Category(name="Audio", slug="audio")
    db.add_all([phones, audio])
    db.flush()
    db.add_all([
        Product(category_id=phones.id, name="A1", slug="a1", brand="Zed", price=1),
        Product(category_id=phones.id, name="A2", slug="a2", brand="Acme", price=1),
        Product(category_id=phones.id, name="A3", slug="a3", brand="Acme", price=1),
        Product(category_id=phones.id, name="A4", slug="a4", brand="", price=1),
        Product(category_id=phones.id, name="Hid", slug="hid", brand="Ghost", price=1, is_hidden=True),
        Product(category_id=audio.id, name="Buds", slug="buds", brand="Boat", price=1),
    ])
    db.commit()


def test_brands_distinct_sorted_excludes_hidden_and_empty(client, db):
    _brand_products(db)
    r = client.get("/api/products/brands")
    assert r.status_code == 200
    assert r.json() == ["Acme", "Boat", "Zed"]


def test_brands_category_and_search_filters(client, db):
    _brand_products(db)
    assert client.get("/api/products/brands", params={"category": "phones"}).json() == ["Acme", "Zed"]
    assert client.get("/api/products/brands", params={"category": "audio"}).json() == ["Boat"]
    assert client.get("/api/products/brands", params={"q": "buds"}).json() == ["Boat"]


def test_brands_route_not_shadowed_by_slug(client, db):
    _brand_products(db)
    db.add(Product(category_id=db.query(Category).first().id, name="Brands", slug="brands", brand="X", price=1))
    db.commit()
    assert isinstance(client.get("/api/products/brands").json(), list)


@pytest.mark.parametrize("url", ["/api/admin/products", "/api/admin/bookings", "/api/admin/customers",
                                 "/api/admin/stock", "/api/admin/stock/report?period=day",
                                 "/api/admin/invoices"])
def test_paged_admin_routes_need_auth_and_staff_role(client, make_user, auth_header, url):
    assert client.get(url).status_code == 401
    assert client.get(url, headers=auth_header(make_user(Role.user))).status_code == 403
    assert client.get(url, headers=auth_header(make_user(Role.employee))).status_code == 200
