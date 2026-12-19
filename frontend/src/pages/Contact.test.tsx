import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Contact } from "./Contact";
import { SHOP_ADDRESS, SHOP_HOURS, SHOP_MAP_URL, SHOP_PHONE, SHOP_WHATSAPP } from "../shopConfig";

describe("Contact", () => {
  it("shows_address_hours_and_tel_and_whatsapp_links_from_config", () => {
    render(<Contact />);
    expect(screen.getByText(SHOP_ADDRESS)).toBeInTheDocument();
    expect(screen.getByText(SHOP_HOURS)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /call/i })).toHaveAttribute("href", `tel:${SHOP_PHONE}`);
    const wa = screen.getByRole("link", { name: /whatsapp/i });
    expect(wa).toHaveAttribute("href", `https://wa.me/${SHOP_WHATSAPP}`);
    expect(wa.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\d+$/);
    expect(screen.getByRole("link", { name: /map|directions/i })).toHaveAttribute("href", SHOP_MAP_URL);
  });
});
