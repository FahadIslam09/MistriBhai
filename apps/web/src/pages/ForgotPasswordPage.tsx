import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, KeyRound, Send } from "lucide-react";
import { FormField } from "../components/FormField";
import { bn } from "../i18n/bn";
import { ApiError, apiFetch } from "../lib/api";

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [info, setInfo] = useState("");

  async function handleRequestCode(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setFieldErrors({});
    setInfo("");

    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: JSON.stringify({ email }),
        }
      );
      setInfo(res.message);
      setStep("reset");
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

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        "/api/auth/reset-password",
        {
          method: "POST",
          body: JSON.stringify({ email, code, newPassword }),
        }
      );
      navigate("/login", { replace: true, state: { notice: res.message } });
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
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-tint)] text-[var(--brand-primary)]">
          <KeyRound className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="mt-4 text-2xl font-bold text-[var(--ink-primary)]">
          {step === "request" ? bn.auth.forgotTitle : bn.auth.resetPasswordTitle}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
          {bn.auth.forgotSubtitle}
        </p>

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

        {step === "request" ? (
          <form onSubmit={handleRequestCode} className="mt-5 space-y-4" noValidate>
            <FormField
              id="forgot-email"
              label={bn.auth.emailLabel}
              type="email"
              placeholder={bn.auth.emailPlaceholder}
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />
            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 py-3 text-base font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <Send className="h-5 w-5" aria-hidden="true" />
              <span>
                {submitting ? bn.auth.sendingCode : bn.auth.sendResetCode}
              </span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="mt-5 space-y-4" noValidate>
            <FormField
              id="reset-email"
              label={bn.auth.emailLabel}
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />

            <FormField
              id="reset-code"
              label={bn.auth.codeLabel}
              inputMode="numeric"
              placeholder={bn.auth.codePlaceholder}
              maxLength={6}
              required
              className="tabular-nums text-center text-2xl font-bold tracking-[0.3em]"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              error={fieldErrors.code}
            />

            <FormField
              id="reset-new-password"
              label={bn.auth.newPasswordLabel}
              type="password"
              hint={bn.auth.passwordHint}
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              error={fieldErrors.newPassword}
            />

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 py-3 text-base font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <KeyRound className="h-5 w-5" aria-hidden="true" />
              <span>
                {submitting
                  ? bn.auth.resetting
                  : bn.auth.resetPasswordButton}
              </span>
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm">
          <Link
            to="/login"
            className="font-semibold text-[var(--brand-primary)] hover:underline"
          >
            {bn.auth.backToLogin}
          </Link>
        </p>
      </div>
    </div>
  );
}
