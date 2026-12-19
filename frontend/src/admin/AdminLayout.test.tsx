import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthContext, type AuthValue, type Role } from "../auth/AuthContext";
import { AdminLayout } from "./AdminLayout";

function renderAs(role: Role) {
  const value: AuthValue = {
    user: { id: 1, name: "A", email: "a@b.c", role, is_active: true },
    loading: false,
    login: async () => {},
    logout: () => {},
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
});
