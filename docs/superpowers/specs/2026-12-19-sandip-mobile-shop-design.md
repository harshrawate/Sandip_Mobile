# Mobile Shop Website and Back Office: Design

Date: 2026-12-19. Status: awaiting owner approval.

## Intent and why

The owner runs a retail shop that sells mobile phones, accessories and home appliances (refrigerators, washing machines and similar). Most of the shop's customers use phones, so the site must work well on a small screen and be easy to use. The owner wants two things:

1. A public catalog that shows everything the shop sells. A customer opens a product, reads the details, and either calls the shop or books a shop visit by leaving a name and mobile number. The shop closes the sale in person. Nothing is paid for on the website.
2. A private admin panel where the owner and employees run the shop's records: products, visit bookings, customer records with money owed, stock received, and invoices.

The visual style follows Cashify: a clean white base, a green accent and rounded cards. It copies the look, not the brand. No Cashify name, logo or copy is used.

## Goals

- Phone-first and simple. Large tap targets, few steps, and fast loading on weak mobile networks.
- A customer can go from landing on the site to submitting a visit booking in three taps or fewer.
- Staff can do daily work from a phone as well as from a desktop.
- Role-based access. Admin and employee roles are active, and the user role is reserved.
- The admin can create, deactivate and manage employee accounts.

## Non-goals

- No online payment, no cart, no checkout, no delivery tracking.
- No customer accounts. Customers browse and book as guests. The `user` role exists in the database but has no screens yet.
- No OTP login. Login is email and password.
- No inventory deduction. Stock entries record what the shop received. Selling or invoicing does not change them.
- No multi-shop, multi-language or accounting features.

## Anti-goals

- A site that looks good on a desktop but is awkward on a phone.
- Screens with many fields or deep menus. If a task needs more than a couple of screens, the design has failed.
- Copying Cashify's name, logo, wording or images.

## Constraints

- Stack required by the owner: React, Python with FastAPI, PostgreSQL.
- Currency is INR. Phone numbers are 10-digit Indian mobile numbers.
- Runs on a single small server. No cloud services are required.

## Approaches considered

- **A. One React app and one FastAPI API (chosen).** A single Vite React app serves the public site and the `/admin` panel. FastAPI serves a JSON API, and PostgreSQL stores the data. It is the simplest to build and run, and it is fast on phones. Public pages are rendered in the browser, so Google ranking is weaker. That is acceptable for a local shop, and search-friendly pages can be added later.
- **B. Next.js public site and a separate React admin.** It gives better Google visibility but needs two front-end apps and a Node server. It is heavier than the "simple" goal and was rejected for that reason.
- **C. FastAPI renders public pages with Jinja templates, with React only for the admin.** It is the lightest option, but the public site would not be React, and the project would mix two front-end styles. It was rejected for that reason.

The owner chose A.

## Decisions made with the owner

- Approach A.
- Login by email and password only.
- No payment gateway. "Buy online" is replaced by "Book shop visit" and a "Call / WhatsApp" button.
- Stock is a log of items received, not a running quantity.
- Dues is one editable amount on each customer record for now. A payment history can come later.
- Customers are guests. The user role is reserved for later.
- Delivery in phases. Phase 1: public site, auth, roles, employee management, products, visit bookings. Phase 2: customers and dues, stock entries, invoices.

## Design

### Architecture

- `frontend/`: React with Vite, React Router and Tailwind CSS. It is a PWA, so it can be installed on a phone's home screen. The admin routes are lazy-loaded so the public site stays small.
- `backend/`: FastAPI, SQLAlchemy 2 and Alembic for migrations, and Pydantic for validation. Passwords are hashed with Argon2 (or bcrypt). Auth uses a short-lived JWT access token and a refresh token.
- PostgreSQL stores all data.
- Product photos are saved on the server's disk and served as static files. They are resized on upload to keep pages light.
- Invoice PDFs are generated on the server with ReportLab.

### Roles

| Capability | Admin | Employee | User (reserved) |
|---|---|---|---|
| Dashboard | yes | yes | no |
| Products: create and edit | yes | yes | no |
| Products: delete | yes | no | no |
| Visit bookings: view and update status | yes | yes | no |
| Customers and dues: view, create, edit dues | yes | yes | no |
| Customers: delete | yes | no | no |
| Stock entries: create | yes | yes | no |
| Stock entries: edit and delete | yes | no | no |
| Invoices: create and view | yes | yes | no |
| Invoices: cancel | yes | no | no |
| Employees: create, edit, deactivate | yes | no | no |

Employees are deactivated, not deleted, so records they created keep their author. The first admin is created by a command-line seed script, not through the website.

