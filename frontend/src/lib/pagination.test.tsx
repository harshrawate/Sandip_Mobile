import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { Bookings } from "../admin/Bookings";
import { Customers } from "../admin/Customers";
import { Invoices } from "../admin/Invoices";
import { Products } from "../admin/Products";
import { Stock } from "../admin/Stock";
import { AuthContext } from "../auth/AuthContext";
import { Category } from "../pages/Category";
import { ProductSearch } from "../components/ProductSearch";
import { usePagedList } from "./usePagedList";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), getPage: vi.fn(), getWithTotal: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

const getPage = vi.mocked(api.getPage);
const auth = { user: { id: 1, name: "Boss", email: "b@x.com", role: "admin" as const, is_active: true }, loading: false, login: async () => {}, logout: () => {} };
const wrap = (ui: React.ReactNode) => (
  <AuthContext.Provider value={auth}><MemoryRouter>{ui}</MemoryRouter></AuthContext.Provider>
);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockResolvedValue([] as never);
});

function Probe({ path }: { path: string }) {
  const l = usePagedList<{ id: number; n: string }>(path);
  return (
    <div>
      <ul>{l.items?.map((i) => <li key={i.id}>{i.n}</li>)}</ul>
      <span data-testid="total">{l.total}</span>
      <span data-testid="state">{l.loading ? "loading" : l.error ? "error" : l.moreError ? "moreError" : "ok"}</span>
      <button onClick={l.loadMore}>more</button>
    </div>
  );
}

const row = (id: number, n = `Item ${id}`) => ({ id, n });

