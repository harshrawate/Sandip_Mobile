import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { SHOP_PHONE } from "../shopConfig";
import { Navbar } from "./Navbar";

function Loc() {
  return <div data-testid="loc">{useLocation().pathname}</div>;
}
function Search() {
  return <div data-testid="search">{useLocation().search}</div>;
}
function Back() {
  const nav = useNavigate();
  return <button onClick={() => nav(-1)}>goback</button>;
}
const setup = (path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Navbar />
      <Loc />
      <Search />
      <Back />
    </MemoryRouter>,
  );
const desktop = () => within(screen.getByRole("navigation", { name: /main/i }));

describe("Navbar", () => {
  it("renders_four_links_in_order", () => {
    setup();
    const links = desktop().getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Home", "Shop", "About Us", "Contact Us"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/", "/shop", "/about", "/contact"]);
  });

  it("marks_current_route_active", () => {
    setup("/c/mobiles");
    expect(desktop().getByRole("link", { name: "Shop" })).toHaveAttribute("aria-current", "page");
    expect(desktop().getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });

  it("marks_home_active_only_on_exact_match", () => {
    setup("/about");
    expect(desktop().getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    expect(desktop().getByRole("link", { name: "About Us" })).toHaveAttribute("aria-current", "page");
  });

  it("mobile_menu_toggles_and_closes_on_navigate", async () => {
    const user = userEvent.setup();
    setup();
    const btn = screen.getByRole("button", { name: /menu/i });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    expect(btn).toHaveAttribute("aria-controls");
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    const menu = document.getElementById(btn.getAttribute("aria-controls")!)!;
    await user.click(within(menu).getByRole("link", { name: "Contact Us" }));
    expect(screen.getByTestId("loc")).toHaveTextContent("/contact");
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });

  it("escape_closes_open_menu_and_refocuses_button", async () => {
    const user = userEvent.setup();
    setup();
    const btn = screen.getByRole("button", { name: /menu/i });
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    const menu = document.getElementById("main-menu")!;
    within(menu).getByRole("link", { name: "Shop" }).focus();
    expect(btn).not.toHaveFocus();
    await user.keyboard("{Escape}");
    expect(btn).toHaveAttribute("aria-expanded", "false");
    expect(btn).toHaveFocus();
  });

  // Covers the pathname effect (history change), not the link onClick handler.
  it("closes_menu_on_pathname_change_via_history_back", async () => {
    const user = userEvent.setup();
    setup("/about");
    await user.click(desktop().getByRole("link", { name: "Shop" }));
    const btn = screen.getByRole("button", { name: /menu/i });
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("button", { name: "goback" }));
    expect(screen.getByTestId("loc")).toHaveTextContent("/about");
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });

  it("closes_menu_when_current_page_link_tapped", async () => {
    const user = userEvent.setup();
    setup("/about");
    const btn = screen.getByRole("button", { name: /menu/i });
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    await user.click(desktop().getByRole("link", { name: "About Us" }));
    expect(screen.getByTestId("loc")).toHaveTextContent("/about");
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });

  it("only_home_active_on_root", () => {
    setup("/");
    const active = desktop().getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page");
    expect(active.map((l) => l.textContent)).toEqual(["Home"]);
  });

  it.each(["/p/x", "/search"])("no_link_active_on_%s", (path) => {
    setup(path);
    const active = desktop().getAllByRole("link").filter((l) => l.hasAttribute("aria-current"));
    expect(active).toHaveLength(0);
  });

  it("search_submits_to_shop_with_query", async () => {
    const user = userEvent.setup();
    setup("/about");
    await user.type(screen.getByRole("searchbox", { name: /search products/i }), "iphone 15{Enter}");
    expect(screen.getByTestId("loc")).toHaveTextContent("/shop");
    expect(screen.getByTestId("search")).toHaveTextContent("?q=iphone%2015");
  });

  it("empty_search_does_not_add_query", async () => {
    const user = userEvent.setup();
    setup("/about");
    await user.type(screen.getByRole("searchbox"), "   {Enter}");
    expect(screen.getByTestId("loc")).toHaveTextContent("/shop");
    expect(screen.getByTestId("search")).toBeEmptyDOMElement();
  });

  it("has_call_link_from_profile", () => {
    setup();
    expect(screen.getByRole("link", { name: /call us/i })).toHaveAttribute("href", `tel:${SHOP_PHONE}`);
  });
});
