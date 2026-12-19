import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { SHOP_ADDRESS, SHOP_PHONE } from "../shopConfig";
import { Home } from "./Home";

vi.mock("../api/client", async (orig) => {
  const actual = await orig<typeof import("../api/client")>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
const get = api.get as unknown as ReturnType<typeof vi.fn>;

const cats = [
  { id: 1, name: "Mobiles", slug: "mobiles", sort_order: 1 },
  { id: 2, name: "Accessories", slug: "accessories", sort_order: 2 },
  { id: 3, name: "Home Appliances", slug: "home-appliances", sort_order: 3 },
];
const prod = (id: number, name: string, price: string, mrp: string | null, extra = {}) => ({
  id, category_id: 1, name, slug: `p${id}`, brand: "B", price, mrp, description: "", specs: {},
  is_available: true, is_featured: false, created_at: "", images: [], ...extra,
});

interface Data { featured?: unknown[]; newest?: unknown[]; all?: unknown[] }
const setup = ({ featured = [], newest = [], all = [] }: Data = {}) => {
  get.mockReset();
  get.mockImplementation(async (p: string) => {
    if (p.startsWith("/api/categories")) return cats;
    if (p.startsWith("/api/offers")) return [];
    if (p.includes("featured=true")) return featured;
    if (p.includes("limit=100")) return all;
    return newest;
  });
  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  );
};
beforeEach(() => undefined);

describe("Home", () => {
  it("renders_category_tiles_with_svg_icons_and_no_hero", async () => {
    setup();
    const tile = await screen.findByRole("link", { name: /Mobiles/ });
    expect(tile).toHaveAttribute("href", "/c/mobiles");
    expect(tile.querySelector("svg")).not.toBeNull();
    expect(tile.textContent).not.toMatch(/📱/u);
    expect(await screen.findByRole("link", { name: /Home Appliances/ })).toHaveAttribute("href", "/c/home-appliances");
    expect(screen.queryByText(/see them in person/i)).toBeNull();
  });

  it("renders_intro_with_buttons_above_categories", async () => {
    setup();
    const intro = screen.getByRole("region", { name: "Welcome" });
    expect(within(intro).getByRole("heading", { level: 1 })).toHaveTextContent(/under one roof/i);
    expect(within(intro).getByText("Genuine products")).toBeInTheDocument();
    expect(within(intro).getByRole("link", { name: "Browse shop" })).toHaveAttribute("href", "/shop");
    expect(within(intro).getByRole("link", { name: "Book shop visit" })).toHaveAttribute("href", "/contact");
    const cat = screen.getByRole("region", { name: "Categories" });
    expect(intro.compareDocumentPosition(cat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await screen.findByRole("link", { name: /Mobiles/ });
  });

  it("hides_every_empty_product_row", async () => {
    setup();
    await screen.findByRole("link", { name: /Mobiles/ });
    await waitFor(() => expect(screen.queryByRole("status", { name: /loading/i })).toBeNull());
    expect(screen.queryByRole("region", { name: "Featured products" })).toBeNull();
    expect(screen.queryByRole("region", { name: "New arrivals" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Best deals" })).toBeNull();
  });

  it("renders_rows_with_see_all_links", async () => {
    setup({
      featured: [prod(1, "Feat Phone", "100", null, { is_featured: true })],
      newest: [prod(2, "Fresh Phone", "200", null)],
      all: [prod(3, "Low Deal", "90", "100"), prod(4, "Big Deal", "50", "100"), prod(5, "No Deal", "10", null)],
    });
    const feat = await screen.findByRole("region", { name: "Featured products" });
    expect(within(feat).getByText("Feat Phone")).toBeInTheDocument();
    expect(within(feat).getByRole("link", { name: /see all featured/i })).toHaveAttribute("href", "/shop?featured=true");
    const fresh = await screen.findByRole("region", { name: "New arrivals" });
    expect(within(fresh).getByText("Fresh Phone")).toBeInTheDocument();
    expect(within(fresh).getByRole("link", { name: /see all new arrivals/i })).toHaveAttribute("href", "/shop");
    const deals = await screen.findByRole("region", { name: "Best deals" });
    const names = within(deals).getAllByRole("link").map((l) => l.textContent ?? "");
    expect(names.filter((n) => /Deal/.test(n)).map((n) => (n.includes("Big") ? "Big" : "Low"))).toEqual(["Big", "Low"]);
    expect(within(deals).queryByText("No Deal")).toBeNull();
  });

  it("shows_skeletons_while_loading", () => {
    get.mockReset();
    get.mockImplementation(() => new Promise(() => undefined));
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    expect(screen.getByRole("status", { name: "Loading categories" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading featured" })).toBeInTheDocument();
    expect(screen.getAllByTestId("skeleton-card").length).toBeGreaterThanOrEqual(4);
  });

  it("shows_visit_strip_with_call_and_map", async () => {
    setup();
    const s = screen.getByRole("region", { name: "Visit the shop" });
    expect(within(s).getByText(SHOP_ADDRESS)).toBeInTheDocument();
    expect(within(s).getByRole("link", { name: "Call" })).toHaveAttribute("href", `tel:${SHOP_PHONE}`);
    expect(within(s).getByRole("link", { name: "Map" })).toHaveAttribute("href");
    await screen.findByRole("link", { name: /Mobiles/ });
  });
});