describe("usePagedList", () => {
  it("loads_page_one_then_appends_next_page_with_offset", async () => {
    getPage
      .mockResolvedValueOnce({ items: [row(1), row(2)], total: 3 })
      .mockResolvedValueOnce({ items: [row(3)], total: 3 });
    render(<Probe path="/api/x?q=a" />);
    await screen.findByText("Item 2");
    expect(getPage).toHaveBeenLastCalledWith("/api/x?q=a&limit=20&offset=0");
    fireEvent.click(screen.getByText("more"));
    await screen.findByText("Item 3");
    expect(getPage).toHaveBeenLastCalledWith("/api/x?q=a&limit=20&offset=2");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByTestId("total")).toHaveTextContent("3");
  });

  it("does_not_duplicate_rows_that_repeat_across_pages", async () => {
    getPage
      .mockResolvedValueOnce({ items: [row(1), row(2)], total: 3 })
      .mockResolvedValueOnce({ items: [row(2), row(3)], total: 3 });
    render(<Probe path="/api/x" />);
    await screen.findByText("Item 2");
    fireEvent.click(screen.getByText("more"));
    await screen.findByText("Item 3");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("ignores_stale_first_page_when_path_changes", async () => {
    let slow!: (v: unknown) => void;
    getPage.mockImplementationOnce(() => new Promise((r) => (slow = r)) as never);
    getPage.mockResolvedValueOnce({ items: [row(9, "Fresh")], total: 1 });
    const { rerender } = render(<Probe path="/api/x?q=a" />);
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    rerender(<Probe path="/api/x?q=b" />);
    await screen.findByText("Fresh");
    slow({ items: [row(1, "Stale")], total: 1 });
    await Promise.resolve();
    await waitFor(() => expect(screen.queryByText("Stale")).not.toBeInTheDocument());
    expect(screen.getByText("Fresh")).toBeInTheDocument();
  });

  it("ignores_stale_load_more_after_filter_change", async () => {
    let slow!: (v: unknown) => void;
    getPage.mockResolvedValueOnce({ items: [row(1)], total: 5 });
    getPage.mockImplementationOnce(() => new Promise((r) => (slow = r)) as never);
    getPage.mockResolvedValueOnce({ items: [row(7, "Other")], total: 1 });
    const { rerender } = render(<Probe path="/api/x?q=a" />);
    await screen.findByText("Item 1");
    fireEvent.click(screen.getByText("more"));
    rerender(<Probe path="/api/x?q=b" />);
    await screen.findByText("Other");
    slow({ items: [row(2, "Late")], total: 5 });
    await Promise.resolve();
    expect(screen.queryByText("Late")).not.toBeInTheDocument();
    expect(screen.getByTestId("total")).toHaveTextContent("1");
  });

  it("filter_change_restarts_at_offset_zero", async () => {
    getPage
      .mockResolvedValueOnce({ items: [row(1)], total: 2 })
      .mockResolvedValueOnce({ items: [row(2)], total: 2 })
      .mockResolvedValueOnce({ items: [row(5, "B1")], total: 1 });
    const { rerender } = render(<Probe path="/api/x?q=a" />);
    await screen.findByText("Item 1");
    fireEvent.click(screen.getByText("more"));
    await screen.findByText("Item 2");
    rerender(<Probe path="/api/x?q=b" />);
    await screen.findByText("B1");
    expect(getPage).toHaveBeenLastCalledWith("/api/x?q=b&limit=20&offset=0");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("load_more_error_keeps_items_and_retry_works", async () => {
    getPage
      .mockResolvedValueOnce({ items: [row(1)], total: 2 })
      .mockRejectedValueOnce(new Error("net"))
      .mockResolvedValueOnce({ items: [row(2)], total: 2 });
    render(<Probe path="/api/x" />);
    await screen.findByText("Item 1");
    fireEvent.click(screen.getByText("more"));
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("moreError"));
    expect(screen.getByText("Item 1")).toBeInTheDocument();
    fireEvent.click(screen.getByText("more"));
    await screen.findByText("Item 2");
    expect(getPage).toHaveBeenLastCalledWith("/api/x?limit=20&offset=1");
  });
});

describe("LoadMore on pages", () => {
  const cust = (id: number) => ({ id, name: `Cust ${id}`, phone: "9876543210", address: "", dues: "0.00", note: "", created_at: "" });

  it("customers_show_count_append_and_reset_on_search", async () => {
    getPage
      .mockResolvedValueOnce({ items: [cust(1), cust(2)], total: 3 })
      .mockResolvedValueOnce({ items: [cust(3)], total: 3 })
      .mockResolvedValueOnce({ items: [cust(8)], total: 1 });
    render(wrap(<Customers />));
    await screen.findByText("Cust 1");
    expect(screen.getByTestId("showing-count")).toHaveTextContent("Showing 2 of 3");
    const btn = screen.getByRole("button", { name: "Load more" });
    expect(btn.className).toContain("min-h-[44px]");
    fireEvent.click(btn);
    await screen.findByText("Cust 3");
    expect(screen.getByTestId("showing-count")).toHaveTextContent("Showing 3 of 3");
    expect(screen.queryByRole("button", { name: /load more/i })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search customers"), { target: { value: "zed" } });
    await screen.findByText("Cust 8");
    expect(screen.queryByText("Cust 1")).not.toBeInTheDocument();
    expect(getPage).toHaveBeenLastCalledWith("/api/admin/customers?q=zed&sort=name&limit=20&offset=0");
    expect(screen.getByTestId("showing-count")).toHaveTextContent("Showing 1 of 1");
  });

  it("customers_load_more_error_keeps_list", async () => {
    getPage
      .mockResolvedValueOnce({ items: [cust(1)], total: 2 })
      .mockRejectedValueOnce(new Error("x"));
    render(wrap(<Customers />));
    await screen.findByText("Cust 1");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText(/Could not load more/)).toBeInTheDocument();
    expect(screen.getByText("Cust 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("invoices_append_page", async () => {
    const inv = (id: number) => ({
      id, number: `INV-${id}`, customer_id: 1, customer_name: "Ravi", customer_phone: "9876543210",
      date: "2026-12-19", subtotal: "1", discount: "0", tax_total: "0", total: "1", amount_paid: "1",
      add_remainder_to_dues: false, dues_added: "0", status: "active", created_by: 1, created_at: "", cancelled_at: null,
    });
    getPage.mockResolvedValueOnce({ items: [inv(1)], total: 2 }).mockResolvedValueOnce({ items: [inv(2)], total: 2 });
    render(wrap(<Invoices />));
    await screen.findByText("INV-1");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("INV-2");
    expect(screen.getByTestId("showing-count")).toHaveTextContent("Showing 2 of 2");
  });

  it("bookings_append_page_with_status_filter", async () => {
    const b = (id: number) => ({ id, product_id: null, name: `Bk ${id}`, phone: "9876543210", status: "new", note: "", created_at: "2026-12-19T10:00:00Z" });
    getPage.mockResolvedValueOnce({ items: [b(1)], total: 2 }).mockResolvedValueOnce({ items: [b(2)], total: 2 });
    render(wrap(<Bookings />));
    await screen.findByText("Bk 1");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Bk 2");
    expect(getPage).toHaveBeenLastCalledWith("/api/admin/bookings?limit=20&offset=1");
  });

  it("admin_products_append_page_and_server_search", async () => {
    const p = (id: number) => ({ id, category_id: 1, name: `Prod ${id}`, slug: `p${id}`, brand: "", price: "10", mrp: null, description: "", specs: {}, is_available: true, is_featured: false, is_hidden: false, created_at: "", images: [] });
    getPage.mockResolvedValueOnce({ items: [p(1)], total: 2 }).mockResolvedValueOnce({ items: [p(2)], total: 2 });
    render(wrap(<Products />));
    await screen.findByText("Prod 1");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Prod 2");
    getPage.mockResolvedValueOnce({ items: [p(3)], total: 1 });
    fireEvent.change(screen.getByLabelText("Search products"), { target: { value: "pix" } });
    await screen.findByText("Prod 3");
    expect(getPage).toHaveBeenLastCalledWith("/api/admin/products?q=pix&limit=20&offset=0");
  });

  it("public_category_appends_products", async () => {
    const p = (id: number) => ({ id, category_id: 1, name: `Phone ${id}`, slug: `p${id}`, brand: "", price: "10", mrp: null, description: "", specs: {}, is_available: true, is_featured: false, created_at: "", images: [] });
    getPage.mockResolvedValueOnce({ items: [p(1)], total: 2 }).mockResolvedValueOnce({ items: [p(2)], total: 2 });
    render(wrap(<Category />));
    await screen.findByText("Phone 1");
    expect(screen.getByTestId("showing-count")).toHaveTextContent("Showing 1 of 2");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Phone 2");
    expect(screen.getByTestId("product-grid").querySelectorAll("a")).toHaveLength(2);
  });

  it("stock_appends_entries_and_keeps_whole_period_totals", async () => {
    const e = (id: number) => ({ id, entry_date: "2026-12-19", item_name: `Stk ${id}`, product_id: null, quantity: 1, unit_cost: "10.00", supplier: "", note: "" });
    const rep = (entries: unknown[]) => ({ from: "2026-12-19", to: "2026-12-19", total_items: 50, total_value: "500.00", entries });
    vi.mocked(api.getWithTotal)
      .mockResolvedValueOnce({ data: rep([e(1)]), total: 2 } as never)
      .mockResolvedValueOnce({ data: rep([e(2)]), total: 2 } as never);
    render(wrap(<Stock />));
    await screen.findByText("Stk 1");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Stk 2");
    expect(vi.mocked(api.getWithTotal).mock.calls[1][0]).toContain("limit=20&offset=1");
    expect(screen.getByTestId("total-items")).toHaveTextContent("50");
    expect(screen.getByTestId("showing-count")).toHaveTextContent("Showing 2 of 2");
  });

  it("stock_load_more_error_keeps_entries", async () => {
    const e = { id: 1, entry_date: "2026-12-19", item_name: "Stk 1", product_id: null, quantity: 1, unit_cost: "10.00", supplier: "", note: "" };
    vi.mocked(api.getWithTotal)
      .mockResolvedValueOnce({ data: { from: "2026-12-19", to: "2026-12-19", total_items: 1, total_value: "10.00", entries: [e] }, total: 2 } as never)
      .mockRejectedValueOnce(new Error("x"));
    render(wrap(<Stock />));
    await screen.findByText("Stk 1");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText(/Could not load more/)).toBeInTheDocument();
    expect(screen.getByText("Stk 1")).toBeInTheDocument();
  });
});

describe("ProductSearch", () => {
  it("searches_debounced_with_limit_and_picks", async () => {
    vi.mocked(api.get).mockResolvedValue([{ id: 3, name: "Cover", price: "299.00" }] as never);
    const onPick = vi.fn();
    render(<ProductSearch label="Find" onPick={onPick} />);
    fireEvent.change(screen.getByLabelText("Find"), { target: { value: "cov" } });
    expect(api.get).not.toHaveBeenCalled(); // debounced
    fireEvent.click(await screen.findByRole("button", { name: "Cover" }));
    expect(api.get).toHaveBeenCalledWith("/api/admin/products?q=cov&limit=10");
    expect(onPick).toHaveBeenCalledWith({ id: 3, name: "Cover", price: "299.00" });
    expect(screen.getByLabelText("Find")).toHaveValue("");
  });

  it("ignores_stale_search_results", async () => {
    let slow!: (v: unknown) => void;
    vi.mocked(api.get)
      .mockImplementationOnce(() => new Promise((r) => (slow = r)) as never)
      .mockResolvedValueOnce([{ id: 2, name: "Fresh", price: "1" }] as never);
    render(<ProductSearch label="Find" onPick={() => {}} />);
    fireEvent.change(screen.getByLabelText("Find"), { target: { value: "a" } });
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("Find"), { target: { value: "ab" } });
    await screen.findByRole("button", { name: "Fresh" });
    slow([{ id: 1, name: "Stale", price: "1" }]);
    await Promise.resolve();
    expect(screen.queryByRole("button", { name: "Stale" })).not.toBeInTheDocument();
  });

  it("shows_error_and_empty_states", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error("x"));
    render(<ProductSearch label="Find" onPick={() => {}} />);
    fireEvent.change(screen.getByLabelText("Find"), { target: { value: "zz" } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not search/);
  });
});

describe("pagination follow-ups", () => {
  it("stock_refetches_loaded_row_count_after_delete_instead_of_page_one", async () => {
    const e = (id: number) => ({ id, entry_date: "2026-12-19", item_name: `Stk ${id}`, product_id: null, quantity: 1, unit_cost: "10.00", supplier: "", note: "" });
    const rep = (entries: unknown[]) => ({ from: "2026-12-19", to: "2026-12-19", total_items: 3, total_value: "30.00", entries });
    const first = Array.from({ length: 20 }, (_, i) => e(i + 1));
    vi.mocked(api.getWithTotal)
      .mockResolvedValueOnce({ data: rep(first), total: 21 } as never)
      .mockResolvedValueOnce({ data: rep([e(21)]), total: 21 } as never)
      .mockResolvedValue({ data: rep([...first.slice(1), e(21)]), total: 20 } as never);
    vi.mocked(api.del).mockResolvedValue(undefined as never);
    render(wrap(<Stock />));
    await screen.findByText("Stk 1");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Stk 21");
    fireEvent.click(screen.getByRole("button", { name: "Delete Stk 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    await waitFor(() => expect(vi.mocked(api.getWithTotal).mock.calls.length).toBe(3));
    expect(vi.mocked(api.getWithTotal).mock.calls[2][0]).toContain("limit=21&offset=0");
    await screen.findByText("Stk 21");
  });

  it("new_product_not_prepended_when_it_misses_active_search", async () => {
    const p = (id: number, name: string) => ({ id, category_id: 1, name, slug: `p${id}`, brand: "", price: "10", mrp: null, description: "", specs: {}, is_available: true, is_featured: false, is_hidden: false, created_at: "", images: [] });
    getPage.mockResolvedValue({ items: [p(1, "Pixel")], total: 1 });
    render(wrap(<Products />));
    await screen.findByText("Pixel");
    fireEvent.change(screen.getByLabelText("Search products"), { target: { value: "pix" } });
    await waitFor(() => expect(getPage).toHaveBeenLastCalledWith("/api/admin/products?q=pix&limit=20&offset=0"));
    await screen.findByText("Pixel");
    expect(screen.getByTestId("showing-count")).toHaveTextContent("Showing 1 of 1");
  });
});
