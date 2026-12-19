import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Footer } from "./Footer";
import { SHOP_ADDRESS, SHOP_HOURS, SHOP_MAP_URL, SHOP_NAME, SHOP_PHONE, SHOP_WHATSAPP } from "../shopConfig";

const setup = () =>
  render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>,
  );

describe("Footer", () => {
  it("shows_address_hours_and_contact_links_from_config", () => {
    setup();
    const f = within(screen.getByRole("contentinfo"));
    expect(f.getByText(SHOP_NAME)).toBeInTheDocument();
    expect(f.getByText(SHOP_ADDRESS)).toBeInTheDocument();
    expect(f.getByText(SHOP_HOURS)).toBeInTheDocument();
    expect(f.getByRole("link", { name: /call/i })).toHaveAttribute("href", `tel:${SHOP_PHONE}`);
    expect(f.getByRole("link", { name: /whatsapp/i }).getAttribute("href")).toContain(`https://wa.me/${SHOP_WHATSAPP}`);
    expect(f.getByRole("link", { name: /directions/i })).toHaveAttribute("href", SHOP_MAP_URL);
  });

  it("lists_four_nav_links", () => {
    setup();
    const nav = within(screen.getByRole("navigation", { name: /footer/i }));
    const links = nav.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Home", "Shop", "About Us", "Contact Us"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/", "/shop", "/about", "/contact"]);
  });
});
