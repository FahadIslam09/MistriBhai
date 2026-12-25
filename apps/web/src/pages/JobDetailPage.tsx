import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  KeyRound,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Wifi,
  WifiOff,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  formatBangladeshDateTime,
  formatTaka,
  toBanglaDigits,
  type JobDetailDto,
  type JobState,
} from "@mistribhai/shared";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { JobTimeline } from "../components/JobTimeline";
import { useRequestDraft } from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";
import { ApiError, apiFetch } from "../lib/api";
import { createRealtimeSocket } from "../lib/socket";
import { playAcceptChime } from "../lib/sound";

function formatCountdownBn(msRemaining: number): string {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${toBanglaDigits(String(mins).padStart(2, "0"))}:${toBanglaDigits(
    String(secs).padStart(2, "0")
  )}`;
}

export function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { prefillDraft } = useRequestDraft();

  const [job, setJob] = useState<JobDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Confirmation dialog states (A6: ask before cancelling job or rejecting quote)
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmRejectQuoteId, setConfirmRejectQuoteId] = useState<string | null>(
    null
  );
  const [confirmEndVisitOpen, setConfirmEndVisitOpen] = useState(false);

  const prevStateRef = useRef<JobState | null>(null);

  const fetchJob = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!id) return;
      if (!opts?.silent) setLoading(true);
      setError("");
      try {
        const res = await apiFetch<{ job: JobDetailDto }>(
          `/api/jobs/${encodeURIComponent(id)}`
        );
        setJob(res.job);
      } catch (err) {
        setError(err instanceof Error ? err.message : bn.common.networkError);
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    void fetchJob();
  }, [fetchJob]);

  // Play short chime when state transitions into `accepted`
  useEffect(() => {
    if (!job) return;
    if (prevStateRef.current === "searching" && job.state === "accepted") {
      playAcceptChime();
    }
    prevStateRef.current = job.state;
  }, [job]);

  // Live Socket.IO connection: message says "this job changed", client re-fetches via REST
  useEffect(() => {
    if (!id) return;
    const socket = createRealtimeSocket();

    const handleConnect = () => {
      setSocketConnected(true);
      socket.emit("job:subscribe", id);
      void fetchJob({ silent: true });
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const handleJobChanged = (payload: { jobId?: string }) => {
      if (!payload?.jobId || payload.jobId === id) {
        void fetchJob({ silent: true });
      }
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("job:changed", handleJobChanged);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchJob({ silent: true });
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      socket.emit("job:unsubscribe", id);
      socket.disconnect();
    };
  }, [id, fetchJob]);

  // Live countdown ticker while searching
  useEffect(() => {
    if (job?.state !== "searching") return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (new Date(job.searchDeadlineAt).getTime() <= current) {
        void fetchJob({ silent: true });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [job?.state, job?.searchDeadlineAt, fetchJob]);

  async function runAction(name: string, path: string, body?: unknown) {
    setBusyAction(name);
    setActionError("");
    try {
      const res = await apiFetch<{ job: JobDetailDto }>(path, {
        method: "POST",
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      setJob(res.job);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : bn.common.networkError);
    } finally {
      setBusyAction(null);
    }
  }

  function handleRetryOrRequestAgain() {
    if (!job) return;
    prefillDraft({
      problemTypeId: job.problemType.id,
      hasHazard: job.hasHazard,
      description: job.description,
      area: job.area,
      address: job.address ?? "",
      landmark: job.landmark ?? "",
      lat: job.lat,
      lng: job.lng,
      electricianId: job.electrician?.id ?? "",
    });
    navigate("/request/confirm");
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-2xl items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-base text-[var(--ink-muted)]">
        <RefreshCw className="h-5 w-5 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
        <span>{bn.common.loading}</span>
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-[var(--danger-tint)] p-6">
        <p className="flex items-center gap-2 text-base font-medium text-[var(--danger)]">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error || bn.notFound.title}</span>
        </p>
        <button
          type="button"
          onClick={() => void fetchJob()}
          className="mt-4 inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{bn.common.retry}</span>
        </button>
      </div>
    );
  }

  const remainingMs = new Date(job.searchDeadlineAt).getTime() - nowMs;
  const pendingQuote = job.pendingQuote;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[var(--ink-primary)] sm:text-2xl">
            {job.problemType.nameBn}
          </h1>
          <p className="text-sm text-[var(--ink-muted)]">
            {bn.job.jobNumberLabel(toBanglaDigits(job.jobNumber))} —{" "}
            {formatBangladeshDateTime(job.createdAt)}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            socketConnected
              ? "bg-[var(--brand-tint)] text-[var(--brand-primary)]"
              : "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
          }`}
        >
          {socketConnected ? (
            <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {socketConnected ? bn.job.liveConnected : bn.job.liveReconnecting}
          </span>
        </span>
      </div>

      {/* Progress timeline */}
      <JobTimeline state={job.state} />

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-[var(--danger-tint)] p-4 text-sm font-medium text-[var(--danger)]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* STATE: searching */}
      {job.state === "searching" && (
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <div className="rounded-xl bg-[var(--brand-tint)] p-4 text-center">
            <p className="text-xs font-semibold text-[var(--brand-primary)]">
              {bn.job.remainingTime}
            </p>
            <p className="mt-1 text-4xl font-bold text-[var(--brand-primary)] tabular-nums">
              {formatCountdownBn(remainingMs)}
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-[var(--amber-tint)] p-3.5 text-sm font-medium text-[var(--amber-ink)]">
            <Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{bn.messages.waiting}</span>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => setConfirmCancelOpen(true)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-5 py-2.5 text-base font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] disabled:opacity-60"
          >
            <XCircle className="h-5 w-5" aria-hidden="true" />
            <span>{bn.job.cancelJobButton}</span>
          </button>
        </section>
      )}

      {/* STATE: accepted */}
      {job.state === "accepted" && (
        <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
          {job.electrician && (
            <div className="flex flex-col gap-4 rounded-xl bg-[var(--bg-canvas)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <img
                  src={job.electrician.photoUrl}
                  alt={job.electrician.name}
                  className="h-16 w-16 rounded-xl border border-[var(--border-subtle)] bg-[var(--brand-tint)] object-cover"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                      {job.electrician.name}
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-primary)]">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{bn.common.verified}</span>
                    </span>
                  </div>
                  {job.electrician.phone && (
                    <p className="mt-1 text-base font-bold text-[var(--ink-primary)] tabular-nums">
                      {job.electrician.phone}
                    </p>
                  )}
                </div>
              </div>

              {job.electrician.phone && (
                <a
                  href={`tel:${job.electrician.phone}`}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)]"
                >
                  <Phone className="h-5 w-5" aria-hidden="true" />
                  <span>{bn.job.callElectrician}</span>
                </a>
              )}
            </div>
          )}

          {/* Huge 4-digit start code in English digits */}
          <div className="rounded-2xl border-2 border-[var(--brand-primary)] bg-[var(--brand-tint)]/60 p-5 text-center">
            <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-[var(--brand-primary)]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{bn.job.startCodeTitle}</span>
            </p>
            <p
              data-testid="start-code-display"
              className="mt-2 text-5xl font-bold tracking-[0.28em] text-[var(--ink-primary)] tabular-nums"
            >
              {job.startCode}
            </p>
            <p className="mt-2 text-sm text-[var(--ink-muted)]">
              {bn.job.startCodeHint}
            </p>

            {job.startCodeLocked && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-300 bg-[var(--danger-tint)] p-3 text-sm font-semibold text-[var(--danger)]"
              >
                {bn.job.codeLockedWarning}
              </div>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void runAction("regen", `/api/jobs/${job.id}/regenerate-code`)
              }
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--brand-primary)] bg-white px-4 py-2 text-sm font-bold text-[var(--brand-primary)] hover:bg-[var(--brand-tint)] disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>
                {busyAction === "regen"
                  ? bn.job.generatingCode
                  : bn.job.newCodeButton}
              </span>
            </button>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => setConfirmCancelOpen(true)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-5 py-2.5 text-base font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] disabled:opacity-60"
          >
            <XCircle className="h-5 w-5" aria-hidden="true" />
            <span>{bn.job.cancelJobButton}</span>
          </button>
        </section>
      )}

      {/* STATE: arrived (no quote waiting) */}
      {job.state === "arrived" && !pendingQuote && (
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <Wrench className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                {bn.job.inspectingTitle}
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                {bn.job.inspectingDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => setConfirmEndVisitOpen(true)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60"
          >
            <Banknote className="h-4 w-4" aria-hidden="true" />
            <span>
              {bn.job.endVisitButton} ({bn.common.visitFee}:{" "}
              {formatTaka(job.visitFeeTk)})
            </span>
          </button>
        </section>
      )}

      {/* STATE: arrived (quote waiting) */}
      {job.state === "arrived" && pendingQuote && (
        <section className="space-y-4 rounded-2xl border-2 border-[var(--brand-primary)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <h2 className="text-xl font-bold text-[var(--ink-primary)]">
            {bn.job.quoteTitle}
          </h2>

          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4">
            <div className="flex items-center justify-between py-3 text-base">
              <span className="text-[var(--ink-muted)]">{bn.common.labour}</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {formatTaka(pendingQuote.labourTk)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3 text-base">
              <span className="text-[var(--ink-muted)]">
                {bn.common.materials}
              </span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {formatTaka(pendingQuote.materialsTk)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3 text-lg">
              <span className="font-bold text-[var(--ink-primary)]">
                {bn.common.total}
              </span>
              <span className="font-bold text-[var(--brand-primary)]">
                {formatTaka(pendingQuote.totalTk)}
              </span>
            </div>
          </div>

          {pendingQuote.note && (
            <div className="rounded-xl bg-[var(--bg-canvas)] p-3.5 text-sm">
              <p className="font-semibold text-[var(--ink-muted)]">
                {bn.job.quoteNoteLabel}:
              </p>
              <p className="mt-1 text-[var(--ink-primary)]">
                {pendingQuote.note}
              </p>
            </div>
          )}

          <p className="flex items-start gap-2 rounded-lg bg-[var(--brand-tint)] p-3 text-sm font-medium text-[var(--brand-primary)]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{bn.messages.visitFeeNote}</span>
          </p>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void runAction(
                  "approve",
                  `/api/jobs/${job.id}/quotes/${pendingQuote.id}/approve`
                )
              }
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-lg font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <span>{bn.job.approvePrice}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmRejectQuoteId(pendingQuote.id)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-5 py-2.5 text-base font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] disabled:opacity-60"
            >
              <XCircle className="h-5 w-5" aria-hidden="true" />
              <span>{bn.job.rejectPrice}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmEndVisitOpen(true)}
              className="w-full py-2 text-center text-sm font-medium text-[var(--ink-muted)] hover:underline"
            >
              {bn.job.endVisitButton} ({bn.common.visitFee}:{" "}
              {formatTaka(job.visitFeeTk)})
            </button>
          </div>
        </section>
      )}

      {/* STATE: in_progress */}
      {job.state === "in_progress" && (
        <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
          {/* Approved price summary */}
          <div className="rounded-xl bg-[var(--bg-canvas)] p-4">
            <p className="text-sm font-semibold text-[var(--ink-muted)]">
              {bn.job.approvedPriceTitle}
            </p>
            <p className="mt-1 text-2xl font-bold text-[var(--brand-primary)]">
              {formatTaka(job.approvedTotalTk)}
            </p>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              {bn.common.labour}: {formatTaka(job.approvedLabourTk)} +{" "}
              {bn.common.materials}: {formatTaka(job.approvedMaterialsTk)}
            </p>
          </div>

          {/* Extra quote waiting (if any) */}
          {pendingQuote && (
            <div className="space-y-4 rounded-2xl border-2 border-amber-400 bg-[var(--amber-tint)]/40 p-4 sm:p-5">
              <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                {bn.job.extraQuoteTitle}
              </h2>
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-white px-4 text-sm sm:text-base">
                <div className="flex justify-between py-2.5">
                  <span className="text-[var(--ink-muted)]">{bn.common.labour}</span>
                  <span className="font-semibold">
                    {formatTaka(pendingQuote.labourTk)}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[var(--ink-muted)]">
                    {bn.common.materials}
                  </span>
                  <span className="font-semibold">
                    {formatTaka(pendingQuote.materialsTk)}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[var(--ink-muted)]">
                    {bn.job.previousApprovedTotal}
                  </span>
                  <span className="font-semibold">
                    {formatTaka(job.approvedTotalTk)}
                  </span>
                </div>
                <div className="flex justify-between py-2.5 text-base font-bold text-[var(--brand-primary)]">
                  <span>{bn.job.newCombinedTotal}</span>
                  <span>
                    {formatTaka(job.approvedTotalTk + pendingQuote.totalTk)}
                  </span>
                </div>
              </div>

              {pendingQuote.note && (
                <p className="text-sm text-[var(--ink-primary)]">
                  {bn.job.quoteNoteLabel}: {pendingQuote.note}
                </p>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(
                      "approve-extra",
                      `/api/jobs/${job.id}/quotes/${pendingQuote.id}/approve`
                    )
                  }
                  className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <span>{bn.job.approvePrice}</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmRejectQuoteId(pendingQuote.id)}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2.5 text-base font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] disabled:opacity-60"
                >
                  <XCircle className="h-5 w-5" aria-hidden="true" />
                  <span>{bn.job.rejectPrice}</span>
                </button>
              </div>
            </div>
          )}

          {/* Huge 4-digit finish code in English digits */}
          <div className="rounded-2xl border-2 border-[var(--brand-primary)] bg-[var(--brand-tint)]/60 p-5 text-center">
            <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-[var(--brand-primary)]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{bn.job.finishCodeTitle}</span>
            </p>
            <p
              data-testid="finish-code-display"
              className="mt-2 text-5xl font-bold tracking-[0.28em] text-[var(--ink-primary)] tabular-nums"
            >
              {job.finishCode}
            </p>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-[var(--amber-tint)] p-3 text-left text-sm font-bold text-[var(--amber-ink)]">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{bn.messages.finishCodeWarning}</span>
            </div>

            {job.finishCodeLocked && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-red-300 bg-[var(--danger-tint)] p-3 text-sm font-semibold text-[var(--danger)]"
              >
                {bn.job.codeLockedWarning}
              </div>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void runAction("regen", `/api/jobs/${job.id}/regenerate-code`)
              }
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--brand-primary)] bg-white px-4 py-2 text-sm font-bold text-[var(--brand-primary)] hover:bg-[var(--brand-tint)] disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>
                {busyAction === "regen"
                  ? bn.job.generatingCode
                  : bn.job.newCodeButton}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* STATE: awaiting_payment (basic view in Step 5; expanded in Step 6) */}
      {job.state === "awaiting_payment" && (
        <section className="space-y-4 rounded-2xl border-2 border-amber-300 bg-[var(--bg-surface)] p-5 sm:p-6">
          <h2 className="text-xl font-bold text-[var(--ink-primary)]">
            {bn.job.waitingPaymentTitle}
          </h2>
          <p className="text-2xl font-bold text-[var(--brand-primary)]">
            {bn.common.total}: {formatTaka(job.finalAmountTk ?? job.visitFeeTk)}
          </p>
          <p className="text-sm text-[var(--ink-muted)]">
            {bn.job.waitingPaymentDesc}
          </p>
        </section>
      )}

      {/* STATE: completed (basic view in Step 5; full receipt & review in Step 6) */}
      {job.state === "completed" && (
        <section className="space-y-3 rounded-2xl border border-emerald-200 bg-[var(--brand-tint)]/50 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-xl font-bold text-[var(--brand-primary)]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            <span>{bn.job.completedTitle}</span>
          </h2>
          {job.payment && (
            <p className="text-base font-bold text-[var(--ink-primary)]">
              {bn.common.total}: {formatTaka(job.payment.amountTk)}
            </p>
          )}
        </section>
      )}

      {/* STATE: expired */}
      {job.state === "expired" && (
        <section className="space-y-4 rounded-2xl border border-red-200 bg-[var(--bg-surface)] p-5 sm:p-6">
          <h2 className="text-xl font-bold text-[var(--danger)]">
            {bn.job.expiredTitle}
          </h2>
          <p className="text-sm text-[var(--ink-muted)] sm:text-base">
            {bn.job.expiredDesc}
          </p>
          <button
            type="button"
            onClick={handleRetryOrRequestAgain}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)]"
          >
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
            <span>{bn.common.retry}</span>
          </button>
        </section>
      )}

      {/* STATE: cancelled */}
      {job.state === "cancelled" && (
        <section className="space-y-4 rounded-2xl border border-red-200 bg-[var(--bg-surface)] p-5 sm:p-6">
          <h2 className="text-xl font-bold text-[var(--danger)]">
            {bn.job.cancelledTitle}
          </h2>
          <p className="text-sm text-[var(--ink-muted)] sm:text-base">
            {bn.job.cancelledDesc}
          </p>
          <button
            type="button"
            onClick={handleRetryOrRequestAgain}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)]"
          >
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
            <span>{bn.job.requestAgain}</span>
          </button>
        </section>
      )}

      {/* Request summary card */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2.5 text-sm">
        <h2 className="text-base font-bold text-[var(--ink-primary)]">
          {bn.job.requestSummaryTitle}
        </h2>
        <p>
          <span className="font-semibold text-[var(--ink-muted)]">
            {bn.request.location.areaLabel}:{" "}
          </span>
          <span className="text-[var(--ink-primary)]">{job.area}</span>
        </p>
        {job.address && (
          <p>
            <span className="font-semibold text-[var(--ink-muted)]">
              {bn.request.location.addressLabel}:{" "}
            </span>
            <span className="text-[var(--ink-primary)]">{job.address}</span>
          </p>
        )}
        {job.landmark && (
          <p>
            <span className="font-semibold text-[var(--ink-muted)]">
              {bn.request.location.landmarkLabel}:{" "}
            </span>
            <span className="text-[var(--ink-primary)]">{job.landmark}</span>
          </p>
        )}
        {job.description && (
          <p>
            <span className="font-semibold text-[var(--ink-muted)]">
              {bn.request.problem.descriptionLabel}:{" "}
            </span>
            <span className="text-[var(--ink-primary)]">{job.description}</span>
          </p>
        )}
        {job.photoUrl && (
          <div className="pt-2">
            <img
              src={job.photoUrl}
              alt={bn.request.problem.photoLabel}
              className="max-h-48 rounded-xl border border-[var(--border-subtle)] object-cover"
            />
          </div>
        )}
      </section>

      {/* Confirmation dialogs */}
      <ConfirmDialog
        open={confirmCancelOpen}
        title={bn.job.cancelConfirmTitle}
        description={bn.job.cancelConfirmDesc}
        confirmLabel={bn.common.cancel}
        busy={busyAction === "cancel"}
        onClose={() => setConfirmCancelOpen(false)}
        onConfirm={async () => {
          await runAction("cancel", `/api/jobs/${job.id}/cancel`, {});
          setConfirmCancelOpen(false);
        }}
      />

      <ConfirmDialog
        open={confirmRejectQuoteId !== null}
        title={bn.job.rejectQuoteConfirmTitle}
        description={bn.job.rejectQuoteConfirmDesc}
        confirmLabel={bn.job.rejectPrice}
        busy={busyAction === "reject-quote"}
        onClose={() => setConfirmRejectQuoteId(null)}
        onConfirm={async () => {
          if (confirmRejectQuoteId) {
            await runAction(
              "reject-quote",
              `/api/jobs/${job.id}/quotes/${confirmRejectQuoteId}/reject`
            );
          }
          setConfirmRejectQuoteId(null);
        }}
      />

      <ConfirmDialog
        open={confirmEndVisitOpen}
        title={bn.job.endVisitConfirmTitle}
        description={bn.job.endVisitConfirmDesc(formatTaka(job.visitFeeTk))}
        confirmLabel={bn.job.endVisitButton}
        danger={false}
        busy={busyAction === "end-visit"}
        onClose={() => setConfirmEndVisitOpen(false)}
        onConfirm={async () => {
          await runAction("end-visit", `/api/jobs/${job.id}/end-visit`);
          setConfirmEndVisitOpen(false);
        }}
      />
    </div>
  );
}
