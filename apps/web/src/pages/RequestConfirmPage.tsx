import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Edit3,
  LogIn,
  MapPin,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import {
  formatTaka,
  type ElectricianProfileDto,
  type JobState,
  type ProblemTypeDto,
} from "@mistribhai/shared";
import { RequestProgress } from "../components/RequestProgress";
import { useAuth } from "../context/AuthContext";
import {
  getRedirectIfEarlierStepUnfinished,
  useRequestDraft,
} from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";
import { ApiError, apiFetch } from "../lib/api";

interface ActiveJobSummary {
  id: string;
  jobNumber: number;
  state: JobState;
  problemNameBn: string;
}

export function RequestConfirmPage() {
  const { user, loading: authLoading } = useAuth();
  const { draft, photoFile, photoPreviewUrl, resetDraft } = useRequestDraft();
  const navigate = useNavigate();

  const [problemType, setProblemType] = useState<ProblemTypeDto | null>(null);
  const [electrician, setElectrician] = useState<ElectricianProfileDto | null>(null);
  const [visitFeeTk, setVisitFeeTk] = useState<number>(150);
  const [activeJob, setActiveJob] = useState<ActiveJobSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const submittedRef = useRef(false);

  const redirectPath = submittedRef.current
    ? null
    : getRedirectIfEarlierStepUnfinished(draft, 4);

  const loadSummary = useCallback(async () => {
    if (!draft.problemTypeId || !draft.electricianId) return;
    setLoading(true);
    setLoadError("");
    try {
      const [catRes, elecRes] = await Promise.all([
        apiFetch<{
          problemTypes: ProblemTypeDto[];
          settings: { visitFeeTk: number };
        }>("/api/catalog"),
        apiFetch<{ electrician: ElectricianProfileDto }>(
          `/api/electricians/${encodeURIComponent(draft.electricianId)}`
        ),
      ]);
      setProblemType(
        catRes.problemTypes.find((p) => p.id === draft.problemTypeId) ?? null
      );
      setVisitFeeTk(catRes.settings.visitFeeTk);
      setElectrician(elecRes.electrician);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : bn.common.networkError);
    } finally {
      setLoading(false);
    }
  }, [draft.problemTypeId, draft.electricianId]);

  useEffect(() => {
    if (!redirectPath) {
      void loadSummary();
    }
  }, [loadSummary, redirectPath]);

  useEffect(() => {
    if (!user || user.role !== "customer") {
      setActiveJob(null);
      return;
    }
    let cancelled = false;
    apiFetch<{ activeJob: ActiveJobSummary | null }>("/api/jobs/active")
      .then((res) => {
        if (!cancelled) setActiveJob(res.activeJob);
      })
      .catch(() => {
        if (!cancelled) setActiveJob(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (redirectPath) {
    return <Navigate to={redirectPath} replace />;
  }

  async function handleSendRequest() {
    if (!user) {
      navigate("/login?redirect=%2Frequest%2Fconfirm");
      return;
    }
    if (!user.emailVerified) {
      navigate("/verify-email?redirect=%2Frequest%2Fconfirm");
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    setSubmitError("");

    try {
      const formData = new FormData();
      formData.append("problemTypeId", draft.problemTypeId);
      formData.append("hasHazard", String(draft.hasHazard));
      formData.append("description", draft.description);
      formData.append("area", draft.area);
      formData.append("address", draft.address);
      formData.append("landmark", draft.landmark);
      if (draft.lat !== null && draft.lng !== null) {
        formData.append("lat", String(draft.lat));
        formData.append("lng", String(draft.lng));
      }
      formData.append("electricianId", draft.electricianId);
      formData.append("idempotencyKey", draft.idempotencyKey);
      if (photoFile) {
        formData.append("photo", photoFile);
      }

      const created = await apiFetch<{ id: string }>("/api/jobs", {
        method: "POST",
        body: formData,
      });

      submittedRef.current = true;
      navigate(`/jobs/${created.id}`, { replace: true });
      resetDraft();
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError(bn.common.networkError);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const isBlockingActiveJob =
    activeJob &&
    ["searching", "accepted", "arrived", "in_progress"].includes(activeJob.state);

  return (
    <div className="mx-auto max-w-2xl">
      <RequestProgress currentStep={4} />

      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
            {bn.request.confirm.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)] sm:text-base">
            {bn.request.confirm.subtitle}
          </p>
        </div>

        {loading && (
          <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-base text-[var(--ink-muted)]">
            <RefreshCw className="h-5 w-5 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{bn.common.loading}</span>
          </div>
        )}

        {!loading && loadError && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-[var(--danger-tint)] p-5">
            <p className="flex items-center gap-2 text-sm font-medium text-[var(--danger)]">
              <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </p>
            <button
              type="button"
              onClick={() => void loadSummary()}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{bn.common.retry}</span>
            </button>
          </div>
        )}

        {!loading && !loadError && (
          <>
            {/* Active job warning if customer already has an active job */}
            {isBlockingActiveJob && activeJob && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-amber-300 bg-[var(--amber-tint)] p-5"
              >
                <h2 className="flex items-center gap-2 text-base font-bold text-[var(--amber-ink)]">
                  <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{bn.request.confirm.activeJobTitle}</span>
                </h2>
                <p className="mt-1.5 text-sm text-[var(--amber-ink)]">
                  {bn.request.confirm.activeJobMessage}
                </p>
                <Link
                  to={`/jobs/${activeJob.id}`}
                  className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--ink-primary)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                >
                  <span>{bn.request.confirm.openActiveJob}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            )}

            {/* Problem summary */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  {bn.request.confirm.problemSection}
                </h2>
                <Link
                  to="/request/problem"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-primary)] hover:underline"
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  <span>{bn.common.edit}</span>
                </Link>
              </div>
              <p className="mt-2 text-base font-semibold text-[var(--ink-primary)]">
                {problemType?.nameBn ?? draft.problemTypeId}
              </p>
              {draft.hasHazard && (
                <p className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--danger)]">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{bn.request.confirm.hazardNoted}</span>
                </p>
              )}
              {draft.description && (
                <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                  {draft.description}
                </p>
              )}
              {photoPreviewUrl && (
                <div className="mt-3 flex items-center gap-3">
                  <img
                    src={photoPreviewUrl}
                    alt={bn.request.confirm.photoAttached}
                    className="h-16 w-16 rounded-lg border border-[var(--border-subtle)] object-cover"
                  />
                  <span className="text-xs font-medium text-[var(--brand-primary)]">
                    {bn.request.confirm.photoAttached}
                  </span>
                </div>
              )}
            </section>

            {/* Location summary */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  {bn.request.confirm.locationSection}
                </h2>
                <Link
                  to="/request/location"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-primary)] hover:underline"
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  <span>{bn.common.edit}</span>
                </Link>
              </div>
              <p className="mt-2 font-semibold text-[var(--ink-primary)]">
                {draft.area}
              </p>
              <p className="mt-0.5 text-sm text-[var(--ink-primary)]">
                {draft.address}
              </p>
              {draft.landmark && (
                <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
                  {bn.request.location.landmarkLabel}: {draft.landmark}
                </p>
              )}
              {draft.lat !== null && draft.lng !== null && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary)]">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  <span>{bn.request.confirm.pinAttached}</span>
                </p>
              )}
            </section>

            {/* Electrician summary */}
            {electrician && (
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[var(--ink-primary)]">
                    {bn.request.confirm.electricianSection}
                  </h2>
                  <Link
                    to="/request/electrician"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-primary)] hover:underline"
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                    <span>{bn.common.edit}</span>
                  </Link>
                </div>
                <div className="mt-3 flex items-center gap-3.5">
                  <img
                    src={electrician.photoUrl}
                    alt={electrician.name}
                    className="h-14 w-14 rounded-xl border border-[var(--border-subtle)] bg-[var(--brand-tint)] object-cover"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-[var(--ink-primary)]">
                        {electrician.name}
                      </p>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-primary)]">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{bn.common.verified}</span>
                      </span>
                      {electrician.isSample && (
                        <span className="rounded-full bg-[var(--amber-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--amber-ink)]">
                          {bn.common.sampleData}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Contact & Visit fee */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                {bn.request.confirm.contactSection}
              </h2>

              {user && (
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    <span>{bn.request.confirm.yourPhone}</span>
                  </span>
                  <span className="font-bold text-[var(--ink-primary)] tabular-nums">
                    {user.phone}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-base">
                <span className="font-semibold text-[var(--ink-primary)]">
                  {bn.common.visitFee}
                </span>
                <span className="text-lg font-bold text-[var(--brand-primary)]">
                  {formatTaka(visitFeeTk)}
                </span>
              </div>

              <p className="flex items-start gap-2 rounded-lg bg-[var(--brand-tint)] p-3 text-sm font-medium text-[var(--brand-primary)]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{bn.messages.visitFeeNote}</span>
              </p>
            </section>

            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-[var(--danger-tint)] p-4 text-sm font-medium text-[var(--danger)]"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Action area */}
            {!authLoading && !user && (
              <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <p className="text-sm text-[var(--ink-muted)]">
                  {bn.request.confirm.loginRequiredNote}
                </p>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <Link
                    to="/register?redirect=%2Frequest%2Fconfirm"
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-3 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)]"
                  >
                    <UserPlus className="h-5 w-5" aria-hidden="true" />
                    <span>{bn.request.confirm.registerToSend}</span>
                  </Link>
                  <Link
                    to="/login?redirect=%2Frequest%2Fconfirm"
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--brand-primary)] bg-white px-5 py-3 text-base font-bold text-[var(--brand-primary)] hover:bg-[var(--brand-tint)]"
                  >
                    <LogIn className="h-5 w-5" aria-hidden="true" />
                    <span>{bn.request.confirm.loginToSend}</span>
                  </Link>
                </div>
              </div>
            )}

            {!authLoading && user && !user.emailVerified && (
              <Link
                to="/verify-email?redirect=%2Frequest%2Fconfirm"
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-lg font-bold text-white hover:bg-[var(--brand-primary-hover)]"
              >
                <span>{bn.request.confirm.verifyEmailToSend}</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            )}

            {!authLoading && user && user.emailVerified && user.role !== "customer" && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-[var(--amber-tint)] p-4 text-sm font-medium text-[var(--amber-ink)]"
              >
                {bn.request.confirm.electricianOnlyWarning}
              </div>
            )}

            {!authLoading &&
              user &&
              user.emailVerified &&
              user.role === "customer" &&
              !isBlockingActiveJob && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSendRequest()}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-lg font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                >
                  <Send className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {submitting
                      ? bn.request.confirm.sending
                      : bn.request.confirm.sendRequest}
                  </span>
                </button>
              )}
          </>
        )}
      </div>
    </div>
  );
}
