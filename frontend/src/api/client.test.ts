import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, setAccessToken, setAuthHandlers, setRefreshToken } from "./client";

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
});
