import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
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
const setup = (featured: unknown[] = []) => {
  get.mockReset();
  get.mockImplementation(async (p: string) => (p.startsWith("/api/categories") ? cats : featured));
  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  );
};
beforeEach(() => undefined);

describe("Home", () => {
  it("renders_hero_and_category_tiles", async () => {
    setup();
    expect(screen.getByRole("link", { name: "Browse shop" })).toHaveAttribute("href", "/shop");
    expect(screen.getByRole("link", { name: "Book shop visit" })).toHaveAttribute("href", "/contact");
    expect(screen.getByText(/see them in person/i)).toBeInTheDocument();
    const tile = await screen.findByRole("link", { name: /Mobiles/ });
    expect(tile).toHaveAttribute("href", "/c/mobiles");
    expect(tile.textContent).toContain("📱");
    expect((await screen.findByRole("link", { name: /Accessories/ })).textContent).toContain("🎧");
    expect((await screen.findByRole("link", { name: /Home Appliances/ })).textContent).toContain("🧺");
  });

  it("shows_friendly_empty_state_when_no_featured_products", async () => {
    setup([]);
    await waitFor(() => expect(screen.getByText("No featured products right now.")).toBeInTheDocument());
  });
});
