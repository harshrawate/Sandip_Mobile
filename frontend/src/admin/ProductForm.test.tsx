import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { AuthContext, type Role } from "../auth/AuthContext";
import { ProductForm } from "./ProductForm";
import { Products } from "./Products";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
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

describe("Products", () => {
  beforeEach(() => {
    vi.mocked(api.get).mockImplementation(async (p: string) => (p.includes("categories") ? cats : [saved]) as never);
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

  it("add_product_button_present", async () => {
    wrap("employee", <Products />);
    await screen.findByText("Pixel");
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(await screen.findByRole("heading", { name: "Add product" })).toBeInTheDocument();
  });
});
