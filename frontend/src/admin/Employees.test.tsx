import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../api/client";
import { Employees } from "./Employees";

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

  it("has_no_delete_button", async () => {
    render(<Employees />);
    await screen.findByText("Sam");
    expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();
  });
});
