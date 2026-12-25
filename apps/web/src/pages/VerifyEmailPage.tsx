import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, MailCheck, RefreshCw } from "lucide-react";
import { toBanglaDigits, type UserProfileDto } from "@mistribhai/shared";
import { FormField } from "../components/FormField";
import { getSafeRedirect, useAuth } from "../context/AuthContext";
import { bn } from "../i18n/bn";
import { ApiError, apiFetch } from "../lib/api";

interface LocationState {
  email?: string;
  cooldown?: number;
}

export function VerifyEmailPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as LocationState;
  const redirect = getSafeRedirect(location.search, "/");

  const [email, setEmail] = useState(user?.email ?? state.email ?? "");
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState<number>(state.cooldown ?? 0);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const [showCorrectEmail, setShowCorrectEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [correcting, setCorrecting] = useState(false);
  const [correctEmailError, setCorrectEmailError] = useState("");

  useEffect(() => {
    if (user?.email) {
      setEmail(user.email);
    }
    if (user?.emailVerified) {
      navigate(redirect, { replace: true });
    }
  }, [user, navigate, redirect]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setInfo("");

    try {
      const res = await apiFetch<{ user: UserProfileDto }>(
        "/api/auth/verify-email",
        {
          method: "POST",
          body: JSON.stringify({
            email: email || undefined,
            code,
          }),
        }
      );
      setUser(res.user);
      navigate(redirect, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : bn.common.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setError("");
    setInfo("");
    try {
      const res = await apiFetch<{ ok: boolean; resendCooldownSeconds: number }>(
        "/api/auth/resend-email-code",
        {
          method: "POST",
          body: JSON.stringify({ email: email || undefined }),
        }
      );
      setCooldown(res.resendCooldownSeconds ?? 60);
      setInfo(bn.auth.resendSuccess);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : bn.common.networkError);
    } finally {
      setResending(false);
    }
  }

  async function handleCorrectEmail(e: FormEvent) {
    e.preventDefault();
    setCorrecting(true);
    setCorrectEmailError("");
    setError("");
    setInfo("");
    try {
      const res = await apiFetch<{
        user: UserProfileDto;
        message: string;
        resendCooldownSeconds: number;
      }>("/api/auth/correct-email", {
        method: "POST",
        body: JSON.stringify({ email: newEmail }),
      });
      setUser(res.user);
      setEmail(res.user.email);
      setNewEmail("");
      setShowCorrectEmail(false);
      setCooldown(res.resendCooldownSeconds ?? 60);
      setInfo(res.message);
    } catch (err) {
      setCorrectEmailError(
        err instanceof ApiError ? err.message : bn.common.networkError
      );
    } finally {
      setCorrecting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-tint)] text-[var(--brand-primary)]">
          <MailCheck className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="mt-4 text-2xl font-bold text-[var(--ink-primary)]">
          {bn.auth.verifyEmailTitle}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
          {bn.auth.verifyEmailSubtitle}
        </p>

        {email && (
          <p className="mt-2 text-sm font-medium text-[var(--ink-primary)]">
            {bn.auth.verifyEmailSentTo}{" "}
            <span className="font-semibold text-[var(--brand-primary)]">
              {email}
            </span>
          </p>
        )}

        {info && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-[var(--brand-tint)] p-3 text-sm font-medium text-[var(--brand-primary)]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{info}</span>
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

        <form onSubmit={handleVerify} className="mt-5 space-y-4" noValidate>
          {!user && (
            <FormField
              id="verify-email-input"
              label={bn.auth.emailLabel}
              type="email"
              placeholder={bn.auth.emailPlaceholder}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}

          <FormField
            id="verify-code"
            label={bn.auth.codeLabel}
            inputMode="numeric"
            placeholder={bn.auth.codePlaceholder}
            maxLength={6}
            required
            className="tabular-nums text-center text-2xl font-bold tracking-[0.3em]"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 py-3 text-base font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            <MailCheck className="h-5 w-5" aria-hidden="true" />
            <span>{submitting ? bn.auth.verifying : bn.auth.verifyButton}</span>
          </button>
        </form>

        <div className="mt-5 space-y-3 border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            disabled={resending || cooldown > 0}
            onClick={() => void handleResend()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-white px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${resending ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>
              {cooldown > 0
                ? bn.auth.resendWait(toBanglaDigits(cooldown))
                : bn.auth.resendCode}
            </span>
          </button>

          {user && !user.emailVerified && (
            <div>
              <button
                type="button"
                onClick={() => setShowCorrectEmail((v) => !v)}
                className="w-full py-1 text-center text-sm font-medium text-[var(--brand-primary)] hover:underline"
              >
                {bn.auth.wrongEmailToggle}
              </button>

              {showCorrectEmail && (
                <form
                  onSubmit={handleCorrectEmail}
                  className="mt-3 space-y-3 rounded-lg bg-[var(--bg-canvas)] p-3.5"
                >
                  <FormField
                    id="correct-email"
                    label={bn.auth.correctEmailLabel}
                    type="email"
                    placeholder={bn.auth.emailPlaceholder}
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    error={correctEmailError}
                  />
                  <button
                    type="submit"
                    disabled={correcting}
                    className="min-h-[44px] w-full rounded-lg bg-[var(--ink-primary)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
                  >
                    {correcting
                      ? bn.common.saving
                      : bn.auth.correctEmailButton}
                  </button>
                </form>
              )}
            </div>
          )}

          {!user && (
            <p className="text-center text-sm">
              <Link
                to="/login"
                className="font-semibold text-[var(--brand-primary)] hover:underline"
              >
                {bn.auth.backToLogin}
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
