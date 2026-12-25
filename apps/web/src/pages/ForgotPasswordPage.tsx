import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { KeyRound, Send } from "lucide-react";
import { Button, Field, Notice, Plate, TextLink } from "../components/ui";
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
    <div className="sb-container-narrow sb-stack-plates">
      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">
          {step === "request" ? bn.auth.forgotTitle : bn.auth.resetPasswordTitle}
        </h1>
        <p className="sb-soft">{bn.auth.forgotSubtitle}</p>
      </header>

      <Plate className="sb-stack">
        {info && <Notice tone="good">{info}</Notice>}
        {error && <Notice tone="bad">{error}</Notice>}

        {step === "request" ? (
          <form onSubmit={handleRequestCode} className="sb-stack" noValidate>
            <Field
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
            <Button
              type="submit"
              variant="main"
              busy={submitting}
              busyText={bn.auth.sendingCode}
              icon={<Send size={22} aria-hidden="true" />}
            >
              {bn.auth.sendResetCode}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="sb-stack" noValidate>
            <Field
              id="reset-email"
              label={bn.auth.emailLabel}
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />

            <Field
              id="reset-code"
              label={bn.auth.codeLabel}
              variant="digits"
              inputMode="numeric"
              placeholder={bn.auth.codePlaceholder}
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              error={fieldErrors.code}
            />

            <Field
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

            <Button
              type="submit"
              variant="main"
              busy={submitting}
              busyText={bn.auth.resetting}
              icon={<KeyRound size={22} aria-hidden="true" />}
            >
              {bn.auth.resetPasswordButton}
            </Button>
          </form>
        )}
      </Plate>

      <div style={{ textAlign: "center" }}>
        <TextLink to="/login">{bn.auth.backToLogin}</TextLink>
      </div>
    </div>
  );
}
