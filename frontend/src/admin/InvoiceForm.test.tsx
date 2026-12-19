import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { InvoiceForm } from "./InvoiceForm";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn(), getBlob: vi.fn() },
}));

const ravi = { id: 7, name: "Ravi", phone: "9876543210", address: "", dues: "0.00", note: "", created_at: "" };

function mount() {
  return render(
    <MemoryRouter initialEntries={["/admin/invoices/new"]}>
      <Routes>
        <Route path="/admin/invoices/new" element={<InvoiceForm />} />
        <Route path="/admin/invoices/:id" element={<div>DETAIL PAGE</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function pickCustomer() {
  fireEvent.change(screen.getByLabelText("Search customers"), { target: { value: "rav" } });
  fireEvent.click(await screen.findByRole("button", { name: /Ravi/ }));
}

function fillItem(qty: string, price: string, gst = "0", desc = "Phone") {
  fireEvent.change(screen.getByLabelText("Description 1"), { target: { value: desc } });
  fireEvent.change(screen.getByLabelText("Quantity 1"), { target: { value: qty } });
  fireEvent.change(screen.getByLabelText("Price (excl. GST) 1"), { target: { value: price } });
  fireEvent.change(screen.getByLabelText("GST % 1"), { target: { value: gst } });
}

const total = () => screen.getByTestId("t-total");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockImplementation(((url: string) =>
    Promise.resolve(url.startsWith("/api/admin/customers") ? [ravi] : [])) as never);
});

describe("InvoiceForm", () => {
  it("shows_live_total_and_remainder", async () => {
    mount();
    fillItem("2", "500.00", "18");
    expect(total()).toHaveTextContent("₹1,180.00");
    fireEvent.change(screen.getByLabelText("Amount paid"), { target: { value: "1000" } });
    expect(screen.getByTestId("t-balance")).toHaveTextContent("₹180.00");
    expect(screen.getByText(/₹180.00 will be added/)).toBeInTheDocument();
  });

  it("client_totals_match_backend_examples", () => {
    mount();
    fillItem("2", "500.00", "18");
    expect(screen.getByTestId("t-subtotal")).toHaveTextContent("₹1,000.00");
    expect(screen.getByTestId("t-gst")).toHaveTextContent("₹180.00");
    expect(total()).toHaveTextContent("₹1,180.00");
    fillItem("1", "0.05", "custom");
    fireEvent.change(screen.getByLabelText("Custom GST % 1"), { target: { value: "50" } });
    expect(screen.getByTestId("t-gst")).toHaveTextContent("₹0.03");
    expect(total()).toHaveTextContent("₹0.08");
  });

  it("blocks_paid_above_total", async () => {
    mount();
    await pickCustomer();
    fillItem("1", "100");
    fireEvent.change(screen.getByLabelText("Amount paid"), { target: { value: "100.01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/paid/i);
    expect(api.post).not.toHaveBeenCalled();
  });

  it("blocks_zero_items", async () => {
    mount();
    await pickCustomer();
    fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/at least one item/i);
    expect(api.post).not.toHaveBeenCalled();
  });

  it("submit_posts_expected_body_and_navigates", async () => {
    vi.mocked(api.post).mockResolvedValue({ id: 42 } as never);
    mount();
    await pickCustomer();
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-19" } });
    fillItem("2", "500.00", "18");
    fireEvent.change(screen.getByLabelText("Discount"), { target: { value: "80" } });
    fireEvent.change(screen.getByLabelText("Amount paid"), { target: { value: "1000" } });
    fireEvent.click(screen.getByLabelText(/Add unpaid balance/));
    fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));
    expect(await screen.findByText("DETAIL PAGE")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/api/admin/invoices", {
      customer_id: 7,
      date: "2026-12-19",
      items: [{ description: "Phone", quantity: 2, unit_price: "500.00", tax_rate: "18" }],
      discount: "80",
      amount_paid: "1000",
      add_remainder_to_dues: true,
    });
  });

  it("submit_button_busy_prevents_double_submit", async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(api.post).mockReturnValue(new Promise((r) => (resolve = r)) as never);
    mount();
    await pickCustomer();
    fillItem("1", "100");
    const btn = screen.getByRole("button", { name: "Create invoice" });
    fireEvent.click(btn);
    await waitFor(() => expect(btn).toHaveAttribute("aria-busy", "true"));
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    fireEvent.submit(btn.closest("form")!);
    expect(api.post).toHaveBeenCalledTimes(1);
    resolve({ id: 1 });
    expect(await screen.findByText("DETAIL PAGE")).toBeInTheDocument();
  });

  it("shows_readable_server_error", async () => {
    const { ApiError } = await import("../api/client");
    vi.mocked(api.post).mockRejectedValue(new ApiError(422, "items > 0 > quantity: bad"));
    mount();
    await pickCustomer();
    fillItem("1", "100");
    fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("items > 0 > quantity: bad");
    expect(screen.getByRole("button", { name: "Create invoice" })).not.toBeDisabled();
  });
});

