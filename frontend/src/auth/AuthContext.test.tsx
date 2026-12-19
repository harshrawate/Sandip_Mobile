import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setAccessToken, setAuthHandlers } from "../api/client";
import { AuthProvider, useAuth, AuthContext, type AuthValue } from "./AuthContext";
import { RequireRole } from "./RequireRole";

const user = { id: 1, name: "A", email: "a@b.c", role: "admin", is_active: true };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function Probe() {
  const { user, logout } = useAuth();
  return (
    <div>
      <span>{user ? `hi ${user.name}` : "anon"}</span>
      <button onClick={logout}>out</button>
    </div>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  setAccessToken(null);
  setAuthHandlers({});
});

describe("AuthProvider", () => {
  it("logout_clears_refresh_token_and_user", async () => {
    localStorage.setItem("refresh_token", "r1");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      json(200, { access_token: "a", refresh_token: "r2", user }),
    );
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText("hi A");
    expect(localStorage.getItem("refresh_token")).toBe("r2");
    act(() => screen.getByText("out").click());
    expect(screen.getByText("anon")).toBeInTheDocument();
    expect(localStorage.getItem("refresh_token")).toBeNull();
  });

  it("restores_session_and_shows_loading_not_redirect_meanwhile", async () => {
    localStorage.setItem("refresh_token", "r1");
    let resolve!: (r: Response) => void;
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise((r) => (resolve = r)));
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/admin"]}>
          <Routes>
            <Route path="/admin/login" element={<div>login page</div>} />
            <Route
              path="/admin"
              element={
                <RequireRole roles={["admin"]}>
                  <div>secret</div>
                </RequireRole>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(screen.queryByText("login page")).toBeNull();
    await act(async () => resolve(json(200, { access_token: "a", refresh_token: "r2", user })));
    await waitFor(() => expect(screen.getByText("secret")).toBeInTheDocument());
  });
});

describe("RequireRole redirect state", () => {
  it("preserves_state_from", () => {
    function Login() {
      const loc = useLocation();
      return <div>from:{(loc.state as { from: string }).from}</div>;
    }
    const value: AuthValue = { user: null, loading: false, login: async () => {}, logout: () => {} };
    render(
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={["/admin"]}>
          <Routes>
            <Route path="/admin/login" element={<Login />} />
            <Route
              path="/admin"
              element={
                <RequireRole roles={["admin"]}>
                  <div>secret</div>
                </RequireRole>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText("from:/admin")).toBeInTheDocument();
  });
});

describe("AuthProvider restore errors", () => {
  function Gate() {
    return (
      <AuthProvider>
        <MemoryRouter initialEntries={["/admin"]}>
          <Routes>
            <Route path="/admin/login" element={<div>login page</div>} />
            <Route path="/admin" element={<RequireRole roles={["admin"]}><div>secret</div></RequireRole>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );
  }

  it("network_error_keeps_token_and_offers_retry", async () => {
    localStorage.setItem("refresh_token", "r1");
    const f = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("offline"));
    render(<Gate />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not reach the server/);
    expect(localStorage.getItem("refresh_token")).toBe("r1");
    expect(screen.queryByText("login page")).toBeNull();
    f.mockResolvedValueOnce(json(200, { access_token: "a", refresh_token: "r2", user }));
    act(() => screen.getByRole("button", { name: "Retry" }).click());
    await waitFor(() => expect(screen.getByText("secret")).toBeInTheDocument());
  });

  it("401_on_restore_logs_out", async () => {
    localStorage.setItem("refresh_token", "bad");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(json(401, { detail: "Invalid refresh token" }));
    render(<Gate />);
    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(localStorage.getItem("refresh_token")).toBeNull();
  });
});
