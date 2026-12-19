import { describe, expect, it } from "vitest";
import { SHOP_MAP_URL, SHOP_ADDRESS, SHOP_NAME, SHOP_PHONE, SHOP_PHONE_DISPLAY, SHOP_WHATSAPP } from "./shopConfig";
import { resolveProfile, resetShopProfileCache, ShopProfileProvider, useShopProfile } from "./shopProfile";
import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { api } from "./api/client";

vi.mock("./api/client", async (orig) => ({ ...(await orig<typeof import("./api/client")>()), api: { get: vi.fn() } }));
const Name = () => <span data-testid="n">{useShopProfile().name}</span>;

describe("resolveProfile", () => {
  it("null_gives_shopConfig_values_and_no_owner", () => {
    const r = resolveProfile(null);
    expect([r.name, r.phone, r.phoneDisplay, r.whatsapp, r.address]).toEqual([SHOP_NAME, SHOP_PHONE, SHOP_PHONE_DISPLAY, SHOP_WHATSAPP, SHOP_ADDRESS]);
    expect(r.owner).toBeNull();
  });

  it("profile_values_win_and_phone_formats", () => {
    const r = resolveProfile({ shop_name: "X", phone: "9876543210", whatsapp: "9123456780", address: "A" });
    expect([r.name, r.phone, r.phoneDisplay, r.whatsapp, r.address]).toEqual(["X", "+919876543210", "+91 98765 43210", "919123456780", "A"]);
  });

  it("whatsapp_defaults_to_phone_and_bad_numbers_fall_back", () => {
    expect(resolveProfile({ phone: "9876543210" }).whatsapp).toBe("919876543210");
    expect(resolveProfile({ phone: "123" }).phone).toBe(SHOP_PHONE);
  });
});

describe("hardening", () => {
  it("unsafe_map_url_falls_back", () => {
    expect(resolveProfile({ map_url: "javascript:alert(1)" }).mapUrl).toBe(SHOP_MAP_URL);
    expect(resolveProfile({ map_url: "https://maps.example.com/x" }).mapUrl).toBe("https://maps.example.com/x");
  });

  it("failed_fetch_is_not_cached_so_next_mount_retries", async () => {
    resetShopProfileCache();
    vi.mocked(api.get).mockRejectedValueOnce(new Error("down"));
    const a = render(<ShopProfileProvider><Name /></ShopProfileProvider>);
    await act(async () => {});
    expect(screen.getByTestId("n")).toHaveTextContent(SHOP_NAME);
    a.unmount();
    vi.mocked(api.get).mockResolvedValueOnce({ shop_name: "Back Online" } as never);
    render(<ShopProfileProvider><Name /></ShopProfileProvider>);
    await act(async () => {});
    expect(screen.getByTestId("n")).toHaveTextContent("Back Online");
  });
});
