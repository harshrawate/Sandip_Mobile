import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { AuthContext } from "../auth/AuthContext";
import { InvoiceDetail } from "./InvoiceDetail";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn(), getBlob: vi.fn() },
}));

const inv = {
  id: 5, number: "INV-0005", customer_id: 7, customer_name: "Ravi", customer_phone: "9876543210",
  customer_address: "Main Rd", date: "2026-12-19", subtotal: "1000.00", discount: "0.00", tax_total: "180.00",
  total: "1180.00", amount_paid: "1000.00", add_remainder_to_dues: true, dues_added: "180.00", status: "active",
  created_by: 1, created_at: "", cancelled_at: null,
  items: [{ id: 1, description: "Phone", quantity: 2, unit_price: "500.00", tax_rate: "18.00", line_subtotal: "1000.00", line_tax: "180.00", position: 0 }],
};

function mount(role: "admin" | "employee" = "admin") {
  return render(
    <AuthContext.Provider value={{ user: { id: 1, name: "B", email: "b@x.com", role, is_active: true }, loading: false, login: async () => {}, logout: () => {} }}>
      <MemoryRouter initialEntries={["/admin/invoices/5"]}>
        <Routes><Route path="/admin/invoices/:id" element={<InvoiceDetail />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockResolvedValue(inv as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
});

describe("InvoiceDetail", () => {
  it("cancel_hidden_for_employee", async () => {
    mount("employee");
    await screen.findByText("INV-0005");
    expect(screen.queryByRole("button", { name: "Cancel invoice" })).not.toBeInTheDocument();
  });

  it("admin_cancel_needs_confirm_and_mentions_dues", async () => {
    vi.mocked(api.post).mockResolvedValue({ ...inv, status: "cancelled", cancelled_at: "x" } as never);
    mount();
    await screen.findByText("INV-0005");
    fireEvent.click(screen.getByRole("button", { name: "Cancel invoice" }));
    expect(api.post).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toHaveTextContent(/₹180.00/);
    fireEvent.click(screen.getByRole("button", { name: "Yes, cancel invoice" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/admin/invoices/5/cancel"));
    expect(await screen.findByText("CANCELLED")).toBeInTheDocument();
  });

  it("pdf_download_triggers_fetch_and_revokes_url", async () => {
    vi.mocked(api.getBlob).mockResolvedValue(new Blob(["%PDF"]));
    const create = vi.fn(() => "blob:x");
    const revoke = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    mount();
    await screen.findByText("INV-0005");
    fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(api.getBlob).toHaveBeenCalledWith("/api/admin/invoices/5/pdf"));
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:x"));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("share_falls_back_to_whatsapp_link", async () => {
    mount();
    await screen.findByText("INV-0005");
    const a = screen.getByRole("link", { name: "Share" });
    const href = a.getAttribute("href")!;
    expect(href).toContain("https://wa.me/919876543210?text=");
    expect(decodeURIComponent(href)).toContain("INV-0005");
    expect(decodeURIComponent(href)).toContain("1,180.00");
  });
});

describe("InvoiceDetail totals", () => {
  it("shows_gst_before_discount_after_tax", async () => {
    vi.mocked(api.get).mockResolvedValue({ ...inv, discount: "80.00", total: "1100.00" } as never);
    mount();
    await screen.findByText("INV-0005");
    const text = screen.getByText("Subtotal").closest("dl")!.textContent!;
    expect(text.indexOf("GST")).toBeLessThan(text.indexOf("Discount (after tax)"));
    expect(text.indexOf("Discount (after tax)")).toBeLessThan(text.indexOf("Total"));
  });
});

describe("InvoiceDetail share failure", () => {
  it("share_failure_shows_whatsapp_link_without_window_open", async () => {
    vi.mocked(api.getBlob).mockResolvedValue(new Blob(["%PDF"]));
    Object.defineProperty(navigator, "share", { value: vi.fn().mockRejectedValue(new Error("nope")), configurable: true });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mount();
    await screen.findByText("INV-0005");
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    const link = await screen.findByRole("link", { name: "Share on WhatsApp" });
    expect(link.getAttribute("href")).toContain("https://wa.me/919876543210?text=");
    expect(open).not.toHaveBeenCalled();
  });
});
