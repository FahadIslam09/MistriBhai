import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, UserPlus } from "lucide-react";
import type { UserProfileDto } from "@mistribhai/shared";
import { FormField } from "../components/FormField";
import { getSafeRedirect, useAuth } from "../context/AuthContext";
import { bn } from "../i18n/bn";
import { ApiError, apiFetch } from "../lib/api";

export function RegisterPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirect = getSafeRedirect(location.search, "/");
  const redirectQuery =
    redirect !== "/" ? `?redirect=${encodeURIComponent(redirect)}` : "";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError("");
    setFieldErrors({});

    try {
      const res = await apiFetch<{
        user: UserProfileDto;
        requiresEmailVerification: boolean;
        resendCooldownSeconds: number;
      }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, phone, password }),
      });

      setUser(res.user);
      navigate(`/verify-email${redirectQuery}`, {
        replace: true,
        state: {
          email: res.user.email,
          cooldown: res.resendCooldownSeconds ?? 60,
        },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setFormError(bn.common.networkError);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
          {bn.auth.registerTitle}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
          {bn.auth.registerSubtitle}
        </p>

        {formError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--danger-tint)] p-3 text-sm font-medium text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <FormField
            id="register-name"
            label={bn.auth.nameLabel}
            placeholder={bn.auth.namePlaceholder}
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
          />

          <FormField
            id="register-email"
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
            id="register-phone"
            label={bn.auth.phoneLabel}
            type="tel"
            inputMode="tel"
            placeholder={bn.auth.phonePlaceholder}
            hint={bn.auth.phoneHint}
            autoComplete="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={fieldErrors.phone}
          />

          <FormField
            id="register-password"
            label={bn.auth.passwordLabel}
            type="password"
            hint={bn.auth.passwordHint}
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
          />

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 py-3 text-base font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            <UserPlus className="h-5 w-5" aria-hidden="true" />
            <span>
              {submitting ? bn.auth.registering : bn.auth.registerButton}
            </span>
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[var(--ink-muted)]">
          {bn.auth.alreadyHaveAccount}{" "}
          <Link
            to={`/login${redirectQuery}`}
            className="font-semibold text-[var(--brand-primary)] underline-offset-2 hover:underline"
          >
            {bn.nav.login}
          </Link>
        </p>
      </div>
    </div>
  );
}
