import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import type { Product } from "../api/catalog";
import { Category } from "./Category";

vi.mock("../api/client", async (orig) => {
  const actual = await orig<typeof import("../api/client")>();
  return { ...actual, api: { get: vi.fn(), getPage: vi.fn(), post: vi.fn() } };
});

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const getPage = api.getPage as unknown as ReturnType<typeof vi.fn>;

const mk = (id: number, name: string, brand: string, price: string): Product => ({
  id, category_id: 1, name, slug: `p${id}`, brand, price, mrp: null, description: "",
  specs: {}, is_available: true, is_featured: false, created_at: "", images: [],
});

beforeEach(() => {
  get.mockReset();
  getPage.mockReset();
  get.mockImplementation(async (path: string) =>
    path.startsWith("/api/products/brands") ? ["Acme", "Zed"] : [{ id: 1, name: "Mobiles", slug: "mobiles", sort_order: 1 }]);
  getPage.mockImplementation(async () => ({
    items: [mk(1, "Phone A", "Acme", "10000.00"), mk(2, "Phone B", "Zed", "20000.00")],
    total: 2,
  }));
});

describe("Category", () => {
  it("renders_two_column_grid_and_applies_filter_from_sheet", async () => {
    render(
      <MemoryRouter initialEntries={["/c/mobiles"]}>
        <Routes>
          <Route path="/c/:categorySlug" element={<Category />} />
        </Routes>
      </MemoryRouter>,
    );
    const grid = await screen.findByTestId("product-grid");
    expect(grid.className).toContain("grid-cols-2");
    expect(within(grid).getAllByRole("link")).toHaveLength(2);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /filter/i }));
    await user.selectOptions(screen.getByLabelText(/sort by/i), "price_asc");
    await user.type(screen.getByLabelText(/min price/i), "5000");
    await user.click(screen.getByRole("button", { name: /apply/i }));

    await waitFor(() => {
      const calls = getPage.mock.calls.map((c) => c[0] as string);
      expect(
        calls.some((p) => p.includes("category=mobiles") && p.includes("sort=price_asc") && p.includes("min_price=5000")),
      ).toBe(true);
    });
  });

  it("brand_filter_lists_brands_from_endpoint_not_loaded_pages", async () => {
    getPage.mockImplementation(async () => ({ items: [mk(1, "Phone A", "Acme", "1")], total: 40 }));
    render(
      <MemoryRouter initialEntries={["/c/mobiles?q=ph"]}>
        <Routes><Route path="/c/:categorySlug" element={<Category />} /></Routes>
      </MemoryRouter>,
    );
    await screen.findByTestId("product-grid");
    expect(get).toHaveBeenCalledWith("/api/products/brands?category=mobiles&q=ph");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /filter/i }));
    expect(await screen.findByRole("option", { name: "Zed" })).toBeInTheDocument();
  });
});
