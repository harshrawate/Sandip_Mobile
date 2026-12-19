import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { AuthContext, type Role } from "../auth/AuthContext";
import { ProductForm } from "./ProductForm";
import { Products } from "./Products";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), getPage: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

const cats = [{ id: 1, name: "Phones", slug: "phones", sort_order: 1 }];
const saved = {
  id: 7, category_id: 1, name: "Pixel", slug: "pixel", brand: "", price: "100.00", mrp: null,
  description: "", specs: {}, is_available: true, is_featured: false, is_hidden: false,
  created_at: "", images: [],
};

function wrap(role: Role, ui: React.ReactNode) {
  return render(
    <AuthContext.Provider
      value={{ user: { id: 1, name: "A", email: "a@b.c", role, is_active: true }, loading: false, login: async () => {}, logout: () => {} }}
    >
      <MemoryRouter>{ui}</MemoryRouter>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:x");
});

describe("ProductForm", () => {
  it("blocks_save_when_mrp_below_price", async () => {
    wrap("admin", <ProductForm categories={cats} onSaved={() => {}} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Pixel" } });
    fireEvent.change(screen.getByLabelText("Price (Rs)"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("MRP (optional)"), { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: "Save product" }));
    expect(await screen.findByText(/MRP must not be less than the price/)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("uploads_selected_photos_after_save", async () => {
    vi.mocked(api.post).mockResolvedValue(saved);
    const onSaved = vi.fn();
    wrap("admin", <ProductForm categories={cats} onSaved={onSaved} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Pixel" } });
    fireEvent.change(screen.getByLabelText("Price (Rs)"), { target: { value: "100" } });
    const f1 = new File(["a"], "a.png", { type: "image/png" });
    const f2 = new File(["b"], "b.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Photos"), { target: { files: [f1, f2] } });
    fireEvent.click(screen.getByRole("button", { name: "Save product" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const calls = vi.mocked(api.post).mock.calls;
    expect(calls).toHaveLength(3);
    expect(calls[0][0]).toBe("/api/admin/products");
    expect(calls[1][0]).toBe("/api/admin/products/7/images");
    expect(calls[1][1]).toBeInstanceOf(FormData);
    expect((calls[1][1] as FormData).get("file")).toBe(f1);
    expect(calls[2][0]).toBe("/api/admin/products/7/images");
  });
});

describe("ProductForm retry", () => {
  it("retry_after_photo_failure_patches_and_skips_uploaded", async () => {
    const withImg = { ...saved, images: [{ id: 1, url: "/u/1", sort_order: 0 }] };
    vi.mocked(api.post)
      .mockResolvedValueOnce(saved) // create
      .mockResolvedValueOnce(withImg) // photo 1 ok
      .mockRejectedValueOnce(new Error("boom")) // photo 2 fails
      .mockResolvedValue(withImg); // retry photo 2
    vi.mocked(api.patch).mockResolvedValue(withImg);
    const onSaved = vi.fn();
    const onChanged = vi.fn();
    wrap("admin", <ProductForm categories={cats} onSaved={onSaved} onChanged={onChanged} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Pixel" } });
    fireEvent.change(screen.getByLabelText("Price (Rs)"), { target: { value: "100" } });
    const f1 = new File(["a"], "a.png", { type: "image/png" });
    const f2 = new File(["b"], "b.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Photos"), { target: { files: [f1, f2] } });
    fireEvent.click(screen.getByRole("button", { name: "Save product" }));
    expect(await screen.findByText(/Product saved, but photo "b.png" failed/)).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalledWith(saved); // list updated after first save
    expect(onSaved).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Save product" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(api.patch).toHaveBeenCalledWith("/api/admin/products/7", expect.anything());
    const posts = vi.mocked(api.post).mock.calls.map((c) => c[0]);
    expect(posts.filter((p) => p === "/api/admin/products")).toHaveLength(1);
    const uploads = vi.mocked(api.post).mock.calls.filter((c) => c[1] instanceof FormData);
    expect(uploads.map((c) => (c[1] as FormData).get("file"))).toEqual([f1, f2, f2]);
  });

  it("rejects_bad_price_format", async () => {
    wrap("admin", <ProductForm categories={cats} onSaved={() => {}} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "P" } });
    fireEvent.change(screen.getByLabelText("Price (Rs)"), { target: { value: "10.555" } });
    fireEvent.click(screen.getByRole("button", { name: "Save product" }));
    expect(await screen.findByText(/valid price/)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe("Products", () => {
  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue(cats as never);
    vi.mocked(api.getPage).mockResolvedValue({ items: [saved], total: 1 } as never);
  });

  it("delete_button_hidden_for_employee_role", async () => {
    wrap("employee", <Products />);
    await screen.findByText("Pixel");
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Edit Pixel/ })).toBeInTheDocument();
  });

  it("delete_button_shown_for_admin", async () => {
    wrap("admin", <Products />);
    await screen.findByText("Pixel");
    expect(screen.getByRole("button", { name: "Delete Pixel" })).toBeInTheDocument();
  });

  it("delete_asks_confirm_and_cancel_skips_request", async () => {
    vi.mocked(api.del).mockResolvedValue(undefined as never);
    const confirm = vi.spyOn(window, "confirm");
    wrap("admin", <Products />);
    await screen.findByText("Pixel");
    confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete Pixel" }));
    expect(api.del).not.toHaveBeenCalled();
    confirm.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole("button", { name: "Delete Pixel" }));
    await waitFor(() => expect(api.del).toHaveBeenCalledWith("/api/admin/products/7"));
    await waitFor(() => expect(screen.queryByText("Pixel")).toBeNull());
    confirm.mockRestore();
  });

  it("add_product_button_present", async () => {
    wrap("employee", <Products />);
    await screen.findByText("Pixel");
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(await screen.findByRole("heading", { name: "Add product" })).toBeInTheDocument();
  });
});
