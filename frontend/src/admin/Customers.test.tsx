import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { AuthContext } from "../auth/AuthContext";
import { Customers as CustomersPage } from "./Customers";

function Customers({ role = "admin" }: { role?: "admin" | "employee" }) {
  return (
    <AuthContext.Provider value={{ user: { id: 1, name: "Boss", email: "b@x.com", role, is_active: true }, loading: false, login: async () => {}, logout: () => {} }}>
      <CustomersPage />
    </AuthContext.Provider>
  );
}

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), getPage: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

const ravi = { id: 7, name: "Ravi", phone: "9876543210", address: "Main Rd", dues: "1500.00", note: "", created_at: "2026-12-19T00:00:00Z" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.getPage).mockResolvedValue({ items: [ravi], total: 1 } as never);
});

describe("Customers", () => {
  it("Received_payment_button_updates_displayed_dues", async () => {
    vi.mocked(api.post).mockResolvedValue({ ...ravi, dues: "1000.00" });
    render(<Customers />);
    expect(await screen.findByTestId("dues-7")).toHaveTextContent("₹1,500.00");
    fireEvent.click(screen.getByRole("button", { name: "Received payment from Ravi" }));
    fireEvent.change(screen.getByLabelText(/Amount received/), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save payment" }));
    await waitFor(() => expect(screen.getByTestId("dues-7")).toHaveTextContent("₹1,000.00"));
    expect(api.post).toHaveBeenCalledWith("/api/admin/customers/7/payment", { amount: "500" });
  });

  it("blocks_payment_above_dues", async () => {
    render(<Customers />);
    await screen.findByText("Ravi");
    fireEvent.click(screen.getByRole("button", { name: "Received payment from Ravi" }));
    fireEvent.change(screen.getByLabelText(/Amount received/), { target: { value: "1500.01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save payment" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/more than the dues/);
    expect(api.post).not.toHaveBeenCalled();
  });

  it("blocks_zero_and_malformed_payment", async () => {
    render(<Customers />);
    await screen.findByText("Ravi");
    fireEvent.click(screen.getByRole("button", { name: "Received payment from Ravi" }));
    for (const v of ["0", "abc", "1.234"]) {
      fireEvent.change(screen.getByLabelText(/Amount received/), { target: { value: v } });
      fireEvent.click(screen.getByRole("button", { name: "Save payment" }));
      expect(await screen.findByRole("alert")).toBeInTheDocument();
    }
    expect(api.post).not.toHaveBeenCalled();
  });

  it("delete_hidden_for_employee_role", async () => {
    render(<Customers role="employee" />);
    await screen.findByText("Ravi");
    expect(screen.queryByRole("button", { name: /Delete/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Ravi" })).toBeInTheDocument();
  });

  it("admin_delete_needs_confirm", async () => {
    vi.mocked(api.del).mockResolvedValue(undefined as never);
    render(<Customers />);
    await screen.findByText("Ravi");
    fireEvent.click(screen.getByRole("button", { name: "Delete Ravi" }));
    expect(api.del).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    await waitFor(() => expect(api.del).toHaveBeenCalledWith("/api/admin/customers/7"));
    await waitFor(() => expect(screen.queryByText("Ravi")).not.toBeInTheDocument());
  });

  it("add_customer_form_validates_phone", async () => {
    vi.mocked(api.post).mockResolvedValue({ ...ravi, id: 8, name: "Neha", phone: "9123456780", dues: "0.00" });
    render(<Customers />);
    await screen.findByText("Ravi");
    fireEvent.click(screen.getByRole("button", { name: "Add customer" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Neha" } });
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Create customer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/valid 10-digit/);
    expect(api.post).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "+91 91234 56780" } });
    fireEvent.click(screen.getByRole("button", { name: "Create customer" }));
    expect(await screen.findByText("Neha")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/api/admin/customers", { name: "Neha", phone: "9123456780", address: "", dues: "0", note: "" });
  });

  it("sort_toggle_requests_dues_desc", async () => {
    render(<Customers />);
    await screen.findByText("Ravi");
    fireEvent.click(screen.getByRole("switch", { name: "Highest dues first" }));
    await waitFor(() => expect(api.getPage).toHaveBeenLastCalledWith("/api/admin/customers?sort=dues_desc&limit=20&offset=0"));
  });

  it("edit_name_only_sends_no_dues", async () => {
    vi.mocked(api.patch).mockResolvedValue({ ...ravi, name: "Ravi K" });
    render(<Customers />);
    await screen.findByText("Ravi");
    fireEvent.click(screen.getByRole("button", { name: "Edit Ravi" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ravi K" } });
    fireEvent.click(screen.getByRole("button", { name: "Save customer" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/api/admin/customers/7", { name: "Ravi K" }));
  });

  it("edit_dues_sends_dues", async () => {
    vi.mocked(api.patch).mockResolvedValue({ ...ravi, dues: "900" });
    render(<Customers />);
    await screen.findByText("Ravi");
    fireEvent.click(screen.getByRole("button", { name: "Edit Ravi" }));
    fireEvent.change(screen.getByLabelText(/Dues amount/), { target: { value: "900" } });
    fireEvent.click(screen.getByRole("button", { name: "Save customer" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/api/admin/customers/7", { dues: "900" }));
  });

  it("delete_confirm_mentions_outstanding_dues", async () => {
    render(<Customers />);
    await screen.findByText("Ravi");
    fireEvent.click(screen.getByRole("button", { name: "Delete Ravi" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent(/still owe/);
  });
});