### Public site

- Navigation: one navbar on every public page with four links: Home, Shop, About Us and Contact Us. On phones it collapses to a menu button. Shop lists all products with the category filters. About Us and Contact Us are simple pages with the shop story, address, hours, phone, WhatsApp and map, all read from the shop config.
- Home: search box, category tiles (Mobiles, Accessories, Home Appliances), featured products and a shop info strip with address, hours and map link.
- Category and search results: a two-column card grid on phones, with filter and sort in a bottom sheet. Filters are brand and price range.
- Product page: photo gallery, name, price (and MRP with the discount, if set), a specifications list and a description. A sticky bottom bar holds two buttons, "Book shop visit" and "Call / WhatsApp".
- Book shop visit: a small sheet asking for name and mobile number, and nothing else. The product is attached automatically. The success message shows the shop address and hours.
- Anti-spam on bookings: phone number validation, rate limiting per IP, and a hidden honeypot field.

### Admin panel

The admin panel uses a bottom tab bar on phones and a side menu on desktop.

- Dashboard: new bookings today, bookings waiting to be contacted, total dues owed to the shop, this month's stock-in value, and this month's invoice total. Below that is a short list of the newest bookings.
- Products: list, add, edit and hide. Fields are name, category, brand, price, MRP, description, specifications (key-value rows), photos, "available" toggle and "featured" toggle. Available is a simple yes/no switch, not a quantity.
- Visit bookings: list with status New, Contacted, Visited or Closed. A tap-to-call link and an optional note sit on each booking.
- Customers: add and edit customer records with name, mobile, address, dues amount and a note. The list shows each customer's dues and can be sorted by highest dues. Staff can add as many customers as needed. A "Received payment" button subtracts an amount from the dues in one step.
- Stock entries: add an entry (date, item name, optional link to a product, quantity, unit cost, supplier, note). Reports show totals for day, week and month, with a list per period.
- Invoices: choose or create a customer, add line items (from products or free text, with quantity and price), set a discount and a GST toggle with a rate per line, record the amount paid now, and generate the PDF. The unpaid remainder can be added to the customer's dues amount. The PDF can be downloaded and shared (for example through WhatsApp).
- Employees (admin only): list, add, edit, reset password, activate and deactivate.

### Data model (main tables)

- `users`: id, name, email (unique), password_hash, role (`admin`, `employee`, `user`), is_active, created_at.
- `categories`: id, name, slug, sort_order.
- `products`: id, category_id, name, slug, brand, price, mrp, description, specs (JSON), is_available, is_featured, is_hidden, created_at.
- `product_images`: id, product_id, file_path, sort_order.
- `visit_bookings`: id, product_id (nullable), name, phone, status, note, created_at, handled_by.
- `customers`: id, name, phone, address, dues (`NUMERIC(12,2)`, default 0, the money the customer owes the shop), note, created_at. Dues is a plain amount that staff type in and edit. A payment history is left for a later phase, and more customer fields can be added then too.
- `stock_entries`: id, entry_date, item_name, product_id (nullable), quantity, unit_cost, supplier, note, created_by.
- `invoices`: id, number (sequential, unique), customer_id, date, subtotal, discount, tax_total, total, amount_paid, status (`active` or `cancelled`), created_by.
- `invoice_items`: id, invoice_id, description, quantity, unit_price, tax_rate.
- `audit_log`: id, user_id, action, entity, entity_id, created_at.

Money is stored in a `NUMERIC(12,2)` column. It is never stored as a float.

### Security

- All admin API routes require a valid token and a role check on the server. The front end hiding a button is never the only guard.
- Login is rate-limited. Passwords have a minimum length of 8.
- Uploaded files are checked for type and size.
- CORS is limited to the site's own origin.

### Testing

- Backend: pytest for auth and role rules, the dues amount (including "Received payment" and invoice remainders), invoice totals and numbering, and the stock period totals.
- Frontend: component tests for the booking form and the invoice form, plus a smoke test of the main flows at a phone-sized viewport.

## Left to the builder

These are my own calls, so the owner can change them. Everything else above was decided with the owner.

- The shop name is shown as "Sandip Mobile" (taken from the project folder) until the owner gives the real name, logo, address, hours and phone number.
- The exact green and font. Pick a close match for the Cashify style that has good contrast.
- Hosting and deployment. The default is a single VPS using Docker Compose and Nginx.
- The invoice number format (default: `INV-0001`), and whether the layout needs the shop's GSTIN (a field in the shop settings).
- Seed categories: Mobiles, Accessories, Home Appliances.
- Image size limits and the resize dimensions.
