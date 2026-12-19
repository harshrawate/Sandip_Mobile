# Mobile Shop Website and Back Office Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a phone-first shop website (public catalog and visit booking) with a role-based admin panel for products, bookings, employees, customer dues, stock entries and invoices.

**Architecture:** One Vite React PWA serves the public site and `/admin`. A FastAPI JSON API (SQLAlchemy 2, Alembic) sits on PostgreSQL. Auth is email and password with JWT access and refresh tokens. Invoice PDFs are made server-side with ReportLab.

**Tech Stack:** React, Vite, React Router, Tailwind CSS, vite-plugin-pwa, Vitest and Testing Library; Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, argon2-cffi, PyJWT, Pillow, ReportLab, slowapi, pytest; PostgreSQL 16.

**Spec:** `docs/superpowers/specs/2026-12-19-sandip-mobile-shop-design.md`

## Global Constraints

- Stack is React, Python FastAPI, PostgreSQL. No payment gateway, no cart, no checkout.
- Login is email and password only. No OTP. Customers are guests; role `user` exists in the enum but has no screens.
- Roles are `admin`, `employee`, `user`. Role checks are enforced on the server for every admin route.
- Money is `NUMERIC(12,2)` in the database and `Decimal` in Python, never float. Currency is INR.
- Phone numbers are 10-digit Indian mobiles (start with 6-9).
- Stock entries are a log. Nothing deducts from them. Product availability is a boolean, not a quantity.
- Customer dues is one `NUMERIC` column on `customers`. No ledger table.
- Employees are deactivated, never deleted.
- Cashify-style look: white base, green accent, rounded cards. No Cashify name, logo or copy. Placeholder shop name is "Sandip Mobile", read from one config value.
- Mobile first: design at 360px width, tap targets at least 44px, admin uses a bottom tab bar on phones and a side menu from `md` up.
- Invoice numbers format `INV-0001`, sequential, from a database sequence.

## Review Focus

1. Phone entered as `+91 98765 43210`, `098765-43210` or with spaces: normalised to 10 digits, not rejected for formatting (Task 5).
2. A deactivated employee holding a still-valid token is refused on the next request, and the last active admin cannot be deactivated (Tasks 2, 3).
3. "Received payment" larger than current dues is refused; dues never go negative (Task 10).
4. Invoice with `amount_paid` greater than `total`, or with zero items, is refused (Task 12).
5. Upload that is not an image, or is oversized, is refused and no file is left on disk (Task 4).

---

## Phase 1: Public site, auth, roles, employees, products, bookings

### Task 1: Backend scaffold and test harness

**Files:**
- Create: `backend/pyproject.toml`, `backend/app/main.py`, `backend/app/config.py`, `backend/app/db.py`, `backend/alembic.ini`, `backend/alembic/env.py`, `backend/tests/conftest.py`, `backend/tests/test_health.py`, `.gitignore`, `.env.example`

**Interfaces:**
- Produces: `app.main.app` (FastAPI), `app.config.settings` (fields `database_url`, `jwt_secret`, `shop_name`, `upload_dir`, `cors_origins`), `app.db.get_session() -> Iterator[Session]`, `app.db.Base`. `conftest.py` fixtures: `client` (TestClient on a clean test database, tables created per session and truncated per test), `db` (Session).

- [ ] **Step 1:** Run `git init` in the project root. Write `backend/tests/test_health.py::test_health_ok` asserting `client.get("/api/health").json() == {"status": "ok"}` with status 200.
- [ ] **Step 2:** Run `pytest backend/tests/test_health.py -v`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement the files above. `settings` reads from env; tests use a separate database named `shop_test` created by `conftest.py`. Alembic `env.py` imports `Base.metadata`.
- [ ] **Step 4:** Run the test again. Expected: PASS.
- [ ] **Step 5:** `git add -A && git commit -m "chore: backend scaffold and test harness"`.

### Task 2: Users, auth, role guard, audit helper

**Files:**
- Create: `backend/app/models/user.py`, `backend/app/models/audit.py`, `backend/app/security.py`, `backend/app/deps.py`, `backend/app/routers/auth.py`, `backend/app/audit.py`, `backend/scripts/seed_admin.py`, `backend/alembic/versions/0001_users_audit.py`
- Test: `backend/tests/test_auth.py`

