import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, getRefreshToken, setAccessToken, setAuthHandlers, setRefreshToken, type Tokens } from "../api/client";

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
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const t = await api.post<Tokens>("/api/auth/login", { email, password });
    setAccessToken(t.access_token);
    setRefreshToken(t.refresh_token);
    setUser(t.user as User);
  }, []);

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
