# Sandip Mobile shop

Mobile-first shop site: public catalog with visit booking, and an admin area (products, bookings,
customers and dues, stock entries, GST invoices with PDF, employees; an audit trail of changes is recorded in the database).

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
   - `SHOP_NAME`, `SHOP_ADDRESS`, `SHOP_PHONE`, `SHOP_GSTIN` (printed on invoices). `SHOP_ADDRESS` and
     `SHOP_PHONE` are required: compose and the backend refuse to start in production with empty or
     example placeholder values. With `SHOP_GSTIN` set the PDF is titled "TAX INVOICE", otherwise "INVOICE".
2. Set the public shop details (see "Shop details" below), then build and start:
   ```bash
   docker compose up -d --build
   ```
   The site listens on `127.0.0.1:WEB_PORT` (default 8080), loopback only, so it is not reachable from
   the network until you put an HTTPS reverse proxy on the host in front of it (see "HTTPS").
3. Create the first admin (use a real email and a strong password):
   ```bash
   docker compose exec backend python -m scripts.seed_admin --email owner@yourshop.in --name "Owner"
   ```
   It prompts for the password (at least 8 characters), so it stays out of shell history. Running it
   again for the same email resets that admin's password. `--password` still works for scripts.
4. Log in at `/admin/login`, then add employees from the Employees screen.

**Never run `seed_demo` in production.** It refuses when `APP_ENV=production`, but if the database
ever received demo data, remove access for the demo users `admin@demo.local` and `staff@demo.local`:
deactivate them in the Employees screen (and set a new random password for any you keep). Deleting
the rows normally fails because `audit_log.user_id` references them, so deactivation is the supported path.
Also delete the demo products from the Products screen.

### Shop details

- Frontend (name, phone, WhatsApp, address, opening hours, map link, About text): edit
  `frontend/src/shopConfig.ts`, and the `<title>` in `frontend/index.html`. These values are compiled
  into the site: **the frontend must be rebuilt after editing them** (`docker compose up -d --build web`).
  The phone in `shopConfig.ts` and `SHOP_PHONE` in `.env` should match.
- Backend (invoice header): `SHOP_NAME`, `SHOP_ADDRESS`, `SHOP_PHONE`, `SHOP_GSTIN` in `.env`
  (GSTIN is optional; printed when set). Restart with `docker compose up -d backend`.
- Icons: replace the placeholder PNGs in `frontend/public/icons/` with the shop logo
  (`icon-192/512.png`, `maskable-192/512.png`).

### HTTPS

The stack serves plain HTTP. Put it behind HTTPS before real use: login tokens and customer data
travel over it, and the PWA install and service worker require HTTPS (except on localhost).
Simplest: run Caddy or an nginx/Traefik reverse proxy on the host with a Let's Encrypt certificate,
forwarding to `localhost:8080` (the stack publishes only on the loopback interface) and passing
`X-Forwarded-Proto`. Add the `Strict-Transport-Security`
header (HSTS) there, not in this stack, which serves plain HTTP; or put the site behind Cloudflare.

### Client IP and rate limits

Login and token refresh are rate limited per client IP. nginx trusts `X-Forwarded-For` only from private
ranges (your host proxy) and overwrites it with the real address before forwarding; the backend trusts
forwarded headers only from the compose network (`172.28.0.0/16`, pinned in `docker-compose.yml`, and
`FORWARDED_ALLOW_IPS` in `backend/Dockerfile`; change both together). A forged header from the internet
therefore cannot dodge the limit. Quick check from outside: send 11 bad logins with a different
`X-Forwarded-For` each time and confirm the 11th still returns 429:

```bash
for i in $(seq 1 11); do curl -s -o /dev/null -w "%{http_code} " -H "X-Forwarded-For: 1.2.3.$i" \
  -H 'Content-Type: application/json' -d '{"email":"a@b.in","password":"x"}' https://YOUR-SITE/api/auth/login; done
```

### Dependency pins

`backend/requirements.lock` pins every runtime dependency and the Dockerfile installs with
`pip install -c requirements.lock .`. To refresh it: create a clean venv, `pip install .`, then
`pip freeze --exclude sandip-mobile-backend > requirements.lock`, run the tests, and commit.

### Offers and shop profile

- **Offers** (Admin > Offers, staff): banner images that scroll at the top of the public Shop page. Each has a title,
  optional link (`/p/slug`, `/c/category` or an `https://` address), optional start/end dates (India time), an on/off
  switch and an order set with the Up/Down buttons. Only admins can delete. Public list: `GET /api/offers`.
- **Shop profile** (Admin > Shop profile, admin only): shop name, phone, WhatsApp, address, hours, map link, about text
  and the owner card (name, role, message, photo). The public site and invoice PDFs use these values and fall back to
  `frontend/src/shopConfig.ts` / the `SHOP_*` environment settings for anything left empty. Public: `GET /api/shop-profile`.
- Banner and owner photos are saved as WebP in the uploads volume, so they are covered by the uploads backup below.

### Backups

Two things hold state: the Postgres volume and the uploads volume. Back up both, regularly,
and test a restore.

```bash
# database (portable SQL dump)
docker compose exec -T db pg_dump -U shop shop | gzip > backup-db-$(date +%F).sql.gz

# uploads (product, offer banner and owner photos)
docker compose cp backend:/data/uploads ./backup-uploads-$(date +%F)
```

Restore the database with `gunzip -c backup-db-DATE.sql.gz | docker compose exec -T db psql -U shop shop`
into an empty database, and copy the uploads folder back with `docker compose cp ./backup-uploads-DATE/. backend:/data/uploads`.
Take the database dump and the uploads copy at the same time so product, offer and owner photos match the records.
Copy backups off the server.

### Updating

```bash
git pull && docker compose up -d --build
```

Migrations run automatically when the backend starts.
