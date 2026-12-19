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
    // side menu only; the phone tab bar keeps it under "More"
    expect(screen.getAllByRole("link", { name: "Employees" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(within(screen.getByRole("dialog", { name: "More" })).getByRole("link", { name: "Employees" })).toBeInTheDocument();
  });

  it("tab_bar_has_four_primary_tabs_plus_more", () => {
    renderAs("admin");
    const bar = screen.getByRole("navigation", { name: "Tab bar" });
    expect(within(bar).getAllByRole("link").map((l) => l.textContent)).toEqual(["Dashboard", "Bookings", "Customers", "Invoices"]);
    expect(within(bar).getByRole("button", { name: "More" })).toBeInTheDocument();
  });

  it("more_sheet_lists_rest_with_48px_rows_and_hides_employees_for_employee", () => {
    renderAs("employee");
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const sheet = screen.getByRole("dialog", { name: "More" });
    expect(within(sheet).getAllByRole("link").map((l) => l.textContent)).toEqual(["Products", "Stock", "Offers"]);
    for (const el of [...within(sheet).getAllByRole("link"), within(sheet).getByRole("button", { name: "Log out" })]) {
      expect(el.className).toContain("min-h-[48px]");
    }
  });

  it("more_sheet_logout_calls_logout_and_closes", () => {
    const logout = vi.fn();
    renderAs("admin", logout);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "More" })).getByRole("button", { name: "Log out" }));
    expect(logout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("more_tab_is_active_when_route_is_inside_more", () => {
    const value: AuthValue = { user: { id: 1, name: "A", email: "a@b.c", role: "admin", is_active: true }, loading: false, login: async () => {}, logout: () => {} };
    render(
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={["/admin/stock"]}>
          <Routes><Route path="/admin" element={<AdminLayout />}><Route path="stock" element={<div>s</div>} /></Route></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByRole("button", { name: "More" })).toHaveAttribute("aria-current", "page");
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
