import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, it, expect } from "vitest";
import { AuthContext, type AuthValue } from "./AuthContext";
import { RequireRole } from "./RequireRole";

function renderAt(user: AuthValue["user"], roles: ("admin" | "employee" | "user")[]) {
  const value: AuthValue = { user, loading: false, login: async () => {}, logout: () => {} };
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/admin/login" element={<div>login page</div>} />
          <Route
            path="/admin"
            element={
              <RequireRole roles={roles}>
                <div>secret</div>
              </RequireRole>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

const u = (role: "admin" | "employee" | "user") => ({ id: 1, name: "A", email: "a@b.c", role, is_active: true });

describe("RequireRole", () => {
  it("redirects_to_login_when_logged_out", () => {
    renderAt(null, ["admin", "employee"]);
    expect(screen.getByText("login page")).toBeInTheDocument();
  });
  it("renders_children_for_allowed_role", () => {
    renderAt(u("admin"), ["admin", "employee"]);
    expect(screen.getByText("secret")).toBeInTheDocument();
  });
  it("shows_not_allowed_for_employee_on_admin_only_route", () => {
    renderAt(u("employee"), ["admin"]);
    expect(screen.getByText(/not allowed/i)).toBeInTheDocument();
    expect(screen.queryByText("secret")).toBeNull();
  });
});