**Interfaces:**
- Produces: `models.user.User(id, name, email, password_hash, role: Role, is_active, created_at)`, `Role` enum `admin|employee|user`; `security.hash_password(p: str) -> str`, `verify_password(p: str, h: str) -> bool`, `create_token(user_id: int, kind: Literal["access","refresh"]) -> str`; `deps.current_user() -> User` (rejects inactive users); `deps.require_role(*roles: Role)` dependency factory; `audit.log_action(db: Session, user: User, action: str, entity: str, entity_id: int | None) -> None`.
- Endpoints: `POST /api/auth/login` (`{email, password}` returns `{access_token, refresh_token, user}`), `POST /api/auth/refresh`, `GET /api/auth/me`.
- Test fixtures added to `conftest.py`: `make_user(role, active=True) -> User` and `auth_header(user) -> dict`.

- [ ] **Step 1:** Write tests in `test_auth.py`: `test_login_success_returns_tokens`, `test_login_wrong_password_401`, `test_login_inactive_user_401`, `test_me_requires_token_401`, `test_deactivated_user_token_rejected_on_next_request` (login, deactivate in DB, `GET /api/auth/me` returns 401), `test_require_role_blocks_employee_403` (use a tiny test-only route), `test_login_rate_limited_after_10_attempts_429`, `test_password_hash_is_not_plaintext`.
- [ ] **Step 2:** Run `pytest backend/tests/test_auth.py -v`. Expected: FAIL.
- [ ] **Step 3:** Implement. Argon2 hashing; access token 30 minutes, refresh token 7 days; login limited to 10 per minute per IP with slowapi; `current_user` loads the user from the database each request so deactivation takes effect immediately. `seed_admin.py` takes `--email --name --password` and creates or updates one admin. Generate the migration with Alembic autogenerate.
- [ ] **Step 4:** Run the tests. Expected: all PASS.
- [ ] **Step 5:** Commit `feat: auth, roles, audit helper`.

### Task 3: Employee management API

**Files:**
- Create: `backend/app/routers/employees.py`, `backend/app/schemas/user.py`
- Test: `backend/tests/test_employees.py`

**Interfaces:**
- Consumes: `deps.require_role`, `security.hash_password`, `audit.log_action`.
- Endpoints (admin only): `GET /api/employees`, `POST /api/employees` (`{name, email, password}` creates role `employee`), `PATCH /api/employees/{id}` (`name`, `email`, `is_active`), `POST /api/employees/{id}/reset-password` (`{password}`). No DELETE route.

- [ ] **Step 1:** Write tests: `test_employee_cannot_access_employees_403`, `test_admin_creates_employee_role_is_employee`, `test_duplicate_email_409`, `test_short_password_422` (under 8 chars), `test_deactivate_employee_then_login_fails`, `test_cannot_deactivate_last_active_admin_400`, `test_reset_password_allows_new_login`, `test_create_writes_audit_row`.
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3:** Implement the router and register it in `main.py`. Passwords are never returned in any response.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: employee management api`.

### Task 4: Categories and products API with image upload

**Files:**
- Create: `backend/app/models/catalog.py`, `backend/app/routers/products.py`, `backend/app/routers/categories.py`, `backend/app/schemas/product.py`, `backend/app/images.py`, `backend/alembic/versions/0002_catalog.py`
- Test: `backend/tests/test_products.py`, `backend/tests/test_images.py`

**Interfaces:**
- Produces: models `Category(id, name, slug, sort_order)`, `Product(id, category_id, name, slug, brand, price, mrp, description, specs: JSON, is_available, is_featured, is_hidden, created_at)`, `ProductImage(id, product_id, file_path, sort_order)`; `images.save_image(upload: UploadFile, dest_dir: Path) -> str` (returns relative path; raises `ValueError` for non-image or over 5 MB; resizes to max 1200px wide, re-encodes as WebP).
- Public endpoints: `GET /api/categories`, `GET /api/products?category=&q=&brand=&min_price=&max_price=&sort=price_asc|price_desc|newest&featured=`, `GET /api/products/{slug}`. Hidden products are never returned.
- Admin endpoints (admin or employee; DELETE admin only): `GET/POST /api/admin/products`, `PATCH /api/admin/products/{id}`, `DELETE /api/admin/products/{id}`, `POST /api/admin/products/{id}/images`, `DELETE /api/admin/products/{id}/images/{image_id}`.
- A migration seeds categories Mobiles, Accessories, Home Appliances.

- [ ] **Step 1:** Write tests: `test_public_list_excludes_hidden`, `test_filter_by_category_and_price_range`, `test_search_q_matches_name_and_brand_case_insensitive`, `test_sort_price_asc`, `test_employee_cannot_delete_product_403`, `test_slug_unique_generated_from_name`, `test_mrp_below_price_422`, and in `test_images.py`: `test_non_image_upload_rejected_and_no_file_left`, `test_oversize_upload_rejected`, `test_image_resized_to_1200_wide`.
- [ ] **Step 2:** Run both files. Expected: FAIL.
- [ ] **Step 3:** Implement. Search uses `ILIKE`. Serve `upload_dir` as static files at `/uploads`. Product responses include image URLs ordered by `sort_order`.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: catalog api and image upload`.

