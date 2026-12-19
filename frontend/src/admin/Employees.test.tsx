import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../api/client";
import { AuthContext } from "../auth/AuthContext";
import { Employees as EmployeesPage } from "./Employees";

function Employees() {
  return (
    <AuthContext.Provider value={{ user: { id: 1, name: "Boss", email: "b@x.com", role: "admin", is_active: true }, loading: false, login: async () => {}, logout: () => {} }}>
      <EmployeesPage />
    </AuthContext.Provider>
  );
}

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

const sam = { id: 2, name: "Sam", email: "sam@x.com", role: "employee", is_active: true };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockResolvedValue([sam] as never);
});

describe("Employees", () => {
  it("creates_employee_and_shows_in_list", async () => {
    vi.mocked(api.post).mockResolvedValue({ id: 5, name: "Neha", email: "neha@x.com", role: "employee", is_active: true });
    render(<Employees />);
    await screen.findByText("Sam");
    fireEvent.click(screen.getByRole("button", { name: "Add employee" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Neha" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "neha@x.com" } });
    fireEvent.change(screen.getByLabelText(/Password/), { target: { value: "longenough1" } });
    fireEvent.click(screen.getByRole("button", { name: "Create employee" }));
    expect(await screen.findByText("Neha")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/api/employees", { name: "Neha", email: "neha@x.com", password: "longenough1" });
  });

  it("shows_friendly_duplicate_email_error", async () => {
    vi.mocked(api.post).mockRejectedValue(new ApiError(409, "Email already in use"));
    render(<Employees />);
    await screen.findByText("Sam");
    fireEvent.click(screen.getByRole("button", { name: "Add employee" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "N" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@x.com" } });
    fireEvent.change(screen.getByLabelText(/Password/), { target: { value: "longenough1" } });
    fireEvent.click(screen.getByRole("button", { name: "Create employee" }));
    expect(await screen.findByText(/already used by another account/)).toBeInTheDocument();
  });

  it("deactivate_requires_confirm", async () => {
    vi.mocked(api.patch).mockResolvedValue({ ...sam, is_active: false });
    render(<Employees />);
    await screen.findByText("Sam");
    fireEvent.click(screen.getByRole("button", { name: "Deactivate Sam" }));
    expect(api.patch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, confirm" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/api/employees/2", { is_active: false }));
    expect(await screen.findByText("Inactive")).toBeInTheDocument();
  });

  it("cannot_deactivate_self", async () => {
    vi.mocked(api.get).mockResolvedValue([{ ...sam, id: 1, name: "Boss", email: "b@x.com", role: "admin" }, sam] as never);
    render(<Employees />);
    await screen.findByText("Boss");
    expect(screen.queryByRole("button", { name: "Deactivate Boss" })).toBeNull();
    expect(screen.getByText("You can't deactivate yourself.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deactivate Sam" })).toBeInTheDocument();
  });

  it("reset_password_shows_success", async () => {
    vi.mocked(api.post).mockResolvedValue(sam);
    render(<Employees />);
    await screen.findByText("Sam");
    fireEvent.click(screen.getByRole("button", { name: "Reset password for Sam" }));
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "newpassword1" } });
    fireEvent.click(screen.getByRole("button", { name: "Set new password" }));
    expect(await screen.findByText("Password updated.")).toBeInTheDocument();
  });

  it("has_no_delete_button", async () => {
    render(<Employees />);
    await screen.findByText("Sam");
    expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();
  });
});
