import { describe, expect, it } from "vitest";
import { SHOP_ADDRESS, SHOP_NAME, SHOP_PHONE, SHOP_PHONE_DISPLAY, SHOP_WHATSAPP } from "./shopConfig";
import { resolveProfile } from "./shopProfile";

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
