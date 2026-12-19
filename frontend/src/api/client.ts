export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface Tokens {
  access_token: string;
  refresh_token: string;
  user: unknown;
}

const REFRESH_KEY = "refresh_token";

let accessToken: string | null = null;
let onLogout: (() => void) | null = null;
let onTokens: ((t: Tokens) => void) | null = null;
let refreshing: Promise<boolean> | null = null;

export function setAccessToken(t: string | null) {
  accessToken = t;
}
export function getAccessToken() {
  return accessToken;
}
export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY);
}
export function setRefreshToken(t: string | null) {
  if (t) localStorage.setItem(REFRESH_KEY, t);
  else localStorage.removeItem(REFRESH_KEY);
}
export function setAuthHandlers(h: { onLogout?: (() => void) | null; onTokens?: ((t: Tokens) => void) | null }) {
  onLogout = h.onLogout ?? null;
  onTokens = h.onTokens ?? null;
}

async function doRefresh(): Promise<boolean> {
  const rt = getRefreshToken();
  if (!rt) return false;
  try {
    const res = await fetch("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: rt }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as Tokens;
    setAccessToken(data.access_token);
    setRefreshToken(data.refresh_token);
    onTokens?.(data);
    return true;
  } catch {
    return false;
  }
}

// Clears tokens and notifies once; later calls are no-ops until new tokens are set.
function logoutOnce() {
  if (accessToken === null && getRefreshToken() === null) return;
  setAccessToken(null);
  setRefreshToken(null);
  onLogout?.();
}

function refreshOnce(): Promise<boolean> {
  refreshing ??= doRefresh()
    .then((ok) => {
      if (!ok) logoutOnce();
      return ok;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

function send(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  return fetch(path, { method, headers, body: payload });
}

async function requestRaw(method: string, path: string, body?: unknown): Promise<Response> {
  let res = await send(method, path, body);
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    if (await refreshOnce()) {
      res = await send(method, path, body);
    }
    if (res.status === 401) logoutOnce();
  }
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const d = await res.json();
      if (typeof d?.detail === "string") msg = d.detail;
      else if (Array.isArray(d?.detail)) {
        // FastAPI validation errors: [{ loc: [...], msg: "..." }]
        msg = d.detail
          .map((x: { loc?: unknown[]; msg?: string }) => {
            const where = (x.loc ?? []).filter((p) => p !== "body").join(" > ");
            return where ? `${where}: ${x.msg}` : String(x.msg);
          })
          .join("; ");
      }
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, msg);
  }
  return res;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await requestRaw(method, path, body);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** GET a paginated endpoint: the body plus the whole filtered count from the X-Total-Count header. */
async function getWithTotal<T>(path: string): Promise<{ data: T; total: number }> {
  const res = await requestRaw("GET", path);
  const data = (await res.json()) as T;
  const header = res.headers.get("X-Total-Count");
  const n = Number(header);
  if (header !== null && header !== "" && Number.isFinite(n)) return { data, total: n };
  // Header missing (proxy stripped it): assume one more row exists when the page came back full, so
  // "Load more" stays available instead of showing "of 0".
  const rows = Array.isArray(data) ? data : (data as { entries?: unknown[] } | null)?.entries;
  const len = Array.isArray(rows) ? rows.length : 0;
  const limit = Number(/[?&]limit=(\d+)/.exec(path)?.[1] ?? 0);
  const offset = Number(/[?&]offset=(\d+)/.exec(path)?.[1] ?? 0);
  return { data, total: offset + len + (limit > 0 && len >= limit ? 1 : 0) };
}

/** Fetch a binary response (e.g. a PDF) with the auth header, refreshing the token once on 401. */
async function getBlob(path: string): Promise<Blob> {
  let res = await send("GET", path);
  if (res.status === 401 && (await refreshOnce())) res = await send("GET", path);
  if (res.status === 401) logoutOnce();
  if (!res.ok) throw new ApiError(res.status, res.statusText || "Download failed");
  return res.blob();
}

export const api = {
  getBlob,
  get: <T>(path: string) => request<T>("GET", path),
  getWithTotal,
  getPage: async <T>(path: string): Promise<{ items: T[]; total: number }> => {
    const { data, total } = await getWithTotal<T[]>(path);
    return { items: data, total };
  },
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
};
