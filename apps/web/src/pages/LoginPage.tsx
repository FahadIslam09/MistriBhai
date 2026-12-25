import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import type { UserProfileDto } from "@mistribhai/shared";
import { Button, Field, Notice, Plate, TextLink } from "../components/ui";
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
    <div className="sb-container-narrow sb-stack-plates">
      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">{bn.auth.loginTitle}</h1>
        <p className="sb-soft">{bn.auth.loginSubtitle}</p>
      </header>

      <Plate className="sb-stack">
        {state.notice && <Notice tone="good">{state.notice}</Notice>}
        {error && <Notice tone="bad">{error}</Notice>}

        <form onSubmit={handleSubmit} className="sb-stack" noValidate>
          <Field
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

          <Field
            id="login-password"
            label={bn.auth.passwordLabel}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
          />

          <Button
            type="submit"
            variant="main"
            busy={submitting}
            busyText={bn.auth.loggingIn}
            icon={<LogIn size={22} aria-hidden="true" />}
          >
            {bn.auth.loginButton}
          </Button>
        </form>
      </Plate>

      <div className="sb-stack" style={{ alignItems: "center", gap: 4 }}>
        <TextLink to="/forgot-password">{bn.auth.forgotPasswordLink}</TextLink>
        <p className="sb-wrap sb-soft" style={{ justifyContent: "center" }}>
          <span>{bn.auth.noAccountYet}</span>
          <TextLink to={`/register${redirectQuery}`}>
            {bn.nav.register}
          </TextLink>
        </p>
      </div>
    </div>
  );
}
