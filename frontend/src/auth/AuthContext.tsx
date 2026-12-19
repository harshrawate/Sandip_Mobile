import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, getRefreshToken, setAccessToken, setAuthHandlers, setRefreshToken, type Tokens } from "../api/client";

export type Role = "admin" | "employee" | "user";
export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  is_active: boolean;
}
export interface AuthValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  /** True when restoring the session failed for a non-auth reason (offline, server down). */
  restoreFailed?: boolean;
  retry?: () => void;
}

export const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !!getRefreshToken());

  const logout = useCallback(() => {
    setAccessToken(null);
    setRefreshToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setAuthHandlers({ onLogout: logout, onTokens: (t: Tokens) => setUser(t.user as User) });
    return () => setAuthHandlers({});
  }, [logout]);

  const [restoreFailed, setRestoreFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setRestoreFailed(false);
    setLoading(true);
    setAttempt((n) => n + 1);
  }, []);

  // Restore session from the stored refresh token on first load.
  useEffect(() => {
    const rt = getRefreshToken();
    if (!rt) return;
    api
      .post<Tokens>("/api/auth/refresh", { refresh_token: rt })
      .then((t) => {
        setAccessToken(t.access_token);
        setRefreshToken(t.refresh_token);
        setUser(t.user as User);
      })
      .catch((e) => {
        // Only a rejected token ends the session. Offline, 429 or 5xx keeps the refresh token for a retry.
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) logout();
        else setRestoreFailed(true);
      })
      .finally(() => setLoading(false));
  }, [logout, attempt]);

  const login = useCallback(async (email: string, password: string) => {
    const t = await api.post<Tokens>("/api/auth/login", { email, password });
    setAccessToken(t.access_token);
    setRefreshToken(t.refresh_token);
    setUser(t.user as User);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout, restoreFailed, retry }),
    [user, loading, login, logout, restoreFailed, retry],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
