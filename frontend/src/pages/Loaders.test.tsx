import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Bookings } from "../admin/Bookings";
import { Customers } from "../admin/Customers";
import { Dashboard } from "../admin/Dashboard";
import { Employees } from "../admin/Employees";
import { Products } from "../admin/Products";
import { Stock } from "../admin/Stock";
import { AuthContext } from "../auth/AuthContext";
import { Category } from "./Category";
import { Home } from "./Home";
import { Product } from "./Product";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: {
    get: vi.fn(() => new Promise(() => {})),
    getPage: vi.fn(() => new Promise(() => {})),
    getWithTotal: vi.fn(() => new Promise(() => {})),
    post: vi.fn(() => new Promise(() => {})),
    patch: vi.fn(() => new Promise(() => {})),
    del: vi.fn(() => new Promise(() => {})),
  },
}));

const auth = {
  user: { id: 1, name: "Boss", email: "b@x.com", role: "admin" as const, is_active: true },
  loading: false,
  login: async () => {},
  logout: () => {},
};

const pages: [string, () => ReactElement][] = [
  ["Home", () => <Home />],
  ["Category", () => (
    <Routes><Route path="/c/:categorySlug" element={<Category />} /></Routes>
  )],
  ["Product", () => (
    <Routes><Route path="/c/:slug" element={<Product />} /></Routes>
  )],
  ["Dashboard", () => <Dashboard />],
  ["Products", () => <Products />],
  ["Bookings", () => <Bookings />],
  ["Employees", () => <Employees />],
  ["Customers", () => <Customers />],
  ["Stock", () => <Stock />],
];

describe("Pages", () => {
  it.each(pages)("each_data_page_shows_loader_while_fetching: %s", (_name, ui) => {
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={["/c/mobiles"]}>{ui()}</MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
  });
});
