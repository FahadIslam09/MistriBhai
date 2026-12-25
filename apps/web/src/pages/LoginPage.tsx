import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, LogIn } from "lucide-react";
import type { UserProfileDto } from "@mistribhai/shared";
import { FormField } from "../components/FormField";
import { getSafeRedirect, useAuth } from "../context/AuthContext";
import { bn } from "../i18n/bn";
import { ApiError, apiFetch } from "../lib/api";

interface LoginLocationState {
  notice?: string;
}

export function LoginPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as LoginLocationState;
  const redirect = getSafeRedirect(location.search, "/");
  const redirectQuery =
    redirect !== "/" ? `?redirect=${encodeURIComponent(redirect)}` : "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      const res = await apiFetch<{
        user: UserProfileDto;
        requiresEmailVerification: boolean;
      }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      setUser(res.user);

      if (res.requiresEmailVerification) {
        navigate(`/verify-email${redirectQuery}`, {
          replace: true,
          state: { email: res.user.email },
        });
        return;
      }

      navigate(redirect, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError(bn.common.networkError);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
          {bn.auth.loginTitle}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
          {bn.auth.loginSubtitle}
        </p>

        {state.notice && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-[var(--brand-tint)] p-3 text-sm font-medium text-[var(--brand-primary)]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{state.notice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--danger-tint)] p-3 text-sm font-medium text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <FormField
            id="login-email"
            label={bn.auth.emailLabel}
            type="email"
            placeholder={bn.auth.emailPlaceholder}
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
          />

          <FormField
            id="login-password"
            label={bn.auth.passwordLabel}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
          />

          <div className="text-right">
            <Link
              to="/forgot-password"
              className="text-sm font-medium text-[var(--brand-primary)] hover:underline"
            >
              {bn.auth.forgotPasswordLink}
            </Link>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 py-3 text-base font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            <LogIn className="h-5 w-5" aria-hidden="true" />
            <span>{submitting ? bn.auth.loggingIn : bn.auth.loginButton}</span>
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[var(--ink-muted)]">
          {bn.auth.noAccountYet}{" "}
          <Link
            to={`/register${redirectQuery}`}
            className="font-semibold text-[var(--brand-primary)] underline-offset-2 hover:underline"
          >
            {bn.nav.register}
          </Link>
        </p>
      </div>
    </div>
  );
}
