# Sandip Mobile — project.md (web + backend)

This file is the living overview of the project. Keep it updated whenever features, structure, commands or
decisions change. A matching file exists in the app repo (`D:/webdev/SandipMobileApp/project.md`); update both
when something affects both (for example an API change).

## What this is

A website and admin panel for a mobile / accessories / home-appliance shop ("Sandip Mobile"). Customers browse
products and book a shop visit (name + mobile, no online payment). Staff run the shop from an admin panel.
Most users are on phones, so mobile-first and simple is the top priority.

Repos:
- This repo (`SandipMobile`): FastAPI backend + React website/admin. GitHub: harshrawate/Sandip_Mobile (branches `main`, `build`).
- App repo (`SandipMobileApp`): React Native (Expo) app using the same backend. GitHub: harshrawate/Sandip_Mobile_App.

## Features (done)

- Public: Home, Shop (offers carousel, search, filters, sort, paged), Category, Product + "Book shop visit", About (owner card), Contact.
- Admin (role based: admin, employee; `user` reserved): dashboard, products (+photos), offers, bookings, customers + dues,
  stock-in log with day/week/month report, invoices (GST, PDF, WhatsApp share, cancel), employees (admin), shop profile (admin).
- Pagination on all growing lists (`limit` default 20, max 100, `X-Total-Count` header).
- PWA, loaders everywhere, mobile responsiveness audited at 320–1280 px.

## Stack

React 19 + Vite + TypeScript + Tailwind (frontend/); FastAPI + SQLAlchemy 2 + Alembic + Pydantic v2 + PostgreSQL 16 (backend/);
JWT access (30 min) + refresh (7 days) tokens with `token_version`; argon2 passwords; Pillow (WebP photos); ReportLab (PDF).

## Layout

- `backend/app` routers, models, schemas helpers; `backend/alembic` migrations (0001–0009); `backend/scripts` seed_admin, seed_demo (dev only); `backend/tests`.
- `frontend/src` pages, admin, components, lib, api; `frontend/e2e` Playwright smoke test.
- `deploy/` nginx config; `docker-compose.yml`; `docs/superpowers/` specs and plans; `README.md` has full run/deploy steps.

## Run locally (Windows)

- Database: Docker container `shop-pg` on localhost:5433 (postgres/postgres, db `shop`; tests use `shop_test`).
- Backend: `cd backend; .venv/Scripts/python -m uvicorn app.main:app --port 8000` (no auto-reload; restart after code changes).
- Frontend: `cd frontend; npm run dev -- --host --force` → http://localhost:5173 (admin at /admin/login).
- Demo logins (dev only): admin@demo.local / admin12345, staff@demo.local / staff12345.
- Tests: `cd backend; .venv/Scripts/python -m pytest -q` (331 at last run); `cd frontend; npm test` (184); `npm run build`.

## Key decisions

- Money is NUMERIC(12,2) / Decimal, strings in the API, BigInt paise on the client; GST is calculated on the pre-discount subtotal and the
  invoice shows the discount after tax (owner/accountant may change this later).
- Customers are guests; dues are one editable amount on the customer record.
- Phone numbers normalised to 10-digit Indian mobiles. "Today"/"this month" use IST.
- Uploads are re-encoded to WebP (5 MB cap) and stored on disk (Docker volume in production).
- Production refuses to start with a weak JWT secret or placeholder shop phone/address.

## Current status

- Website + backend: complete and merged to `main`. Home uses the original green-hero design (lighter/category-first variants were tried and reverted).
- Open owner items: real shop details (name, address, hours, phone, WhatsApp, GSTIN, logo, About text), real product photos, deployment with HTTPS,
  decision on GST-vs-discount order. Phone testing was blocked by the hotspot network.
- React Native app: all 17 tasks built and reviewed on mock data in the app repo (see its project.md); not pushed yet; push notifications out of scope. Backend changes for the app: none.

## Known gaps / ideas

No audit-log screen; no frontend lint config; some backend lines exceed 100 chars; "Best deals" ranks client-side.