### Task 5: Visit bookings API

**Files:**
- Create: `backend/app/models/booking.py`, `backend/app/phone.py`, `backend/app/routers/bookings.py`, `backend/alembic/versions/0003_bookings.py`
- Test: `backend/tests/test_phone.py`, `backend/tests/test_bookings.py`

**Interfaces:**
- Produces: `phone.normalize_phone(raw: str) -> str` (returns 10 digits or raises `ValueError`); model `VisitBooking(id, product_id | None, name, phone, status: BookingStatus, note, created_at, handled_by | None)`, `BookingStatus` enum `new|contacted|visited|closed`.
- Endpoints: public `POST /api/bookings` (`{name, phone, product_id?, website?}`); admin or employee `GET /api/admin/bookings?status=`, `PATCH /api/admin/bookings/{id}` (`status`, `note`).

- [ ] **Step 1:** Write tests. `test_phone.py`: `test_normalize_strips_plus91_spaces_dashes_and_leading_zero` for `"+91 98765 43210"`, `"098765-43210"`, `"9876543210"` all returning `"9876543210"`; `test_normalize_rejects_short_or_starting_with_5` for `"12345"` and `"5876543210"`. `test_bookings.py`: `test_guest_can_book_returns_201_and_status_new`, `test_booking_hidden_product_404`, `test_honeypot_filled_returns_201_but_stores_nothing`, `test_blank_name_422`, `test_rate_limited_after_5_per_minute_429`, `test_employee_updates_status_sets_handled_by`, `test_public_cannot_list_bookings_401`.
- [ ] **Step 2:** Run both. Expected: FAIL.
- [ ] **Step 3:** Implement. The honeypot field is `website`; if non-empty, return the same success response without saving. Rate limit with slowapi at 5 per minute per IP.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: visit bookings api`.

### Task 6: Frontend scaffold, theme, API client, auth context

**Files:**
- Create: `frontend/` Vite React TypeScript app; `src/api/client.ts`, `src/auth/AuthContext.tsx`, `src/auth/RequireRole.tsx`, `src/layouts/PublicLayout.tsx`, `src/theme/tailwind.config.ts`, `src/App.tsx`, `src/test/setup.ts`
- Test: `frontend/src/auth/RequireRole.test.tsx`

**Interfaces:**
- Produces: `api.get/post/patch/del<T>(path, body?) -> Promise<T>` which attaches the access token, refreshes once on 401, then logs out; `useAuth() -> {user, login(email, password), logout()}`; `<RequireRole roles={Role[]}>` redirecting to `/admin/login` when logged out and showing a "not allowed" screen for the wrong role. Tailwind theme tokens: `brand` green, rounded `xl` cards, base font 16px.

- [ ] **Step 1:** Write `RequireRole.test.tsx`: `redirects_to_login_when_logged_out`, `renders_children_for_allowed_role`, `shows_not_allowed_for_employee_on_admin_only_route`.
- [ ] **Step 2:** Run `npm test -- RequireRole`. Expected: FAIL.
- [ ] **Step 3:** Scaffold and implement. Dev server proxies `/api` and `/uploads` to FastAPI. Add vite-plugin-pwa with a manifest (name from a single `SHOP_NAME` constant). Keep tokens in memory plus the refresh token in `localStorage`.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: frontend scaffold and auth`.

### Task 7: Public site pages and booking sheet

