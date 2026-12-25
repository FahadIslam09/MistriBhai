import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  KeyRound,
  LogIn,
  LogOut,
  Phone,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import {
  formatTaka,
  normalizeNumericInput,
  toBanglaDigits,
  type JobDetailDto,
  type PaymentMethod,
  type UserProfileDto,
} from "@mistribhai/shared";
import { FormField } from "../components/FormField";
import { JobStateBadge } from "../components/JobTimeline";
import { useAuth } from "../context/AuthContext";
import { bn } from "../i18n/bn";
import { ApiError, apiFetch } from "../lib/api";
import { createRealtimeSocket } from "../lib/socket";

interface WorkspaceResponse {
  isSampleElectrician: boolean;
  activeJob: JobDetailDto | null;
  incomingOffers: JobDetailDto[];
}

export function DemoElectricianPage() {
  const { user, loading: authLoading, setUser, logout } = useAuth();

  // Login form state for sample electrician
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");

  // Workspace state
  const [workspace, setWorkspace] = useState<WorkspaceResponse | null>(null);
  const [wsLoading, setWsLoading] = useState(false);
  const [wsError, setWsError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Action inputs
  const [startCodeInput, setStartCodeInput] = useState("");
  const [labourInput, setLabourInput] = useState("");
  const [materialsInput, setMaterialsInput] = useState("");
  const [quoteNoteInput, setQuoteNoteInput] = useState("");
  const [finishCodeInput, setFinishCodeInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");

  const isElectrician = user?.role === "electrician";

  const fetchWorkspace = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!isElectrician) return;
      if (!opts?.silent) setWsLoading(true);
      setWsError("");
      try {
        const res = await apiFetch<WorkspaceResponse>(
          "/api/electrician/workspace"
        );
        setWorkspace(res);
      } catch (err) {
        setWsError(err instanceof ApiError ? err.message : bn.common.networkError);
      } finally {
        if (!opts?.silent) setWsLoading(false);
      }
    },
    [isElectrician]
  );

  useEffect(() => {
    if (isElectrician) {
      void fetchWorkspace();
    } else {
      setWorkspace(null);
    }
  }, [isElectrician, fetchWorkspace]);

  // Live Socket.IO updates for demo electrician
  useEffect(() => {
    if (!isElectrician) return;
    const socket = createRealtimeSocket();

    const refresh = () => void fetchWorkspace({ silent: true });
    socket.on("connect", refresh);
    socket.on("offers:changed", refresh);
    socket.on("job:changed", refresh);

    return () => {
      socket.disconnect();
    };
  }, [isElectrician, fetchWorkspace]);

  async function handleElectricianLogin(e: FormEvent) {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const res = await apiFetch<{ user: UserProfileDto }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      if (res.user.role !== "electrician") {
        await apiFetch("/api/auth/logout", { method: "POST" });
        setUser(null);
        setLoginError(bn.demo.notElectricianWarning);
        return;
      }
      setUser(res.user);
      setLoginPassword("");
    } catch (err) {
      setLoginError(err instanceof ApiError ? err.message : bn.common.networkError);
    } finally {
      setLoginBusy(false);
    }
  }

  async function runAction(
    name: string,
    path: string,
    body?: unknown,
    onSuccess?: () => void
  ) {
    setBusyAction(name);
    setActionError("");
    try {
      await apiFetch(path, {
        method: "POST",
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      onSuccess?.();
      await fetchWorkspace({ silent: true });
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : bn.common.networkError);
    } finally {
      setBusyAction(null);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto flex max-w-2xl items-center gap-2 p-6 text-base text-[var(--ink-muted)]">
        <RefreshCw className="h-5 w-5 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
        <span>{bn.common.loading}</span>
      </div>
    );
  }

  // Logged in as non-electrician (e.g. customer) or non-sample electrician
  if (
    (user && user.role !== "electrician") ||
    (workspace && !workspace.isSampleElectrician)
  ) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-300 bg-[var(--amber-tint)] p-6">
        <h1 className="text-xl font-bold text-[var(--amber-ink)]">
          {bn.demo.title}
        </h1>
        <p className="text-sm text-[var(--amber-ink)]">
          {bn.demo.notElectricianWarning}
        </p>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--ink-primary)] px-4 py-2 text-sm font-bold text-white"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{bn.nav.logout}</span>
        </button>
      </div>
    );
  }

  // Not logged in: show sample electrician login form
  if (!user) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <div className="rounded-xl border border-amber-300 bg-[var(--amber-tint)] p-4 text-sm text-[var(--amber-ink)]">
          {bn.demo.separateBrowserNote}
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            {bn.demo.loginTitle}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            {bn.demo.subtitle}
          </p>

          {loginError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--danger-tint)] p-3 text-sm font-medium text-[var(--danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleElectricianLogin} className="mt-4 space-y-4" noValidate>
            <FormField
              id="demo-email"
              label={bn.auth.emailLabel}
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
            />
            <FormField
              id="demo-password"
              label={bn.auth.passwordLabel}
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
            />
            <button
              type="submit"
              disabled={loginBusy}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <LogIn className="h-5 w-5" aria-hidden="true" />
              <span>{loginBusy ? bn.auth.loggingIn : bn.auth.loginButton}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeJob = workspace?.activeJob ?? null;
  const incomingOffers = workspace?.incomingOffers ?? [];

  const parsedLabour = Number.parseInt(normalizeNumericInput(labourInput), 10);
  const parsedMaterials = Number.parseInt(
    normalizeNumericInput(materialsInput),
    10
  );
  const liveQuoteTotal =
    (Number.isFinite(parsedLabour) && parsedLabour >= 0 ? parsedLabour : 0) +
    (Number.isFinite(parsedMaterials) && parsedMaterials >= 0
      ? parsedMaterials
      : 0);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div>
          <span className="rounded-full bg-[var(--amber-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--amber-ink)]">
            {bn.common.sampleData}
          </span>
          <h1 className="mt-1 text-xl font-bold text-[var(--ink-primary)]">
            {bn.demo.title} — {user.name}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void fetchWorkspace()}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <RefreshCw
            className={`h-4 w-4 ${wsLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{bn.common.retry}</span>
        </button>
      </div>

      {wsError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-[var(--danger-tint)] p-4 text-sm font-medium text-[var(--danger)]"
        >
          {wsError}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-[var(--danger-tint)] p-4 text-sm font-medium text-[var(--danger)]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Active Job */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--ink-primary)]">
          {bn.demo.activeJobTitle}
        </h2>

        {!activeJob ? (
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-sm text-[var(--ink-muted)]">
            {bn.demo.noActiveJob}
          </p>
        ) : (
          <div className="space-y-5 rounded-2xl border-2 border-[var(--brand-primary)] bg-[var(--bg-surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-[var(--ink-primary)]">
                  {activeJob.problemType.nameBn} (#
                  {toBanglaDigits(activeJob.jobNumber)})
                </h3>
                <p className="text-sm text-[var(--ink-muted)]">
                  {bn.demo.customerLabel}: {activeJob.customer.name}
                </p>
              </div>
              <JobStateBadge state={activeJob.state} />
            </div>

            {activeJob.hasHazard && (
              <p className="flex items-center gap-2 rounded-lg bg-[var(--danger-tint)] p-3 text-sm font-bold text-[var(--danger)]">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{bn.request.confirm.hazardNoted}</span>
              </p>
            )}

            <div className="space-y-1.5 rounded-xl bg-[var(--bg-canvas)] p-4 text-sm">
              <p>
                <span className="font-semibold text-[var(--ink-muted)]">
                  {bn.request.location.areaLabel}:{" "}
                </span>
                {activeJob.area}
              </p>
              {activeJob.address && (
                <p>
                  <span className="font-semibold text-[var(--ink-muted)]">
                    {bn.request.location.addressLabel}:{" "}
                  </span>
                  {activeJob.address}
                </p>
              )}
              {activeJob.landmark && (
                <p>
                  <span className="font-semibold text-[var(--ink-muted)]">
                    {bn.request.location.landmarkLabel}:{" "}
                  </span>
                  {activeJob.landmark}
                </p>
              )}
              {activeJob.customer.phone && (
                <p className="pt-1">
                  <a
                    href={`tel:${activeJob.customer.phone}`}
                    className="inline-flex items-center gap-1.5 font-bold text-[var(--brand-primary)] tabular-nums hover:underline"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    <span>{activeJob.customer.phone}</span>
                  </a>
                </p>
              )}
              {activeJob.description && (
                <p className="pt-1 text-[var(--ink-primary)]">
                  {activeJob.description}
                </p>
              )}
              {activeJob.photoUrl && (
                <img
                  src={activeJob.photoUrl}
                  alt={bn.request.problem.photoLabel}
                  className="mt-2 max-h-40 rounded-lg border border-[var(--border-subtle)] object-cover"
                />
              )}
            </div>

            {/* Action for accepted: enter 4-digit start code */}
            {activeJob.state === "accepted" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    "start-code",
                    `/api/jobs/${activeJob.id}/start-code`,
                    { code: startCodeInput },
                    () => setStartCodeInput("")
                  );
                }}
                className="space-y-3 rounded-xl border border-[var(--border-subtle)] p-4"
              >
                <FormField
                  id="demo-start-code"
                  label={bn.demo.enterStartCodeTitle}
                  inputMode="numeric"
                  maxLength={4}
                  placeholder={bn.demo.startCodePlaceholder}
                  required
                  className="tabular-nums text-center text-2xl font-bold tracking-[0.25em]"
                  value={startCodeInput}
                  onChange={(e) => setStartCodeInput(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                >
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                  <span>{bn.demo.submitStartCode}</span>
                </button>
              </form>
            )}

            {/* Action for arrived: send quote (or wait) + end visit */}
            {activeJob.state === "arrived" && (
              <div className="space-y-4">
                {activeJob.pendingQuote ? (
                  <div className="rounded-xl border border-amber-300 bg-[var(--amber-tint)] p-4 text-sm font-medium text-[var(--amber-ink)]">
                    <p>{bn.demo.waitingQuoteApproval}</p>
                    <p className="mt-1 font-bold">
                      {bn.common.labour}: {formatTaka(activeJob.pendingQuote.labourTk)} +{" "}
                      {bn.common.materials}:{" "}
                      {formatTaka(activeJob.pendingQuote.materialsTk)} ={" "}
                      {formatTaka(activeJob.pendingQuote.totalTk)}
                    </p>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runAction(
                        "send-quote",
                        `/api/jobs/${activeJob.id}/quotes`,
                        {
                          labourTk: labourInput || "0",
                          materialsTk: materialsInput || "0",
                          note: quoteNoteInput,
                        },
                        () => {
                          setLabourInput("");
                          setMaterialsInput("");
                          setQuoteNoteInput("");
                        }
                      );
                    }}
                    className="space-y-3 rounded-xl border border-[var(--border-subtle)] p-4"
                  >
                    <h4 className="text-base font-bold text-[var(--ink-primary)]">
                      {bn.demo.sendQuoteTitle}
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      <FormField
                        id="demo-labour"
                        label={bn.common.labour}
                        inputMode="numeric"
                        placeholder={bn.demo.labourPlaceholder}
                        value={labourInput}
                        onChange={(e) => setLabourInput(e.target.value)}
                      />
                      <FormField
                        id="demo-materials"
                        label={bn.common.materials}
                        inputMode="numeric"
                        placeholder={bn.demo.materialsPlaceholder}
                        value={materialsInput}
                        onChange={(e) => setMaterialsInput(e.target.value)}
                      />
                    </div>
                    <FormField
                      id="demo-quote-note"
                      label={bn.job.quoteNoteLabel}
                      placeholder={bn.demo.quoteNotePlaceholder}
                      maxLength={500}
                      value={quoteNoteInput}
                      onChange={(e) => setQuoteNoteInput(e.target.value)}
                    />
                    <p className="text-sm font-bold text-[var(--brand-primary)]">
                      {bn.common.total}: {formatTaka(liveQuoteTotal)}
                    </p>
                    <button
                      type="submit"
                      disabled={busyAction !== null}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                    >
                      <Send className="h-5 w-5" aria-hidden="true" />
                      <span>{bn.demo.sendQuoteButton}</span>
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(
                      "end-visit",
                      `/api/jobs/${activeJob.id}/end-visit`
                    )
                  }
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <span>
                    {bn.job.endVisitButton} ({formatTaka(activeJob.visitFeeTk)})
                  </span>
                </button>
              </div>
            )}

            {/* Action for in_progress: enter finish code + optional extra quote */}
            {activeJob.state === "in_progress" && (
              <div className="space-y-4">
                <p className="text-sm font-semibold text-[var(--brand-primary)]">
                  {bn.job.approvedPriceTitle}:{" "}
                  {formatTaka(activeJob.approvedTotalTk)}
                </p>

                {activeJob.pendingQuote ? (
                  <div className="rounded-xl border border-amber-300 bg-[var(--amber-tint)] p-4 text-sm font-medium text-[var(--amber-ink)]">
                    {bn.demo.pendingExtraBlocksFinish}
                  </div>
                ) : (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void runAction(
                          "finish-code",
                          `/api/jobs/${activeJob.id}/finish-code`,
                          { code: finishCodeInput },
                          () => setFinishCodeInput("")
                        );
                      }}
                      className="space-y-3 rounded-xl border border-[var(--border-subtle)] p-4"
                    >
                      <FormField
                        id="demo-finish-code"
                        label={bn.demo.enterFinishCodeTitle}
                        inputMode="numeric"
                        maxLength={4}
                        placeholder={bn.demo.finishCodePlaceholder}
                        required
                        className="tabular-nums text-center text-2xl font-bold tracking-[0.25em]"
                        value={finishCodeInput}
                        onChange={(e) => setFinishCodeInput(e.target.value)}
                      />
                      <button
                        type="submit"
                        disabled={busyAction !== null}
                        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                        <span>{bn.demo.submitFinishCode}</span>
                      </button>
                    </form>

                    {/* Extra quote form */}
                    <details className="rounded-xl border border-[var(--border-subtle)] p-4">
                      <summary className="cursor-pointer text-sm font-bold text-[var(--ink-primary)]">
                        {bn.demo.sendExtraQuoteTitle}
                      </summary>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void runAction(
                            "extra-quote",
                            `/api/jobs/${activeJob.id}/quotes`,
                            {
                              labourTk: labourInput || "0",
                              materialsTk: materialsInput || "0",
                              note: quoteNoteInput,
                            },
                            () => {
                              setLabourInput("");
                              setMaterialsInput("");
                              setQuoteNoteInput("");
                            }
                          );
                        }}
                        className="mt-3 space-y-3"
                      >
                        <div className="grid grid-cols-2 gap-3">
                          <FormField
                            id="demo-extra-labour"
                            label={bn.common.labour}
                            inputMode="numeric"
                            placeholder="0"
                            value={labourInput}
                            onChange={(e) => setLabourInput(e.target.value)}
                          />
                          <FormField
                            id="demo-extra-materials"
                            label={bn.common.materials}
                            inputMode="numeric"
                            placeholder="100"
                            value={materialsInput}
                            onChange={(e) => setMaterialsInput(e.target.value)}
                          />
                        </div>
                        <FormField
                          id="demo-extra-note"
                          label={bn.job.quoteNoteLabel}
                          placeholder={bn.demo.quoteNotePlaceholder}
                          maxLength={500}
                          value={quoteNoteInput}
                          onChange={(e) => setQuoteNoteInput(e.target.value)}
                        />
                        <button
                          type="submit"
                          disabled={busyAction !== null}
                          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--ink-primary)] px-4 py-2 text-sm font-bold text-white"
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          <span>{bn.demo.sendQuoteButton}</span>
                        </button>
                      </form>
                    </details>
                  </>
                )}
              </div>
            )}

            {/* Action for awaiting_payment: confirm payment with method */}
            {activeJob.state === "awaiting_payment" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    "confirm-payment",
                    `/api/jobs/${activeJob.id}/confirm-payment`,
                    { method: paymentMethod }
                  );
                }}
                className="space-y-4 rounded-xl border border-amber-300 bg-[var(--amber-tint)]/40 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-[var(--ink-primary)]">
                    {bn.demo.billAmount}
                  </span>
                  <span className="text-2xl font-bold text-[var(--brand-primary)]">
                    {formatTaka(activeJob.finalAmountTk ?? activeJob.visitFeeTk)}
                  </span>
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-[var(--ink-primary)]">
                    {bn.demo.paymentMethodLabel}
                  </legend>
                  <div className="grid grid-cols-3 gap-2">
                    {(["cash", "bkash", "nagad"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={paymentMethod === m}
                        onClick={() => setPaymentMethod(m)}
                        className={`min-h-[44px] rounded-lg border-2 px-1.5 py-2 text-xs font-bold leading-snug sm:px-2 sm:text-sm ${
                          paymentMethod === m
                            ? "border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-primary)]"
                            : "border-[var(--border-subtle)] bg-white text-[var(--ink-primary)]"
                        }`}
                      >
                        {bn.common[m]}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                >
                  <Banknote className="h-5 w-5" aria-hidden="true" />
                  <span>{bn.demo.paymentReceivedButton}</span>
                </button>
              </form>
            )}
          </div>
        )}
      </section>

      {/* Incoming Offers */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--ink-primary)]">
          {bn.demo.incomingTitle} ({toBanglaDigits(incomingOffers.length)})
        </h2>

        {incomingOffers.length === 0 ? (
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-sm text-[var(--ink-muted)]">
            {bn.demo.noIncoming}
          </p>
        ) : (
          <div className="space-y-4">
            {incomingOffers.map((offer) => (
              <article
                key={offer.id}
                className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-[var(--ink-primary)]">
                    {offer.problemType.nameBn} (#
                    {toBanglaDigits(offer.jobNumber)})
                  </h3>
                  <JobStateBadge state={offer.state} />
                </div>

                {offer.hasHazard && (
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--danger)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{bn.request.confirm.hazardNoted}</span>
                  </p>
                )}

                <p className="text-sm text-[var(--ink-primary)]">
                  <span className="font-semibold text-[var(--ink-muted)]">
                    {bn.request.location.areaLabel}:{" "}
                  </span>
                  {offer.area}
                </p>
                {offer.description && (
                  <p className="text-sm text-[var(--ink-muted)]">
                    {offer.description}
                  </p>
                )}
                {offer.photoUrl && (
                  <img
                    src={offer.photoUrl}
                    alt={bn.request.problem.photoLabel}
                    className="max-h-40 rounded-lg border border-[var(--border-subtle)] object-cover"
                  />
                )}

                <p className="text-xs text-[var(--ink-muted)]">
                  {bn.demo.areaOnlyNote}
                </p>

                <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction(
                        `accept-${offer.id}`,
                        `/api/jobs/${offer.id}/accept`
                      )
                    }
                    className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    <span>{bn.demo.acceptButton}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction(
                        `decline-${offer.id}`,
                        `/api/jobs/${offer.id}/decline`
                      )
                    }
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2.5 text-base font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] disabled:opacity-60"
                  >
                    <XCircle className="h-5 w-5" aria-hidden="true" />
                    <span>{bn.demo.declineButton}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
