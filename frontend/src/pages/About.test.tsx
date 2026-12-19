import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { ABOUT_TEXT, SHOP_NAME, SHOP_PHONE, SHOP_WHATSAPP } from "../shopConfig";
import { resetShopProfileCache, ShopProfileProvider, type ShopProfileData } from "../shopProfile";
import { About } from "./About";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn() },
}));

const empty: ShopProfileData = {
  shop_name: "", tagline: "", phone: "", whatsapp: "", address: "", hours: "", map_url: "", about_text: "",
  owner_name: "", owner_role: "Owner", owner_message: "", owner_photo_url: null,
};

async function show(profile: Partial<ShopProfileData> | Error) {
  if (profile instanceof Error) vi.mocked(api.get).mockRejectedValue(profile);
  else vi.mocked(api.get).mockResolvedValue({ ...empty, ...profile } as never);
  render(<MemoryRouter><ShopProfileProvider><About /></ShopProfileProvider></MemoryRouter>);
  await act(async () => {});
}

beforeEach(() => {
  vi.resetAllMocks();
  resetShopProfileCache();
});

describe("About owner card", () => {
  it("shows_owner_with_photo_and_contact_buttons", async () => {
    await show({ owner_name: "Demo Owner", owner_role: "Founder", owner_message: "Welcome!", owner_photo_url: "/uploads/o.webp", phone: "9876543210", whatsapp: "9876543211" });
    expect(screen.getByRole("heading", { name: "Demo Owner" })).toBeInTheDocument();
    expect(screen.getByText("Founder")).toBeInTheDocument();
    expect(screen.getByText("Welcome!")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Demo Owner" })).toHaveAttribute("src", "/uploads/o.webp");
    expect(screen.getByRole("link", { name: "Call Demo Owner" })).toHaveAttribute("href", "tel:+919876543210");
    expect(screen.getByRole("link", { name: "WhatsApp Demo Owner" })).toHaveAttribute("href", "https://wa.me/919876543211");
    expect(screen.getByRole("link", { name: "Call Demo Owner" }).className.split(" ")).toContain("tap");
  });

  it("owner_card_is_big_and_below_about_text_with_large_photo_and_buttons", async () => {
    await show({ owner_name: "Demo Owner", owner_message: "Hello", owner_photo_url: "/uploads/o.webp" });
    const card = screen.getByTestId("owner-card");
    expect(card.parentElement!.previousElementSibling).toBe(screen.getByRole("region", { name: "About us" }));
    expect(card.previousElementSibling).toBe(screen.getByRole("heading", { name: "Meet the Owner" }));
    expect(card.className).toContain("md:grid-cols-");
    expect(screen.getByRole("img", { name: "Demo Owner" }).className).toContain("aspect-[4/5]");
    expect(screen.getByRole("img", { name: "Demo Owner" }).parentElement!.className).toContain("max-w-[320px]");
    expect(screen.getByRole("heading", { name: "Demo Owner" }).className).toContain("text-2xl");
    expect(screen.getByRole("link", { name: "Call Demo Owner" }).className).toContain("min-h-[52px]");
  });

  it("falls_back_to_initials_without_photo", async () => {
    await show({ owner_name: "Demo Owner" });
    expect(screen.getByTestId("owner-initials")).toHaveTextContent("DO");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("hides_card_and_title_when_no_owner_configured", async () => {
    await show({});
    expect(screen.queryByRole("heading", { name: "Meet the Owner" })).toBeNull();
    expect(screen.queryByTestId("owner-card")).toBeNull();
  });

  it("uses_shop_config_when_profile_empty_and_owner_buttons_use_fallback_numbers", async () => {
    await show({ owner_name: "Demo Owner" });
    expect(screen.getByRole("heading", { name: `About ${SHOP_NAME}` })).toBeInTheDocument();
    expect(screen.getByText(ABOUT_TEXT)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Call Demo Owner" })).toHaveAttribute("href", `tel:${SHOP_PHONE}`);
    expect(screen.getByRole("link", { name: "WhatsApp Demo Owner" })).toHaveAttribute("href", `https://wa.me/${SHOP_WHATSAPP}`);
  });

  it("uses_profile_name_and_about_text_when_set", async () => {
    await show({ shop_name: "Real Shop", about_text: "We are real." });
    expect(screen.getByRole("heading", { name: "About Real Shop" })).toBeInTheDocument();
    expect(screen.getByText("We are real.")).toBeInTheDocument();
  });

  it("falls_back_to_shop_config_when_fetch_fails", async () => {
    await show(new Error("down"));
    expect(screen.getByRole("heading", { name: `About ${SHOP_NAME}` })).toBeInTheDocument();
    expect(screen.queryByTestId("owner-card")).toBeNull();
  });
});

describe("ShopProfileProvider", () => {
  it("fetches_once_across_mounts", async () => {
    vi.mocked(api.get).mockResolvedValue({ ...empty } as never);
    const ui = <MemoryRouter><ShopProfileProvider><About /></ShopProfileProvider></MemoryRouter>;
    const a = render(ui);
    await act(async () => {});
    a.unmount();
    render(ui);
    await act(async () => {});
    expect(api.get).toHaveBeenCalledTimes(1);
  });
});
