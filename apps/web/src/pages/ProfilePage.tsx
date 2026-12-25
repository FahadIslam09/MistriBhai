import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  Phone,
  Save,
  ShieldCheck,
} from "lucide-react";
import type { UserProfileDto } from "@mistribhai/shared";
import {
  Badge,
  Button,
  CodeDisplay,
  Field,
  Notice,
  Plate,
} from "../components/ui";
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
    <div className="sb-container-medium sb-stack-plates">
      <h1 className="sb-t-page">{bn.profile.title}</h1>

      {/* 1. Account details plate */}
      <Plate
        title={bn.profile.accountInfo}
        headerRight={
          <Badge tone="good" icon={<ShieldCheck size={18} aria-hidden="true" />}>
            {bn.profile.emailVerifiedBadge}
          </Badge>
        }
        className="sb-stack"
      >
        <p className="sb-soft">{user.email}</p>

        {profileMsg && <Notice tone="good">{profileMsg}</Notice>}
        {profileErr && <Notice tone="bad">{profileErr}</Notice>}

        <form onSubmit={handleSaveProfile} className="sb-stack" noValidate>
          <Field
            id="profile-name"
            label={bn.auth.nameLabel}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={profileFieldErrs.name}
          />

          <Field
            id="profile-phone"
            label={bn.auth.phoneLabel}
            type="tel"
            inputMode="tel"
            hint={bn.profile.phoneChangeHint}
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={profileFieldErrs.phone}
          />

          <Button
            type="submit"
            variant="main"
            busy={savingProfile}
            busyText={bn.common.saving}
            icon={<Save size={22} aria-hidden="true" />}
          >
            {bn.profile.saveProfile}
          </Button>
        </form>
      </Plate>

      {/* 2. Demo phone verification plate */}
      <Plate
        title={bn.profile.demoPhoneTitle}
        headerRight={
          user.phoneDemoVerified ? (
            <Badge tone="good" icon={<CheckCircle2 size={18} aria-hidden="true" />}>
              {bn.profile.demoPhoneVerifiedBadge}
            </Badge>
          ) : undefined
        }
        className="sb-stack"
      >
        <p className="sb-soft">{bn.profile.demoPhoneDescription}</p>

        {demoMsg && <Notice tone="good">{demoMsg}</Notice>}
        {demoErr && <Notice tone="bad">{demoErr}</Notice>}

        {!user.phoneDemoVerified && (
          <div className="sb-stack">
            <Button
              variant="outline"
              busy={requestingDemo}
              busyText={bn.profile.demoPhoneRequesting}
              onClick={() => void handleRequestDemoPhone()}
              icon={<Phone size={21} aria-hidden="true" />}
            >
              {bn.profile.demoPhoneButton}
            </Button>

            {demoCodeDisplay && (
              <div className="sb-stack">
                <Notice tone="warn">{bn.messages.demoPhoneCodePrefix}</Notice>
                <CodeDisplay code={demoCodeDisplay} digits={6} />

                <form onSubmit={handleVerifyDemoPhone} className="sb-stack">
                  <Field
                    id="demo-phone-code"
                    label={bn.profile.demoPhoneCodeInputLabel}
                    variant="digits"
                    inputMode="numeric"
                    placeholder="482913"
                    maxLength={6}
                    required
                    value={demoCodeInput}
                    onChange={(e) => setDemoCodeInput(e.target.value)}
                  />
                  <Button
                    type="submit"
                    variant="main"
                    busy={verifyingDemo}
                    busyText={bn.auth.verifying}
                    icon={<CheckCircle2 size={22} aria-hidden="true" />}
                  >
                    {bn.profile.demoPhoneVerifyButton}
                  </Button>
                </form>
              </div>
            )}
          </div>
        )}
      </Plate>

      {/* 3. Password plate */}
      <Plate title={bn.profile.changePasswordTitle} className="sb-stack">
        {pwMsg && <Notice tone="good">{pwMsg}</Notice>}
        {pwErr && <Notice tone="bad">{pwErr}</Notice>}

        <form onSubmit={handleChangePassword} className="sb-stack" noValidate>
          <Field
            id="current-password"
            label={bn.auth.currentPasswordLabel}
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            error={pwFieldErrs.currentPassword}
          />

          <Field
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

          <Button
            type="submit"
            variant="main"
            busy={changingPw}
            busyText={bn.common.saving}
            icon={<KeyRound size={22} aria-hidden="true" />}
          >
            {bn.profile.changePasswordButton}
          </Button>
        </form>
      </Plate>

      {/* 4. Log out plate */}
      <Plate title={bn.profile.logoutSectionTitle} className="sb-stack">
        <p className="sb-soft">{bn.profile.logoutDescription}</p>
        <Button
          variant="danger"
          onClick={() => void handleLogout()}
          icon={<LogOut size={21} aria-hidden="true" />}
        >
          {bn.nav.logout}
        </Button>
      </Plate>
    </div>
  );
}
