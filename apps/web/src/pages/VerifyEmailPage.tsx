import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { MailCheck, RefreshCw } from "lucide-react";
import { toBanglaDigits, type UserProfileDto } from "@mistribhai/shared";
import { Button, Field, Notice, Plate, TextLink } from "../components/ui";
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
    <div className="sb-container-narrow sb-stack-plates">
      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">{bn.auth.verifyEmailTitle}</h1>
        <p className="sb-soft">{bn.auth.verifyEmailSubtitle}</p>
        {email && (
          <p>
            {bn.auth.verifyEmailSentTo} <strong>{email}</strong>
          </p>
        )}
      </header>

      <Plate className="sb-stack">
        {info && <Notice tone="good">{info}</Notice>}
        {error && <Notice tone="bad">{error}</Notice>}

        <form onSubmit={handleVerify} className="sb-stack" noValidate>
          {!user && (
            <Field
              id="verify-email-input"
              label={bn.auth.emailLabel}
              type="email"
              placeholder={bn.auth.emailPlaceholder}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}

          <Field
            id="verify-code"
            label={bn.auth.codeLabel}
            variant="digits"
            inputMode="numeric"
            placeholder={bn.auth.codePlaceholder}
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />

          <Button
            type="submit"
            variant="main"
            busy={submitting}
            busyText={bn.auth.verifying}
            icon={<MailCheck size={22} aria-hidden="true" />}
          >
            {bn.auth.verifyButton}
          </Button>
        </form>

        <Button
          variant="quiet"
          disabled={cooldown > 0}
          busy={resending}
          onClick={() => void handleResend()}
          icon={<RefreshCw size={20} aria-hidden="true" />}
        >
          {cooldown > 0
            ? bn.auth.resendWait(toBanglaDigits(cooldown))
            : bn.auth.resendCode}
        </Button>
      </Plate>

      {/* Other links & optional email correction below the plate */}
      {user && !user.emailVerified && (
        <div className="sb-stack" style={{ alignItems: "center" }}>
          <TextLink onClick={() => setShowCorrectEmail((v) => !v)}>
            {bn.auth.wrongEmailToggle}
          </TextLink>

          {showCorrectEmail && (
            <Plate style={{ width: "100%" }}>
              <form onSubmit={handleCorrectEmail} className="sb-stack" noValidate>
                <Field
                  id="correct-email"
                  label={bn.auth.correctEmailLabel}
                  type="email"
                  placeholder={bn.auth.emailPlaceholder}
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  error={correctEmailError}
                />
                <Button
                  type="submit"
                  variant="outline"
                  busy={correcting}
                  busyText={bn.common.saving}
                >
                  {bn.auth.correctEmailButton}
                </Button>
              </form>
            </Plate>
          )}
        </div>
      )}

      {!user && (
        <div style={{ textAlign: "center" }}>
          <TextLink to="/login">{bn.auth.backToLogin}</TextLink>
        </div>
      )}
    </div>
  );
}
