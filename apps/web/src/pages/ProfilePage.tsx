import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  LogOut,
  Phone,
  Save,
  ShieldCheck,
} from "lucide-react";
import type { UserProfileDto } from "@mistribhai/shared";
import { FormField } from "../components/FormField";
import { useAuth } from "../context/AuthContext";
import { bn } from "../i18n/bn";
import { ApiError, apiFetch } from "../lib/api";

export function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");
  const [profileErr, setProfileErr] = useState("");
  const [profileFieldErrs, setProfileFieldErrs] = useState<
    Record<string, string>
  >({});

  // Demo phone verification state
  const [demoCodeDisplay, setDemoCodeDisplay] = useState<string | null>(null);
  const [demoCodeInput, setDemoCodeInput] = useState("");
  const [requestingDemo, setRequestingDemo] = useState(false);
  const [verifyingDemo, setVerifyingDemo] = useState(false);
  const [demoMsg, setDemoMsg] = useState("");
  const [demoErr, setDemoErr] = useState("");

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPw, setChangingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [pwFieldErrs, setPwFieldErrs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone);
    }
  }, [user]);

  if (!user) return null;

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg("");
    setProfileErr("");
    setProfileFieldErrs({});

    try {
      const res = await apiFetch<{ user: UserProfileDto; message: string }>(
        "/api/profile",
        {
          method: "PATCH",
          body: JSON.stringify({ name, phone }),
        }
      );
      setUser(res.user);
      setProfileMsg(res.message);
      if (!res.user.phoneDemoVerified) {
        setDemoCodeDisplay(null);
        setDemoCodeInput("");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setProfileErr(err.message);
        if (err.fieldErrors) setProfileFieldErrs(err.fieldErrors);
      } else {
        setProfileErr(bn.common.networkError);
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleRequestDemoPhone() {
    setRequestingDemo(true);
    setDemoErr("");
    setDemoMsg("");
    try {
      const res = await apiFetch<{
        displayCode: string;
        message: string;
      }>("/api/profile/demo-phone/request", { method: "POST" });
      setDemoCodeDisplay(res.displayCode);
      setDemoCodeInput("");
    } catch (err) {
      setDemoErr(err instanceof ApiError ? err.message : bn.common.networkError);
    } finally {
      setRequestingDemo(false);
    }
  }

  async function handleVerifyDemoPhone(e: FormEvent) {
    e.preventDefault();
    setVerifyingDemo(true);
    setDemoErr("");
    setDemoMsg("");
    try {
      const res = await apiFetch<{ user: UserProfileDto; message: string }>(
        "/api/profile/demo-phone/verify",
        {
          method: "POST",
          body: JSON.stringify({ code: demoCodeInput }),
        }
      );
      setUser(res.user);
      setDemoCodeDisplay(null);
      setDemoCodeInput("");
      setDemoMsg(res.message);
    } catch (err) {
      setDemoErr(err instanceof ApiError ? err.message : bn.common.networkError);
    } finally {
      setVerifyingDemo(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setChangingPw(true);
    setPwMsg("");
    setPwErr("");
    setPwFieldErrs({});

    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        "/api/profile/change-password",
        {
          method: "POST",
          body: JSON.stringify({ currentPassword, newPassword }),
        }
      );
      setPwMsg(res.message);
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      if (err instanceof ApiError) {
        setPwErr(err.message);
        if (err.fieldErrors) setPwFieldErrs(err.fieldErrors);
      } else {
        setPwErr(bn.common.networkError);
      }
    } finally {
      setChangingPw(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/", { replace: true });
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
        {bn.profile.title}
      </h1>

      {/* Account info */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[var(--ink-primary)]">
            {bn.profile.accountInfo}
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-tint)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary)]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>{bn.profile.emailVerifiedBadge}</span>
          </span>
        </div>

        <p className="mt-2 text-sm text-[var(--ink-muted)]">{user.email}</p>

        {profileMsg && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-[var(--brand-tint)] p-3 text-sm font-medium text-[var(--brand-primary)]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{profileMsg}</span>
          </div>
        )}

        {profileErr && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--danger-tint)] p-3 text-sm font-medium text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{profileErr}</span>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="mt-4 space-y-4" noValidate>
          <FormField
            id="profile-name"
            label={bn.auth.nameLabel}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={profileFieldErrs.name}
          />

          <FormField
            id="profile-phone"
            label={bn.auth.phoneLabel}
            type="tel"
            inputMode="tel"
            hint={bn.profile.phoneChangeHint}
            required
            className="tabular-nums"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={profileFieldErrs.phone}
          />

          <button
            type="submit"
            disabled={savingProfile}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 py-2.5 text-base font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            <Save className="h-5 w-5" aria-hidden="true" />
            <span>
              {savingProfile ? bn.common.saving : bn.profile.saveProfile}
            </span>
          </button>
        </form>
      </section>

      {/* Demo phone verification */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--ink-primary)]">
            <Phone className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{bn.profile.demoPhoneTitle}</span>
          </h2>
          {user.phoneDemoVerified && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-tint)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary)]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{bn.profile.demoPhoneVerifiedBadge}</span>
            </span>
          )}
        </div>

        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          {bn.profile.demoPhoneDescription}
        </p>

        {demoMsg && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-[var(--brand-tint)] p-3 text-sm font-medium text-[var(--brand-primary)]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{demoMsg}</span>
          </div>
        )}

        {demoErr && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--danger-tint)] p-3 text-sm font-medium text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{demoErr}</span>
          </div>
        )}

        {!user.phoneDemoVerified && (
          <div className="mt-4 space-y-4">
            <button
              type="button"
              disabled={requestingDemo}
              onClick={() => void handleRequestDemoPhone()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--brand-primary)] bg-white px-4 py-2.5 text-base font-semibold text-[var(--brand-primary)] hover:bg-[var(--brand-tint)] disabled:opacity-60"
            >
              <Phone className="h-5 w-5" aria-hidden="true" />
              <span>
                {requestingDemo
                  ? bn.profile.demoPhoneRequesting
                  : bn.profile.demoPhoneButton}
              </span>
            </button>

            {demoCodeDisplay && (
              <div className="space-y-4 rounded-lg border border-amber-300 bg-[var(--amber-tint)] p-4">
                <p className="text-sm font-medium text-[var(--amber-ink)]">
                  {bn.messages.demoPhoneCodePrefix}{" "}
                  <span className="mt-2 block text-center font-bold text-3xl tracking-[0.28em] text-[var(--ink-primary)] tabular-nums">
                    {demoCodeDisplay}
                  </span>
                </p>

                <form onSubmit={handleVerifyDemoPhone} className="space-y-3">
                  <FormField
                    id="demo-phone-code"
                    label={bn.profile.demoPhoneCodeInputLabel}
                    inputMode="numeric"
                    placeholder="482913"
                    maxLength={6}
                    required
                    className="tabular-nums text-center text-xl font-bold tracking-[0.25em]"
                    value={demoCodeInput}
                    onChange={(e) => setDemoCodeInput(e.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={verifyingDemo}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2.5 text-base font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {verifyingDemo
                        ? bn.auth.verifying
                        : bn.profile.demoPhoneVerifyButton}
                    </span>
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Change password */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--ink-primary)]">
          <KeyRound className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>{bn.profile.changePasswordTitle}</span>
        </h2>

        {pwMsg && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-[var(--brand-tint)] p-3 text-sm font-medium text-[var(--brand-primary)]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{pwMsg}</span>
          </div>
        )}

        {pwErr && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--danger-tint)] p-3 text-sm font-medium text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{pwErr}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="mt-4 space-y-4" noValidate>
          <FormField
            id="current-password"
            label={bn.auth.currentPasswordLabel}
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            error={pwFieldErrs.currentPassword}
          />

          <FormField
            id="new-password"
            label={bn.auth.newPasswordLabel}
            type="password"
            hint={bn.auth.passwordHint}
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            error={pwFieldErrs.newPassword}
          />

          <button
            type="submit"
            disabled={changingPw}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--ink-primary)] px-5 py-2.5 text-base font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            <KeyRound className="h-5 w-5" aria-hidden="true" />
            <span>
              {changingPw ? bn.common.saving : bn.profile.changePasswordButton}
            </span>
          </button>
        </form>
      </section>

      {/* Logout */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[var(--ink-primary)]">
          {bn.profile.logoutSectionTitle}
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          {bn.profile.logoutDescription}
        </p>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-red-300 bg-white px-5 py-2.5 text-base font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)]"
        >
          <LogOut className="h-5 w-5" aria-hidden="true" />
          <span>{bn.nav.logout}</span>
        </button>
      </section>
    </div>
  );
}