**Files:**
- Create: `src/pages/Home.tsx`, `src/pages/Category.tsx`, `src/pages/Product.tsx`, `src/components/ProductCard.tsx`, `src/components/BookVisitSheet.tsx`, `src/components/FilterSheet.tsx`, `src/components/StickyActionBar.tsx`
- Test: `src/components/BookVisitSheet.test.tsx`, `src/pages/Category.test.tsx`

**Interfaces:**
- Consumes: public endpoints from Tasks 4 and 5.
- Routes: `/`, `/c/:categorySlug`, `/search?q=`, `/p/:slug`.
- `<BookVisitSheet productId?: number onClose()>` shows only name and mobile fields.

- [ ] **Step 1:** Write tests: `BookVisitSheet`: `submits_name_and_phone_with_product_id`, `shows_error_for_invalid_phone_without_calling_api`, `shows_shop_address_and_hours_on_success`, `has_hidden_honeypot_field`. `Category`: `renders_two_column_grid_and_applies_filter_from_sheet`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Product page has a sticky bottom bar with "Book shop visit" and a `tel:` / `https://wa.me/` button; shop phone, address, hours come from one `shopConfig.ts`. Product photos use `loading="lazy"`. Check layout at 360px width.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: public catalog and visit booking`.

### Task 8: Admin shell, login and Phase 1 dashboard

**Files:**
- Create: `backend/app/routers/dashboard.py`, `frontend/src/admin/AdminLayout.tsx`, `src/admin/Login.tsx`, `src/admin/Dashboard.tsx`
- Test: `backend/tests/test_dashboard.py`, `frontend/src/admin/AdminLayout.test.tsx`

**Interfaces:**
- Endpoint `GET /api/admin/dashboard` (admin or employee) returns `{new_bookings_today: int, bookings_waiting: int, total_dues: str, stock_in_this_month: str, invoices_this_month: str, latest_bookings: Booking[]}`. Until Tasks 10 to 12 exist, the last three money values return `"0.00"`; those tasks fill them in.
- `AdminLayout` shows a bottom tab bar below `md` and a side menu from `md`. The Employees menu item shows only for admin.

- [ ] **Step 1:** Write tests: backend `test_dashboard_counts_today_bookings_only`, `test_dashboard_requires_staff_role`; frontend `AdminLayout.test.tsx::hides_employees_link_for_employee`, `shows_employees_link_for_admin`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: admin shell and dashboard`.

### Task 8b: Public navbar and static pages (added after owner request)

**Files:**
- Create: `frontend/src/components/Navbar.tsx`, `src/pages/Shop.tsx`, `src/pages/About.tsx`, `src/pages/Contact.tsx`
- Modify: `src/layouts/PublicLayout.tsx`, `src/App.tsx`, `src/shopConfig.ts`
- Test: `src/components/Navbar.test.tsx`, `src/pages/Contact.test.tsx`

**Interfaces:**
- Consumes: `shopConfig` (name, phone, WhatsApp, address, hours, map link), existing Category listing component from Task 7.
- Produces: routes `/shop`, `/about`, `/contact`. Navbar links in order: Home `/`, Shop `/shop`, About Us `/about`, Contact Us `/contact`.

- [ ] **Step 1:** Write tests: `Navbar::renders_four_links_in_order`, `Navbar::marks_current_route_active`, `Navbar::mobile_menu_toggles_and_closes_on_navigate`, `Contact::shows_address_hours_and_tel_and_whatsapp_links_from_config`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Navbar is sticky on top, shop name on the left, links on the right from `md` up and a 44px menu button below `md`. `/shop` reuses the Task 7 product grid and filters with no category preselected. The admin area does not show this navbar.
- [ ] **Step 4:** Run `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: public navbar, shop, about and contact pages`.

### Task 8c: Demo data script (added after owner request)

**Files:**
- Create: `backend/scripts/seed_demo.py`
- Test: `backend/tests/test_seed_demo.py`

**Interfaces:**
- Consumes: `Category`, `Product`, `ProductImage` models, `images.save_image`-style WebP writing, `settings.upload_dir`, `hash_password`, `User`.
- Produces: CLI `python scripts/seed_demo.py` (idempotent): creates a demo admin `admin@demo.local` / `admin12345` and an employee `staff@demo.local` / `staff12345` if missing, and about 12 products (5 Mobiles, 4 Accessories, 3 Home Appliances: refrigerator, washing machine, and one more) with realistic names, brands, INR price and MRP, specs, 2 featured, 1 not available, each with one generated placeholder WebP image (Pillow, brand-green background with the product name). Never runs automatically and refuses to run when `APP_ENV=production`.

