import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import type { UserProfileDto } from "@mistribhai/shared";
import { Button, Field, Notice, Plate, TextLink } from "../components/ui";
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
    <div className="sb-container-narrow sb-stack-plates">
      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">{bn.auth.registerTitle}</h1>
        <p className="sb-soft">{bn.auth.registerSubtitle}</p>
      </header>

      <Plate className="sb-stack">
        {formError && <Notice tone="bad">{formError}</Notice>}

        <form onSubmit={handleSubmit} className="sb-stack" noValidate>
          <Field
            id="register-name"
            label={bn.auth.nameLabel}
            placeholder={bn.auth.namePlaceholder}
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
          />

          <Field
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

          <Field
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

          <Field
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

          <Button
            type="submit"
            variant="main"
            busy={submitting}
            busyText={bn.auth.registering}
            icon={<UserPlus size={22} aria-hidden="true" />}
          >
            {bn.auth.registerButton}
          </Button>
        </form>
      </Plate>

      <p className="sb-wrap sb-soft" style={{ justifyContent: "center" }}>
        <span>{bn.auth.alreadyHaveAccount}</span>
        <TextLink to={`/login${redirectQuery}`}>{bn.nav.login}</TextLink>
      </p>
    </div>
  );
}
