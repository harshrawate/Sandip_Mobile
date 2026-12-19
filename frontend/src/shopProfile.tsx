import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api/client";
import {
  ABOUT_TEXT,
  SHOP_ADDRESS,
  SHOP_HOURS,
  SHOP_MAP_URL,
  SHOP_NAME,
  SHOP_PHONE,
  SHOP_PHONE_DISPLAY,
  SHOP_WHATSAPP,
} from "./shopConfig";

/** Public shape of GET /api/shop-profile. */
export interface ShopProfileData {
  shop_name: string;
  tagline: string;
  phone: string;
  whatsapp: string;
  address: string;
  hours: string;
  map_url: string;
  about_text: string;
  owner_name: string;
  owner_role: string;
  owner_message: string;
  owner_photo_url: string | null;
}

export interface Owner {
  name: string;
  role: string;
  message: string;
  photoUrl: string | null;
}

/** Ready-to-use values: profile fields when set, src/shopConfig.ts otherwise. */
export interface ShopDetails {
  name: string;
  tagline: string;
  phone: string; // tel: format
  phoneDisplay: string;
  whatsapp: string; // digits for wa.me
  address: string;
  hours: string;
  mapUrl: string;
  aboutText: string;
  owner: Owner | null;
}

const SAFE_URL = /^https?:\/\//i;
const TEN = /^[6-9]\d{9}$/;

export function resolveProfile(p: Partial<ShopProfileData> | null): ShopDetails {
  const phone = p?.phone && TEN.test(p.phone) ? p.phone : "";
  const wa = p?.whatsapp && TEN.test(p.whatsapp) ? p.whatsapp : phone;
  const name = p?.owner_name?.trim();
  return {
    name: p?.shop_name || SHOP_NAME,
    tagline: p?.tagline || "",
    phone: phone ? `+91${phone}` : SHOP_PHONE,
    phoneDisplay: phone ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : SHOP_PHONE_DISPLAY,
    whatsapp: wa ? `91${wa}` : SHOP_WHATSAPP,
    address: p?.address || SHOP_ADDRESS,
    hours: p?.hours || SHOP_HOURS,
    mapUrl: SAFE_URL.test(p?.map_url ?? "") ? p!.map_url! : SHOP_MAP_URL,
    aboutText: p?.about_text || ABOUT_TEXT,
    owner: name
      ? { name, role: p?.owner_role || "Owner", message: p?.owner_message ?? "", photoUrl: p?.owner_photo_url ?? null }
      : null,
  };
}

interface Value extends ShopDetails {
  /** Fetch the profile again (after an admin saves). */
  refresh: () => Promise<void>;
}

const Ctx = createContext<Value>({ ...resolveProfile(null), refresh: async () => {} });

// One fetch per page load, shared by every provider and re-used on remount.
let cached: Promise<ShopProfileData | null> | null = null;
const load = () =>
  (cached ??= api.get<ShopProfileData>("/api/shop-profile").catch(() => {
    cached = null; // a failed fetch is not cached: the next mount retries
    return null;
  }));

/** Test helper: forget the in-memory cache. */
export function resetShopProfileCache() {
  cached = null;
}

export function ShopProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<ShopProfileData | null>(null);

  useEffect(() => {
    let live = true;
    load().then((p) => live && setProfile(p));
    return () => {
      live = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    cached = null;
    setProfile(await load());
  }, []);

  const value = useMemo(() => ({ ...resolveProfile(profile), refresh }), [profile, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useShopProfile = () => useContext(Ctx);