- [ ] **Step 1:** Write tests: `test_seed_creates_products_across_all_three_categories`, `test_seed_is_idempotent_second_run_adds_nothing`, `test_seed_refuses_in_production`, `test_seeded_products_visible_on_public_list_and_have_images`.
- [ ] **Step 2:** Run the test file. Expected: FAIL.
- [ ] **Step 3:** Implement `run(db: Session, upload_dir: Path) -> dict[str, int]` returning counts, plus the CLI wrapper. Add `app_env` to settings (default `development`).
- [ ] **Step 4:** Run the tests and run the script once against the dev DB. Expected: PASS; `GET /api/products` returns the items.
- [ ] **Step 5:** Commit `feat: demo data seed script`.

### Task 8d: Public page layout polish (added after owner feedback)

**Files:**
- Create: `frontend/src/components/Hero.tsx`, `src/components/Footer.tsx`
- Modify: `src/layouts/PublicLayout.tsx`, `src/pages/Home.tsx`, `src/pages/Category.tsx`, `src/components/ProductCard.tsx`
- Test: `src/components/Footer.test.tsx`, `src/pages/Home.test.tsx`

**Interfaces:**
- Consumes: `shopConfig`, product list API, existing `ProductCard`.
- Produces: `<Hero/>` (full-width green banner: headline, one line, "Shop now" and "Book shop visit" buttons), `<Footer/>` on every public page (shop name, address, hours, tel/WhatsApp/map links, the four nav links).

- [ ] **Step 1:** Write tests: `Footer::shows_address_hours_and_contact_links_from_config`, `Footer::lists_four_nav_links`, `Home::renders_hero_and_category_tiles`, `Home::shows_friendly_empty_state_when_no_featured_products`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Content width stays centred (max 1200px) but the hero background is full-width; product grid is 2 columns on phones, 3 from `md`, 4 from `lg`; the page uses `min-h-screen` with the footer pushed to the bottom so short pages do not leave a blank area; category tiles show an icon/emoji and are taller on desktop. The mobile layout at 360px must stay unchanged in feel: no horizontal scroll.
- [ ] **Step 4:** Run `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: hero, footer and responsive grid polish`.

### Task 9: Admin screens for products, bookings, employees

**Files:**
- Create: `src/admin/Products.tsx`, `src/admin/ProductForm.tsx`, `src/admin/Bookings.tsx`, `src/admin/Employees.tsx`
- Test: `src/admin/ProductForm.test.tsx`, `src/admin/Bookings.test.tsx`, `src/admin/Employees.test.tsx`

**Interfaces:**
- Consumes: Task 3, 4 and 5 admin endpoints. Delete buttons render only for admin.

- [ ] **Step 1:** Write tests: `ProductForm::blocks_save_when_mrp_below_price`, `ProductForm::uploads_selected_photos_after_save`; `Bookings::changes_status_and_saves_note`, `Bookings::phone_is_tap_to_call_link`; `Employees::creates_employee_and_shows_in_list`, `Employees::deactivate_requires_confirm`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement with large inputs and one-column forms on phones.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: admin products, bookings, employees screens`.

---

## Phase 2: Customers and dues, stock entries, invoices

### Task 10: Customers and dues

**Files:**
- Create: `backend/app/models/customer.py`, `backend/app/routers/customers.py`, `backend/alembic/versions/0004_customers.py`, `frontend/src/admin/Customers.tsx`, `src/admin/CustomerForm.tsx`
- Test: `backend/tests/test_customers.py`, `frontend/src/admin/Customers.test.tsx`

**Interfaces:**
- Produces: model `Customer(id, name, phone, address, dues: Decimal, note, created_at)`; endpoints (admin or employee, DELETE admin only) `GET /api/admin/customers?q=&sort=dues_desc|name`, `POST`, `PATCH /{id}`, `DELETE /{id}`, `POST /api/admin/customers/{id}/payment` (`{amount}` subtracts from dues). Function `customers.add_dues(db, customer_id: int, amount: Decimal) -> Customer`, used by Task 12.

- [ ] **Step 1:** Write tests: `test_create_customer_normalises_phone`, `test_negative_dues_422`, `test_payment_reduces_dues`, `test_payment_greater_than_dues_422_and_dues_unchanged`, `test_payment_zero_or_negative_422`, `test_sort_dues_desc`, `test_employee_cannot_delete_customer_403`; frontend `Received_payment_button_updates_displayed_dues`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Update the dashboard `total_dues` to the sum of `customers.dues`. Payment update uses `SELECT ... FOR UPDATE` so two payments cannot overdraw.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: customers and dues`.

