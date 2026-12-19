import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { AuthContext } from "../auth/AuthContext";
import { Stock as StockPage } from "./Stock";
import { todayIST } from "../lib/format";

function Stock({ role = "admin" }: { role?: "admin" | "employee" }) {
  return (
    <AuthContext.Provider value={{ user: { id: 1, name: "Boss", email: "b@x.com", role, is_active: true }, loading: false, login: async () => {}, logout: () => {} }}>
      <StockPage />
    </AuthContext.Provider>
  );
}

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), getWithTotal: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

const entry = { id: 3, entry_date: "2026-12-19", item_name: "Charger", product_id: null, quantity: 4, unit_cost: "250.50", supplier: "ACME", note: "" };
const report = (over = {}) => ({ from: "2026-12-19", to: "2026-12-19", total_items: 4, total_value: "1002.00", entries: [entry], ...over });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockResolvedValue([] as never);
  vi.mocked(api.getWithTotal).mockImplementation((async () => ({ data: report(), total: 1 })) as never);
});

describe("Stock", () => {
  it("tabs_switch_period_and_refetch_report", async () => {
    render(<Stock />);
    expect(await screen.findByTestId("total-value")).toHaveTextContent("₹1,002.00");
    expect(screen.getByRole("tab", { name: "Day" })).toHaveAttribute("aria-selected", "true");
    expect(api.getWithTotal).toHaveBeenCalledWith(`/api/admin/stock/report?period=day&date=${todayIST()}&limit=20&offset=0`);
    fireEvent.click(screen.getByRole("tab", { name: "Week" }));
    await waitFor(() => expect(api.getWithTotal).toHaveBeenLastCalledWith(`/api/admin/stock/report?period=week&date=${todayIST()}&limit=20&offset=0`));
    expect(screen.getByRole("tab", { name: "Week" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Day" })).toHaveAttribute("aria-selected", "false");
    fireEvent.click(screen.getByRole("tab", { name: "Month" }));
    await waitFor(() => expect(api.getWithTotal).toHaveBeenLastCalledWith(`/api/admin/stock/report?period=month&date=${todayIST()}&limit=20&offset=0`));
  });

  it("add_entry_posts_and_refreshes", async () => {
    vi.mocked(api.post).mockResolvedValue({ ...entry, id: 4 } as never);
    render(<Stock />);
    await screen.findByText("Charger");
    const reportCalls = () => vi.mocked(api.getWithTotal).mock.calls.length;
    const before = reportCalls();
    fireEvent.click(screen.getByRole("button", { name: "Add stock entry" }));
    expect(screen.getByLabelText("Date received")).toHaveValue(todayIST());
    fireEvent.change(screen.getByLabelText("Item name"), { target: { value: " Case " } });
    fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText(/Unit cost/), { target: { value: "99.5" } });
    fireEvent.change(screen.getByLabelText("Supplier"), { target: { value: "Zed" } });
    fireEvent.click(screen.getByRole("button", { name: "Add entry" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/admin/stock", {
      entry_date: todayIST(), item_name: "Case", product_id: null, quantity: 10, unit_cost: "99.5", supplier: "Zed", note: "",
    }));
    await waitFor(() => expect(reportCalls()).toBe(before + 1));
  });

  it("edit_and_delete_hidden_for_employee", async () => {
    render(<Stock role="employee" />);
    await screen.findByText("Charger");
    expect(screen.queryByRole("button", { name: /Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Delete/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add stock entry" })).toBeInTheDocument();
  });

  it("admin_delete_needs_confirm", async () => {
    vi.mocked(api.del).mockResolvedValue(undefined as never);
    render(<Stock />);
    await screen.findByText("Charger");
    fireEvent.click(screen.getByRole("button", { name: "Delete Charger" }));
    expect(api.del).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    await waitFor(() => expect(api.del).toHaveBeenCalledWith("/api/admin/stock/3"));
  });

  it("blocks_zero_quantity_and_bad_cost", async () => {
    render(<Stock />);
    await screen.findByText("Charger");
    fireEvent.click(screen.getByRole("button", { name: "Add stock entry" }));
    fireEvent.change(screen.getByLabelText("Item name"), { target: { value: "Case" } });
    fireEvent.change(screen.getByLabelText(/Unit cost/), { target: { value: "10" } });
    for (const q of ["0", "-2", "1.5", "abc", ""]) {
      fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: q } });
      fireEvent.click(screen.getByRole("button", { name: "Add entry" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(/Quantity/);
    }
    fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: "2" } });
    for (const c of ["abc", "1.234", "-5", ""]) {
      fireEvent.change(screen.getByLabelText(/Unit cost/), { target: { value: c } });
      fireEvent.click(screen.getByRole("button", { name: "Add entry" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(/Unit cost/);
    }
    expect(api.post).not.toHaveBeenCalled();
  });
});
