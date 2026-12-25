import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Navigate, useLocation } from "react-router-dom";
import type { UserProfileDto } from "@mistribhai/shared";
import { RefreshCw } from "lucide-react";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

interface AuthContextValue {
  user: UserProfileDto | null;
  loading: boolean;
  setUser: (user: UserProfileDto | null) => void;
  refreshUser: () => Promise<UserProfileDto | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfileDto | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: UserProfileDto | null }>("/api/auth/me");
      setUser(res.user);
      return res.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, setUser, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const redirectTo = encodeURIComponent(location.pathname + location.search);

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-base text-[var(--ink-muted)]">
        <RefreshCw className="h-5 w-5 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
        <span>{bn.common.loading}</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={`/login?redirect=${redirectTo}`} replace />;
  }

  if (!user.emailVerified) {
    return <Navigate to={`/verify-email?redirect=${redirectTo}`} replace />;
  }

  return <>{children}</>;
}

export function getSafeRedirect(search: string, fallback = "/"): string {
  const params = new URLSearchParams(search);
  const raw = params.get("redirect");
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return fallback;
  }
  return raw;
}
