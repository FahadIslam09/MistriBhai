import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  Clock,
  Phone,
  RotateCcw,
  Wifi,
  WifiOff,
  Wrench,
} from "lucide-react";
import {
  formatBangladeshDateTime,
  formatTaka,
  toBanglaDigits,
  type JobDetailDto,
  type JobState,
} from "@mistribhai/shared";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { JobEventsTimeline } from "../components/JobEventsTimeline";
import { JobTimeline } from "../components/JobTimeline";
import { PaymentSection } from "../components/PaymentSection";
import { ReceiptSection } from "../components/ReceiptSection";
import { ReviewSection } from "../components/ReviewSection";
import {
  Bill,
  Button,
  CodeDisplay,
  Countdown,
  ElectricianSummary,
  ErrorPlate,
  Field,
  LoadingPlate,
  Notice,
  PhoneNumber,
  Plate,
  Price,
  type BillRowItem,
} from "../components/ui";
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
  const location = useLocation();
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
  const [cancelReason, setCancelReason] = useState("");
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

  // Scroll to #review-section when opened via "Rate now"
  useEffect(() => {
    if (!loading && job && location.hash === "#review-section") {
      const el = document.getElementById("review-section");
      el?.scrollIntoView({ behavior: "smooth" });
    }
  }, [loading, job, location.hash]);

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
      <div className="sb-container-medium">
        <LoadingPlate />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="sb-container-medium">
        <ErrorPlate
          message={error || bn.notFound.title}
          onRetry={() => void fetchJob()}
        />
      </div>
    );
  }

  const remainingMs = new Date(job.searchDeadlineAt).getTime() - nowMs;
  const pendingQuote = job.pendingQuote;

  const requestDetailRows: BillRowItem[] = [
    { label: bn.request.location.areaLabel, value: job.area },
    ...(job.address
      ? [{ label: bn.request.location.addressLabel, value: job.address }]
      : []),
    ...(job.landmark
      ? [{ label: bn.request.location.landmarkLabel, value: job.landmark }]
      : []),
  ];

  return (
    <div className="sb-container-medium sb-stack-plates">
      {/* Top header: problem name + job number in one row, date, live connection line */}
      <header className="sb-stack" style={{ gap: 6 }}>
        <div className="sb-between" style={{ alignItems: "baseline" }}>
          <h1 className="sb-t-page">{job.problemType.nameBn}</h1>
          <span className="sb-soft" style={{ fontWeight: 600 }}>
            {bn.job.jobNumberLabel(toBanglaDigits(job.jobNumber))}
          </span>
        </div>

        <div className="sb-between">
          <span className="sb-small sb-soft">
            {formatBangladeshDateTime(job.createdAt)}
          </span>
          <span
            className={`sb-live-line ${socketConnected ? "sb-live-on" : ""}`}
          >
            {socketConnected ? (
              <Wifi size={18} aria-hidden="true" />
            ) : (
              <WifiOff size={18} aria-hidden="true" />
            )}
            <span>
              {socketConnected ? bn.job.liveConnected : bn.job.liveReconnecting}
            </span>
          </span>
        </div>
      </header>

      {/* Breakers (or red message for expired / cancelled) */}
      <JobTimeline state={job.state} hasPendingQuote={Boolean(pendingQuote)} />

      {actionError && <Notice tone="bad">{actionError}</Notice>}

      {/* STATE: searching (Waiting) */}
      {job.state === "searching" && (
        <>
          <Plate className="sb-stack" style={{ textAlign: "center", gap: 6 }}>
            <p className="sb-soft" style={{ fontWeight: 600 }}>
              {bn.job.remainingTime}
            </p>
            <Countdown value={formatCountdownBn(remainingMs)} />
          </Plate>

          <Notice tone="warn" icon={<Clock size={22} aria-hidden="true" />}>
            {bn.messages.waiting}
          </Notice>

          <Button
            variant="danger"
            disabled={busyAction !== null}
            onClick={() => setConfirmCancelOpen(true)}
          >
            {bn.job.cancelJobButton}
          </Button>
        </>
      )}

      {/* STATE: accepted (On the way — matches start-code-phone) */}
      {job.state === "accepted" && (
        <>
          {job.electrician && (
            <Plate className="sb-stack">
              <ElectricianSummary
                name={job.electrician.name}
                photoUrl={job.electrician.photoUrl}
                isVerified={job.electrician.isVerified}
                isSample={job.electrician.isSample}
                avatarSize="md"
              />
              {job.electrician.phone && (
                <Button
                  variant="outline"
                  href={`tel:${job.electrician.phone}`}
                  icon={<Phone size={21} strokeWidth={2.4} aria-hidden="true" />}
                >
                  <span className="sb-inline-btn-pair">
                    <span>{bn.job.callElectrician}</span>
                    <PhoneNumber phone={job.electrician.phone} />
                  </span>
                </Button>
              )}
            </Plate>
          )}

          <Plate className="sb-stack" style={{ textAlign: "center" }}>
            <h2 className="sb-t-section">{bn.job.startCodeTitle}</h2>
            <CodeDisplay
              code={job.startCode ?? ""}
              digits={4}
              data-testid="start-code-display"
            />
            {job.startCodeLocked && (
              <Notice tone="bad">{bn.job.codeLockedWarning}</Notice>
            )}
            <p className="sb-soft">{bn.job.startCodeHint}</p>
          </Plate>

          <div className="sb-pair">
            <Button
              variant="quiet"
              disabled={busyAction !== null}
              busy={busyAction === "regen"}
              busyText={bn.job.generatingCode}
              onClick={() =>
                void runAction("regen", `/api/jobs/${job.id}/regenerate-code`)
              }
            >
              {bn.job.newCodeButton}
            </Button>
            <Button
              variant="danger"
              disabled={busyAction !== null}
              onClick={() => setConfirmCancelOpen(true)}
            >
              {bn.job.cancelJobButton}
            </Button>
          </div>
        </>
      )}

      {/* STATE: arrived (Inspecting — no quote waiting) */}
      {job.state === "arrived" && !pendingQuote && (
        <>
          <Plate>
            <div className="sb-trust-row">
              <span className="sb-trust-icon">
                <Wrench size={26} aria-hidden="true" />
              </span>
              <div className="sb-stack" style={{ gap: 6 }}>
                <h2 className="sb-t-section">{bn.job.inspectingTitle}</h2>
                <p className="sb-soft">{bn.job.inspectingDesc}</p>
              </div>
            </div>
          </Plate>

          <Button
            variant="quiet"
            disabled={busyAction !== null}
            onClick={() => setConfirmEndVisitOpen(true)}
          >
            <span className="sb-inline-btn-pair">
              <span>{bn.job.endVisitButton}</span>
              <Price amount={job.visitFeeTk} />
            </span>
          </Button>
        </>
      )}

      {/* STATE: arrived (Price waiting — matches price-approval-phone) */}
      {job.state === "arrived" && pendingQuote && (
        <>
          <h2 className="sb-t-section">{bn.job.quoteTitle}</h2>

          <Plate current>
            <Bill
              rows={[
                { label: bn.common.labour, amount: pendingQuote.labourTk },
                { label: bn.common.materials, amount: pendingQuote.materialsTk },
              ]}
              total={{ label: bn.common.total, amount: pendingQuote.totalTk }}
            />
          </Plate>

          {pendingQuote.note && (
            <Plate className="sb-stack" style={{ gap: 4 }}>
              <p className="sb-soft" style={{ fontWeight: 600 }}>
                {bn.job.quoteNoteLabel}
              </p>
              <p style={{ fontSize: 18 }}>{pendingQuote.note}</p>
            </Plate>
          )}

          <p className="sb-visit-waive">
            <Check size={22} strokeWidth={2.6} aria-hidden="true" />
            <span>{bn.messages.visitFeeNote}</span>
          </p>

          <div className="sb-stack">
            <Button
              variant="main"
              disabled={busyAction !== null}
              busy={busyAction === "approve"}
              icon={<Check size={23} strokeWidth={2.4} aria-hidden="true" />}
              onClick={() =>
                void runAction(
                  "approve",
                  `/api/jobs/${job.id}/quotes/${pendingQuote.id}/approve`
                )
              }
            >
              {bn.job.approvePrice}
            </Button>

            <Button
              variant="danger"
              disabled={busyAction !== null}
              onClick={() => setConfirmRejectQuoteId(pendingQuote.id)}
            >
              {bn.job.rejectPrice}
            </Button>

            <div style={{ display: "flex", justifyContent: "center" }}>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmEndVisitOpen(true)}
                className="sb-end-visit-link"
              >
                <span>{bn.job.endVisitButton}</span>
                <Price amount={job.visitFeeTk} />
              </button>
            </div>
          </div>
        </>
      )}

      {/* STATE: in_progress (Working) */}
      {job.state === "in_progress" && (
        <>
          {/* Extra quote waiting comes FIRST in a current plate */}
          {pendingQuote && (
            <Plate
              current
              title={bn.job.extraQuoteTitle}
              className="sb-stack"
            >
              <Bill
                rows={[
                  { label: bn.common.labour, amount: pendingQuote.labourTk },
                  {
                    label: bn.common.materials,
                    amount: pendingQuote.materialsTk,
                  },
                  {
                    label: bn.job.previousApprovedTotal,
                    amount: job.approvedTotalTk,
                  },
                ]}
                total={{
                  label: bn.job.newCombinedTotal,
                  amount: job.approvedTotalTk + pendingQuote.totalTk,
                }}
              />

              {pendingQuote.note && (
                <p>
                  <strong className="sb-soft">
                    {bn.job.quoteNoteLabel}:{" "}
                  </strong>
                  {pendingQuote.note}
                </p>
              )}

              <div className="sb-stack">
                <Button
                  variant="main"
                  disabled={busyAction !== null}
                  busy={busyAction === "approve-extra"}
                  icon={<Check size={23} strokeWidth={2.4} aria-hidden="true" />}
                  onClick={() =>
                    void runAction(
                      "approve-extra",
                      `/api/jobs/${job.id}/quotes/${pendingQuote.id}/approve`
                    )
                  }
                >
                  {bn.job.approvePrice}
                </Button>
                <Button
                  variant="danger"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmRejectQuoteId(pendingQuote.id)}
                >
                  {bn.job.rejectPrice}
                </Button>
              </div>
            </Plate>
          )}

          {/* Finish code plate with warning ALWAYS visible */}
          <Plate className="sb-stack" style={{ textAlign: "center" }}>
            <h2 className="sb-t-section">{bn.job.finishCodeTitle}</h2>
            <CodeDisplay
              code={job.finishCode ?? ""}
              digits={4}
              data-testid="finish-code-display"
            />
            {job.finishCodeLocked && (
              <Notice tone="bad">{bn.job.codeLockedWarning}</Notice>
            )}
            <Notice
              tone="warn"
              icon={<AlertTriangle size={22} aria-hidden="true" />}
            >
              {bn.messages.finishCodeWarning}
            </Notice>
            <Button
              variant="quiet"
              disabled={busyAction !== null}
              busy={busyAction === "regen"}
              busyText={bn.job.generatingCode}
              onClick={() =>
                void runAction("regen", `/api/jobs/${job.id}/regenerate-code`)
              }
            >
              {bn.job.newCodeButton}
            </Button>
          </Plate>

          {/* Approved price plate */}
          <Plate title={bn.job.approvedPriceTitle}>
            <Bill
              rows={[
                { label: bn.common.labour, amount: job.approvedLabourTk },
                { label: bn.common.materials, amount: job.approvedMaterialsTk },
                {
                  label: bn.common.visitFee,
                  value: bn.payment.visitFeeWaived,
                  softValue: true,
                },
                ...(pendingQuote
                  ? [
                      {
                        label: bn.common.total,
                        amount: job.approvedTotalTk,
                        priceVariant: "bill" as const,
                      },
                    ]
                  : []),
              ]}
              total={
                pendingQuote
                  ? undefined
                  : { label: bn.common.total, amount: job.approvedTotalTk }
              }
            />
          </Plate>
        </>
      )}

      {/* STATE: awaiting_payment */}
      {job.state === "awaiting_payment" && <PaymentSection job={job} />}

      {/* STATE: completed (Receipt + Review) */}
      {job.state === "completed" && (
        <>
          <ReceiptSection job={job} />
          <ReviewSection job={job} onJobUpdated={setJob} />
        </>
      )}

      {/* STATE: expired */}
      {job.state === "expired" && (
        <Plate className="sb-stack">
          <h2 className="sb-t-section">{bn.job.expiredTitle}</h2>
          <p className="sb-soft">{bn.job.expiredDesc}</p>
          <Button
            variant="main"
            icon={<RotateCcw size={21} aria-hidden="true" />}
            onClick={handleRetryOrRequestAgain}
          >
            {bn.common.retry}
          </Button>
        </Plate>
      )}

      {/* STATE: cancelled */}
      {job.state === "cancelled" && (
        <Plate className="sb-stack">
          <h2 className="sb-t-section">{bn.job.cancelledTitle}</h2>
          <p className="sb-soft">{bn.job.cancelledDesc}</p>
          <Bill
            facts
            rows={[
              {
                label: bn.job.cancelReasonLabel,
                value: job.cancelReason?.trim() || bn.job.cancelReasonDefault,
              },
            ]}
          />
          <Button
            variant="main"
            icon={<RotateCcw size={21} aria-hidden="true" />}
            onClick={handleRetryOrRequestAgain}
          >
            {bn.job.requestAgain}
          </Button>
        </Plate>
      )}

      {/* Request details plate */}
      <Plate title={bn.job.requestSummaryTitle} className="sb-stack">
        <Bill facts rows={requestDetailRows} />
        {job.description && (
          <p>
            <strong className="sb-soft">
              {bn.request.problem.descriptionLabel}:{" "}
            </strong>
            {job.description}
          </p>
        )}
        {job.photoUrl && (
          <div>
            <img
              src={job.photoUrl}
              alt={bn.request.problem.photoLabel}
              className="sb-job-photo"
            />
          </div>
        )}
      </Plate>

      {/* Chronological events timeline plate */}
      <JobEventsTimeline events={job.events} />

      {/* Confirmation dialogs */}
      <ConfirmDialog
        open={confirmCancelOpen}
        title={bn.job.cancelConfirmTitle}
        description={bn.job.cancelConfirmDesc}
        confirmLabel={bn.job.cancelJobButton}
        busy={busyAction === "cancel"}
        onClose={() => {
          setConfirmCancelOpen(false);
          setCancelReason("");
        }}
        onConfirm={async () => {
          await runAction("cancel", `/api/jobs/${job.id}/cancel`, {
            reason: cancelReason.trim(),
          });
          setConfirmCancelOpen(false);
          setCancelReason("");
        }}
      >
        <Field
          id="cancel-reason"
          label={`${bn.job.cancelReasonLabel} (${bn.common.optional})`}
          placeholder={bn.job.cancelReasonPlaceholder}
          multiline
          rows={2}
          maxLength={300}
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
        />
      </ConfirmDialog>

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