### Task 11: Stock entries and period reports

**Files:**
- Create: `backend/app/models/stock.py`, `backend/app/routers/stock.py`, `backend/alembic/versions/0005_stock.py`, `frontend/src/admin/Stock.tsx`
- Test: `backend/tests/test_stock.py`, `frontend/src/admin/Stock.test.tsx`

**Interfaces:**
- Produces: model `StockEntry(id, entry_date, item_name, product_id | None, quantity: int, unit_cost: Decimal, supplier, note, created_by)`. Endpoints: `GET/POST /api/admin/stock` (admin or employee), `PATCH/DELETE /api/admin/stock/{id}` (admin only), `GET /api/admin/stock/report?period=day|week|month&date=YYYY-MM-DD` returning `{from, to, total_items: int, total_value: str, entries: StockEntry[]}`. Weeks run Monday to Sunday.

- [ ] **Step 1:** Write tests: `test_report_day_sums_only_that_date`, `test_report_week_is_monday_to_sunday`, `test_report_month_boundaries`, `test_total_value_is_quantity_times_unit_cost`, `test_zero_quantity_422`, `test_employee_cannot_edit_entry_403`, `test_stock_entry_does_not_change_product_availability`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement and fill in `stock_in_this_month` on the dashboard. The frontend has Day, Week and Month tabs and an add form defaulting to today.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: stock entries and reports`.

### Task 11b: Consistent loaders everywhere (added after owner request)

**Files:**
- Create: `frontend/src/components/Loader.tsx` (exports `Spinner`, `PageLoader`, `InlineLoader`, `ButtonSpinner`, `SkeletonCard`, `SkeletonRows`), `src/components/Loader.test.tsx`
- Modify: every page and form that fetches or submits (public Home, Category/Shop, Product, BookVisitSheet; admin Login, Dashboard, Products, ProductForm, Bookings, Employees, Customers, CustomerForm, Stock), the lazy route fallback in `src/App.tsx`, and the auth restore state in `RequireRole`.

**Interfaces:**
- Produces: `<Spinner size="sm|md|lg" label?: string/>` (CSS-only, brand green, `role="status"`, visually hidden label "Loading", respects `prefers-reduced-motion`), `<PageLoader/>` (centred spinner for whole-page waits, min-height so the footer does not jump), `<InlineLoader label/>` (spinner + short text for sections), `<ButtonSpinner/>` (spinner inside a button; the button shows it and is disabled and `aria-busy="true"` while busy), `<SkeletonCard/>` and `<SkeletonRows count/>` (shimmer placeholders for product grids and admin lists).

- [ ] **Step 1:** Write tests: `Loader::spinner_has_status_role_and_accessible_label`, `Loader::button_spinner_sets_aria_busy_and_disables`, `Loader::skeleton_rows_renders_requested_count`, `Loader::reduced_motion_disables_animation_class`, `Pages::each_data_page_shows_loader_while_fetching` (one parametrised test over Home, Category, Product, Dashboard, Products, Bookings, Employees, Customers, Stock with a never-resolving mocked api).
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the components, then replace every ad-hoc "Loading..." text or spinner with them: skeleton grids for product lists, skeleton rows for admin lists, `PageLoader` for route-level and auth-restore waits, `ButtonSpinner` on every submit/save/delete/payment button. Wrap lazy routes in `Suspense` with `PageLoader`. Show a loader only after a 150 ms delay so fast responses do not flash.
- [ ] **Step 4:** Run `npm test` and `npm run build`. Expected: PASS, no new warnings.
- [ ] **Step 5:** Commit `feat: consistent loaders across the app`.

### Task 12: Invoices and PDF

**Files:**
- Create: `backend/app/models/invoice.py`, `backend/app/invoice_math.py`, `backend/app/pdf.py`, `backend/app/routers/invoices.py`, `backend/alembic/versions/0006_invoices.py`, `frontend/src/admin/Invoices.tsx`, `src/admin/InvoiceForm.tsx`
- Test: `backend/tests/test_invoice_math.py`, `backend/tests/test_invoices.py`, `frontend/src/admin/InvoiceForm.test.tsx`

**Interfaces:**
- Produces: models `Invoice(id, number, customer_id, date, subtotal, discount, tax_total, total, amount_paid, add_remainder_to_dues: bool, status: active|cancelled, created_by)`, `InvoiceItem(id, invoice_id, description, quantity, unit_price, tax_rate)`; `invoice_math.compute(items: list[ItemIn], discount: Decimal) -> Totals(subtotal, tax_total, total)` where `tax_total` is the sum of `quantity*unit_price*tax_rate/100` per line and `total = subtotal + tax_total - discount`, rounded to 2 places half-up; `pdf.render_invoice(invoice: Invoice, shop: ShopConfig) -> bytes`.
- Endpoints (admin or employee): `GET /api/admin/invoices`, `POST /api/admin/invoices`, `GET /api/admin/invoices/{id}`, `GET /api/admin/invoices/{id}/pdf` (`application/pdf`); `POST /api/admin/invoices/{id}/cancel` (admin only). Number comes from a Postgres sequence formatted `INV-%04d`.
- Plan decision: cancelling an invoice subtracts the amount it added to dues, never below 0; cancelled invoices stay listed and are excluded from `invoices_this_month`.

- [ ] **Step 1:** Write tests. Math: `test_compute_two_lines_with_18_percent_tax` (2 x 500.00 at 18 returns subtotal 1000.00, tax 180.00, total 1180.00), `test_discount_reduces_total`, `test_rounding_half_up`. API: `test_creates_invoice_with_number_inv_0001_then_0002`, `test_amount_paid_greater_than_total_422`, `test_zero_items_422`, `test_discount_greater_than_subtotal_plus_tax_422`, `test_remainder_added_to_customer_dues_when_flag_true`, `test_remainder_not_added_when_flag_false`, `test_pdf_endpoint_returns_pdf_bytes_starting_with_percent_pdf`, `test_cancel_reverses_dues_and_marks_cancelled`, `test_employee_cannot_cancel_403`, `test_concurrent_creates_get_unique_numbers`. Frontend: `InvoiceForm::shows_live_total_and_remainder`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Create the invoice, items and the dues update in one transaction using `customers.add_dues`. The PDF shows shop details, invoice number, date, customer, items, tax, discount, total, paid and balance. The frontend offers Download and a Share button using `navigator.share` with a fallback to a `wa.me` link. Fill in `invoices_this_month` on the dashboard.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: invoices and pdf`.

