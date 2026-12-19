# Sandip Mobile shop

Mobile-first shop site: public catalog with visit booking, and an admin area (products, bookings,
customers and dues, stock entries, GST invoices with PDF, employees, audit log).

- `backend/` FastAPI + SQLAlchemy + Alembic, PostgreSQL
- `frontend/` React + Vite + Tailwind, installable PWA
- `deploy/nginx.conf` nginx config used by the production `web` container

## Local development

Needs Python 3.11+, Node 20+, Docker (for Postgres).

```bash
# 1. Postgres on localhost:5433
docker run -d --name shop-pg -p 5433:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=shop postgres:16-alpine

# 2. Backend
cd backend
python -m venv .venv && .venv/Scripts/activate      # Linux/macOS: source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
python -m scripts.seed_demo                          # DEV ONLY: demo users + products
uvicorn app.main:app --reload --port 8000

# 3. Frontend (proxies /api and /uploads to :8000)
cd frontend
npm install
npm run dev                                          # http://localhost:5173
```

Demo logins (dev only): `admin@demo.local` / `admin12345`, `staff@demo.local` / `staff12345`.

### Tests

```bash
cd backend && pytest            # uses the shop_test database on the same Postgres, created automatically
cd frontend && npm test         # vitest
cd frontend && npm run build    # type-check + production build
```

Phone-size end-to-end smoke test (Playwright, 360x740). It needs a running stack with demo data:

```bash
cd frontend
npx playwright install chromium
E2E_BASE_URL=http://localhost:5173 npx playwright test      # dev servers
```

Against the docker stack, seed demo data into a throwaway stack only (never production):

```bash
docker compose exec -e APP_ENV=development backend python -m scripts.seed_demo
E2E_BASE_URL=http://localhost:8080 npx playwright test
```

Override the login with `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` if needed.

## Production deploy (docker compose)

Services: `db` (Postgres 16), `backend` (runs `alembic upgrade head`, then uvicorn), `web`
(nginx serving the built frontend, proxying `/api`, serving `/uploads` from a shared volume).

1. Copy `.env.example` to `.env` and set:
   - `APP_ENV=production`
   - `JWT_SECRET`: at least 32 bytes of randomness, e.g.
     `python -c "import secrets; print(secrets.token_urlsafe(48))"`.
     The backend refuses to start in production with a short or placeholder secret.
   - `POSTGRES_PASSWORD`: a strong password using letters and digits only. It is embedded in the
     database URL, so symbols such as `@ : / #` break it. Compose refuses to start while it is empty.
   - `SHOP_NAME`, `SHOP_ADDRESS`, `SHOP_PHONE`, `SHOP_GSTIN` (printed on invoices).
2. Set the public shop details (see "Shop details" below), then build and start:
   ```bash
   docker compose up -d --build
   ```
   The site listens on `WEB_PORT` (default 8080).
3. Create the first admin (use a real email and a strong password):
   ```bash
   docker compose exec backend python -m scripts.seed_admin --email owner@yourshop.in --name "Owner" --password '<strong password>'
   ```
   Running it again for the same email resets that admin's password. The password lands in your shell
   history; clear that entry afterwards (or change the password from the app).
4. Log in at `/admin/login`, then add employees from the Employees screen.

**Never run `seed_demo` in production.** It refuses when `APP_ENV=production`, but if the database
ever received demo data, remove access for the demo users `admin@demo.local` and `staff@demo.local`:
deactivate them in the Employees screen (and set a new random password for any you keep). Deleting
the rows normally fails because `audit_log.user_id` references them, so deactivation is the supported path.
Also delete the demo products from the Products screen.

### Shop details

- Frontend (name, phone, WhatsApp, address, opening hours, map link, About text): edit
  `frontend/src/shopConfig.ts`, and the `<title>` in `frontend/index.html`. Rebuild with
  `docker compose up -d --build web`.
- Backend (invoice header): `SHOP_NAME`, `SHOP_ADDRESS`, `SHOP_PHONE`, `SHOP_GSTIN` in `.env`
  (GSTIN is optional; printed when set). Restart with `docker compose up -d backend`.
- Icons: replace the placeholder PNGs in `frontend/public/icons/` with the shop logo
  (`icon-192/512.png`, `maskable-192/512.png`).

### HTTPS

The stack serves plain HTTP. Put it behind HTTPS before real use: login tokens and customer data
travel over it, and the PWA install and service worker require HTTPS (except on localhost).
Simplest: run Caddy or an nginx/Traefik reverse proxy on the host with a Let's Encrypt certificate,
forwarding to `localhost:8080` and passing `X-Forwarded-Proto`. Add the `Strict-Transport-Security`
header (HSTS) there, not in this stack, which serves plain HTTP; or put the site behind Cloudflare.

### Backups

Two things hold state: the Postgres volume and the uploads volume. Back up both, regularly,
and test a restore.

```bash
# database (portable SQL dump)
docker compose exec -T db pg_dump -U shop shop | gzip > backup-db-$(date +%F).sql.gz

# uploads (product photos)
docker compose cp backend:/data/uploads ./backup-uploads-$(date +%F)
```

Restore the database with `gunzip -c backup-db-DATE.sql.gz | docker compose exec -T db psql -U shop shop`
into an empty database, and copy the uploads folder back with `docker compose cp ./backup-uploads-DATE/. backend:/data/uploads`.
Take the database dump and the uploads copy at the same time so product photos match the records.
Copy backups off the server.

### Updating

```bash
git pull && docker compose up -d --build
```

Migrations run automatically when the backend starts.
