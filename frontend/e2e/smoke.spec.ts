import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Needs data: at least one product and an admin account.
// E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD default to the seed_demo admin (dev only).
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@demo.local";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "admin12345";

test("guest books a visit, admin handles it and invoices a customer", async ({ page }) => {
  const stamp = Date.now().toString();
  const guestName = `Guest ${stamp}`;
  const customerName = `Cust ${stamp}`;
  const phone = () => `9${stamp.slice(-9)}`;

  // Guest: home, product, book a visit.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await page.goto("/shop");
  await page.locator('a[href^="/p/"]').first().click();
  await page.getByRole("button", { name: "Book shop visit" }).click();
  await page.getByLabel("Your name").fill(guestName);
  await page.getByLabel("Mobile number").fill(phone());
  await page.getByRole("button", { name: "Confirm visit" }).click();
  await expect(page.getByText("Thank you! We will call you shortly")).toBeVisible();

  // Admin: login, dashboard shows the booking.
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText(guestName)).toBeVisible();

  // Customer.
  await page.goto("/admin/customers");
  await page.getByRole("button", { name: "Add customer" }).click();
  await page.getByLabel("Name", { exact: true }).fill(customerName);
  await page.getByLabel("Phone").fill(phone());
  await page.getByRole("button", { name: "Create customer" }).click();
  await expect(page.getByText(customerName)).toBeVisible();

  // Stock entry.
  await page.goto("/admin/stock");
  await page.getByRole("button", { name: "Add stock entry" }).click();
  await page.getByLabel("Item name").fill(`Charger ${stamp}`);
  await page.getByLabel("Quantity").fill("5");
  await page.getByLabel("Unit cost (INR)").fill("200");
  await page.getByLabel("Supplier").fill("Smoke Supplier");
  await page.getByRole("button", { name: "Add entry" }).click();
  await expect(page.getByText(`Charger ${stamp}`).first()).toBeVisible();

  // Invoice + PDF.
  await page.goto("/admin/invoices/new");
  await page.getByLabel("Search customers").fill(customerName);
  await page.getByRole("button", { name: new RegExp(customerName) }).click();
  await page.getByLabel("Description 1").fill("Phone cover");
  await page.getByLabel("Quantity 1").fill("2");
  await page.getByLabel("Unit price 1").fill("150");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  const file = await download.path();
  const bytes = readFileSync(file);
  expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
  expect(bytes.length).toBeGreaterThan(1000);
});