### Task 13: Deploy setup and phone-size smoke test

**Files:**
- Create: `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `deploy/nginx.conf`, `README.md`, `frontend/e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: everything above. Nginx serves the built frontend, proxies `/api` and `/uploads`, and serves uploads from a volume.

- [ ] **Step 1:** Write `smoke.spec.ts` (Playwright, 360x740 viewport): a guest opens the home page, opens a product, books a visit and sees the success message; an admin logs in, sees the new booking on the dashboard, creates a customer, adds a stock entry, creates an invoice and downloads the PDF.
- [ ] **Step 2:** Run `docker compose up -d` then `npx playwright test`. Expected: FAIL until the stack is wired.
- [ ] **Step 3:** Implement the compose stack (postgres, backend running `alembic upgrade head`, nginx with the built frontend). The README covers setup, the `seed_admin.py` command, backup of the Postgres volume and the uploads folder, and where to set the shop name, address, hours and phone.
- [ ] **Step 4:** Run the smoke test. Expected: PASS.
- [ ] **Step 5:** Commit `chore: docker deploy and e2e smoke test`.

---

## Self-review notes

- Spec coverage: public catalog and booking (Tasks 4, 5, 7); roles and permission table (2, 3, and each router's guards); employees (3, 9); customers and dues (10); stock entries and reports (11); invoices and PDF (12); dashboard (8, then filled in by 10 to 12); audit log (2, used by mutating routers); PWA, mobile layout (6, 7, 8); deploy (13).
- Types used across tasks (`add_dues`, `require_role`, `normalize_phone`, `log_action`) are defined once in the task that produces them.
- Open values for the owner before launch: shop name, address, hours, phone, GSTIN, logo.
