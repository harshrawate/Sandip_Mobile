import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../api/client";
import { AuthContext, type Role } from "../auth/AuthContext";
import { RequireRole } from "../auth/RequireRole";
import { AdminLayout } from "./AdminLayout";
import { ShopProfileAdmin } from "./ShopProfileAdmin";
import type { ShopProfileData } from "../shopProfile";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

const profile: ShopProfileData = {
  shop_name: "Sandip Mobile", tagline: "", phone: "9876543210", whatsapp: "", address: "Main Road", hours: "10-8",
  map_url: "", about_text: "", owner_name: "Demo Owner", owner_role: "Owner", owner_message: "", owner_photo_url: "/uploads/o.webp",
};

const auth = (role: Role) => ({ user: { id: 1, name: "B", email: "b@x.com", role, is_active: true }, loading: false, login: async () => {}, logout: () => {} });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockResolvedValue(profile as never);
});

function renderForm() {
  render(<AuthContext.Provider value={auth("admin")}><ShopProfileAdmin /></AuthContext.Provider>);
}

describe("ShopProfileAdmin", () => {
  it("loads_values_and_saves_via_patch", async () => {
    vi.mocked(api.patch).mockResolvedValue({ ...profile, shop_name: "New Name" } as never);
    renderForm();
    expect(await screen.findByLabelText("Shop name")).toHaveValue("Sandip Mobile");
    expect(api.get).toHaveBeenCalledWith("/api/admin/shop-profile");
    fireEvent.change(screen.getByLabelText("Shop name"), { target: { value: "New Name" } });
    fireEvent.click(screen.getByRole("button", { name: "Save shop profile" }));
    expect(screen.getByRole("button", { name: /Saving/ })).toBeDisabled();
    expect(await screen.findByRole("status")).toHaveTextContent("Saved.");
    expect(api.patch).toHaveBeenCalledWith("/api/admin/shop-profile", expect.objectContaining({ shop_name: "New Name", phone: "9876543210", owner_name: "Demo Owner" }));
  });

  it("shows_server_validation_error", async () => {
    vi.mocked(api.patch).mockRejectedValue(new ApiError(422, "phone: Invalid phone number"));
    renderForm();
    await screen.findByLabelText("Shop name");
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: "Save shop profile" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid phone number");
    expect(screen.getByRole("button", { name: "Save shop profile" })).not.toBeDisabled();
  });

  it("uploads_and_removes_owner_photo_with_busy_state", async () => {
    let done!: (v: unknown) => void;
    vi.mocked(api.post).mockReturnValue(new Promise((r) => { done = r; }) as never);
    renderForm();
    expect(await screen.findByAltText("Owner photo preview")).toHaveAttribute("src", "/uploads/o.webp");
    fireEvent.change(screen.getByLabelText("Upload owner photo"), { target: { files: [new File(["x"], "p.png", { type: "image/png" })] } });
    expect(screen.getByRole("status", { name: "Uploading photo" })).toBeInTheDocument();
    expect(screen.getByLabelText("Upload owner photo")).toBeDisabled();
    await act(async () => done({ ...profile, owner_photo_url: "/uploads/new.webp" }));
    await waitFor(() => expect(screen.getByAltText("Owner photo preview")).toHaveAttribute("src", "/uploads/new.webp"));
    const fd = vi.mocked(api.post).mock.calls[0]![1] as FormData;
    expect(vi.mocked(api.post).mock.calls[0]![0]).toBe("/api/admin/shop-profile/owner-photo");
    expect((fd.get("file") as File).name).toBe("p.png");

    vi.mocked(api.del).mockResolvedValue(undefined as never);
    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    await waitFor(() => expect(api.del).toHaveBeenCalledWith("/api/admin/shop-profile/owner-photo"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull());
  });

  it("shows_photo_upload_error", async () => {
    vi.mocked(api.post).mockRejectedValue(new ApiError(422, "Image too large (max 5 MB)"));
    renderForm();
    await screen.findByLabelText("Shop name");
    fireEvent.change(screen.getByLabelText("Upload owner photo"), { target: { files: [new File(["x"], "p.png")] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("too large");
  });
});

describe("shop profile access", () => {
  function app(role: Role) {
    return render(
      <AuthContext.Provider value={auth(role)}>
        <MemoryRouter initialEntries={["/admin/shop-profile"]}>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route path="shop-profile" element={<RequireRole roles={["admin"]}><ShopProfileAdmin /></RequireRole>} />
            </Route>
            <Route path="/admin/login" element={<div>login page</div>} />
            <Route path="/" element={<div>home</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
  }

  it("admin_sees_nav_link_and_form", async () => {
    app("admin");
    expect(await screen.findByLabelText("Shop name")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Shop profile" }).length).toBeGreaterThan(0);
  });

  it("employee_has_no_link_and_cannot_open_screen", () => {
    app("employee");
    expect(screen.queryAllByRole("link", { name: "Shop profile" })).toHaveLength(0);
    expect(screen.queryByLabelText("Shop name")).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });
});
