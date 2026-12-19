import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { Invoices } from "./Invoices";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn(), getBlob: vi.fn() },
}));

const inv = {
  id: 1, number: "INV-0001", customer_id: 7, customer_name: "Ravi", customer_phone: "9876543210",
  date: "2026-12-19", subtotal: "1000.00", discount: "0.00", tax_total: "180.00", total: "1180.00",
  amount_paid: "1000.00", add_remainder_to_dues: true, dues_added: "180.00", status: "active",
  created_by: 1, created_at: "", cancelled_at: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockResolvedValue([inv] as never);
});

describe("Invoices", () => {
  it("renders_card_with_balance", async () => {
    render(<MemoryRouter><Invoices /></MemoryRouter>);
    expect(await screen.findByText("INV-0001")).toBeInTheDocument();
    expect(screen.getByText(/Balance due/)).toHaveTextContent("₹180.00");
    expect(screen.getByRole("link", { name: "New invoice" })).toHaveAttribute("href", "/admin/invoices/new");
  });

  it("list_filters_refetch", async () => {
    render(<MemoryRouter><Invoices /></MemoryRouter>);
    await screen.findByText("INV-0001");
    expect(api.get).toHaveBeenLastCalledWith("/api/admin/invoices");
    fireEvent.click(screen.getByRole("button", { name: "Cancelled" }));
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith("/api/admin/invoices?status=cancelled"));
    fireEvent.change(screen.getByLabelText("Search invoices"), { target: { value: "ravi" } });
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith("/api/admin/invoices?status=cancelled&q=ravi"));
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-12-01" } });
    await waitFor(() =>
      expect(api.get).toHaveBeenLastCalledWith("/api/admin/invoices?status=cancelled&q=ravi&date_from=2026-12-01"));
  });
});
