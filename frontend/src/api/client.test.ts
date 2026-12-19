import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, getAccessToken, setAccessToken, setAuthHandlers, setRefreshToken } from "./client";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("api client", () => {
  beforeEach(() => {
    setAccessToken("old");
    setRefreshToken("r1");
    setAuthHandlers({});
    vi.restoreAllMocks();
  });

  it("refreshes_once_on_401_then_retries", async () => {
    const f = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json(401, { detail: "x" }))
      .mockResolvedValueOnce(json(200, { access_token: "new", refresh_token: "r2", user: {} }))
      .mockResolvedValueOnce(json(200, { ok: 1 }));
    expect(await api.get<{ ok: number }>("/api/thing")).toEqual({ ok: 1 });
    expect(f).toHaveBeenCalledTimes(3);
    expect((f.mock.calls[2][1] as RequestInit).headers).toMatchObject({ Authorization: "Bearer new" });
    expect(localStorage.getItem("refresh_token")).toBe("r2");
  });

  it("logs_out_when_refresh_fails", async () => {
    const out = vi.fn();
    setAuthHandlers({ onLogout: out });
    const f = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json(401, { detail: "x" }))
      .mockResolvedValueOnce(json(401, { detail: "bad" }));
    await expect(api.get("/api/thing")).rejects.toMatchObject({ status: 401 });
    expect(f).toHaveBeenCalledTimes(2);
    expect(out).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("refresh_token")).toBeNull();
  });

  it("logs_out_once_when_retry_after_successful_refresh_still_401", async () => {
    const out = vi.fn();
    setAuthHandlers({ onLogout: out });
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      String(url).includes("/api/auth/refresh")
        ? json(200, { access_token: "new", refresh_token: "r2", user: {} })
        : json(401, { detail: "x" }),
    );
    await expect(api.get("/api/a")).rejects.toMatchObject({ status: 401 });
    expect(out).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("refresh_token")).toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it("concurrent_401s_share_one_refresh_and_one_logout", async () => {
    const out = vi.fn();
    setAuthHandlers({ onLogout: out });
    const f = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      String(url).includes("/api/auth/refresh") ? json(401, { detail: "bad" }) : json(401, { detail: "x" }),
    );
    const results = await Promise.allSettled([api.get("/api/a"), api.get("/api/b"), api.get("/api/c")]);
    expect(results.every((r) => r.status === "rejected")).toBe(true);
    const refreshCalls = f.mock.calls.filter((c) => String(c[0]).includes("/api/auth/refresh"));
    expect(refreshCalls).toHaveLength(1);
    expect(out).toHaveBeenCalledTimes(1);
  });

  it("getPage_returns_items_and_total_from_header", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify([{ id: 1 }]), { status: 200, headers: { "X-Total-Count": "42" } }),
    );
    expect(await api.getPage<{ id: number }>("/api/x?limit=1")).toEqual({ items: [{ id: 1 }], total: 42 });
  });

  it("getPage_falls_back_to_length_without_header", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(json(200, [{ id: 1 }, { id: 2 }]));
    expect((await api.getPage("/api/x")).total).toBe(2);
  });

  it("getWithTotal_keeps_object_body", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ entries: [] }), { status: 200, headers: { "X-Total-Count": "7" } }),
    );
    expect(await api.getWithTotal<{ entries: unknown[] }>("/api/r")).toEqual({ data: { entries: [] }, total: 7 });
  });

  it("missing_header_on_full_page_keeps_load_more_possible", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(json(200, [{ id: 3 }, { id: 4 }]));
    expect((await api.getPage("/api/x?limit=2&offset=2")).total).toBe(5);
  });

  it("missing_header_on_stock_report_uses_entries", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(json(200, { entries: [{ id: 1 }] }));
    expect((await api.getWithTotal("/api/r?limit=20&offset=0")).total).toBe(1);
  });
});