describe("InvoiceForm price and totals wording", () => {
  it("catalog_price_hint_shows_for_picked_product_with_gst", async () => {
    vi.mocked(api.get).mockImplementation(((url: string) =>
      Promise.resolve(url.startsWith("/api/admin/products") ? [{ id: 3, name: "Cover", price: "299.00" }] : [])) as never);
    mount();
    const pick = await screen.findByLabelText("Pick product 1");
    fireEvent.change(pick, { target: { value: "cov" } });
    fireEvent.click(await screen.findByRole("button", { name: "Cover" }));
    expect(screen.getByLabelText("Price (excl. GST) 1")).toHaveValue("299");
    expect(screen.queryByText(/may already include GST/)).not.toBeInTheDocument(); // GST 0
    fireEvent.change(screen.getByLabelText("GST % 1"), { target: { value: "18" } });
    expect(screen.getByText(/Catalog price may already include GST/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Price (excl. GST) 1"), { target: { value: "250" } });
    expect(screen.queryByText(/may already include GST/)).not.toBeInTheDocument();
  });

  it("totals_panel_order_and_discount_label", () => {
    mount();
    const panel = screen.getByRole("region", { name: "Totals" });
    const text = panel.textContent!;
    expect(text.indexOf("Subtotal")).toBeLessThan(text.indexOf("GST"));
    expect(text.indexOf("GST")).toBeLessThan(text.indexOf("Discount (after tax)"));
    expect(text.indexOf("Discount (after tax)")).toBeLessThan(text.indexOf("Total"));
  });
});

describe("InvoiceForm edge cases", () => {
  it("huge_quantity_does_not_crash_and_is_blocked", async () => {
    mount();
    await pickCustomer();
    fillItem("9".repeat(400), "10");
    expect(total()).toHaveTextContent("₹0.00");
    fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/quantity/i);
    expect(api.post).not.toHaveBeenCalled();
  });

  it("blocks_amount_over_cap", async () => {
    mount();
    await pickCustomer();
    fillItem("100000", "99999999");
    fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/too large/i);
    expect(api.post).not.toHaveBeenCalled();
  });

  it("over_discount_shows_warning_and_no_negative_total", () => {
    mount();
    fillItem("1", "100");
    fireEvent.change(screen.getByLabelText("Discount"), { target: { value: "150" } });
    expect(screen.getByText(/Discount is more than/)).toBeInTheDocument();
    expect(total()).toHaveTextContent("₹0.00");
  });

  it("customer_search_spinner_clears_when_query_cleared", async () => {
    vi.mocked(api.get).mockImplementation(((url: string) =>
      url.startsWith("/api/admin/customers") ? new Promise(() => {}) : Promise.resolve([])) as never);
    mount();
    const box = screen.getByLabelText("Search customers");
    fireEvent.change(box, { target: { value: "rav" } });
    expect(await screen.findByText("Searching", {}, { timeout: 2000 })).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "" } });
    await waitFor(() => expect(screen.queryByText("Searching")).not.toBeInTheDocument());
  });
});
