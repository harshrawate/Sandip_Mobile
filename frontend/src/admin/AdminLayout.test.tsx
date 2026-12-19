import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthValue, type Role } from "../auth/AuthContext";
import { AdminLayout } from "./AdminLayout";

function renderAs(role: Role, logout: () => void = () => {}) {
  const value: AuthValue = {
    user: { id: 1, name: "A", email: "a@b.c", role, is_active: true },
    loading: false,
    login: async () => {},
    logout,
  };
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<div>page body</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("AdminLayout", () => {
  it("hides_employees_link_for_employee", () => {
    renderAs("employee");
    expect(screen.getAllByRole("link", { name: "Dashboard" }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole("link", { name: "Employees" })).toHaveLength(0);
    expect(screen.getByText("page body")).toBeInTheDocument();
  });

  it("shows_employees_link_for_admin", () => {
    renderAs("admin");
    // one in the bottom tab bar, one in the side menu
    expect(screen.getAllByRole("link", { name: "Employees" })).toHaveLength(2);
  });

  it("mobile_header_has_logout_that_calls_logout", () => {
    const logout = vi.fn();
    renderAs("employee", logout);
    const buttons = screen.getAllByRole("button", { name: "Log out" });
    // one in the mobile header, one in the md+ side menu
    expect(buttons).toHaveLength(2);
    const mobile = within(screen.getByRole("banner")).getByRole("button", { name: "Log out" });
    const side = within(screen.getByRole("complementary")).getByRole("button", { name: "Log out" });
    expect(mobile).not.toBe(side);
    fireEvent.click(mobile);
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
