import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  KeyRound,
  LogIn,
  LogOut,
  Phone,
  RefreshCw,
  Send,
} from "lucide-react";
import {
  normalizeNumericInput,
  toBanglaDigits,
  type JobDetailDto,
  type PaymentMethod,
  type UserProfileDto,
} from "@mistribhai/shared";
import {
  Badge,
  Bill,
  Button,
  ErrorPlate,
  Field,
  JobStatusBadge,
  LoadingPlate,
  Notice,
  PhoneNumber,
  Plate,
  Price,
  SmallSwitch,
  type BillRowItem,
} from "../components/ui";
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
        setWsError(
          err instanceof ApiError ? err.message : bn.common.networkError
        );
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
      setLoginError(
        err instanceof ApiError ? err.message : bn.common.networkError
      );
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
      setActionError(
        err instanceof ApiError ? err.message : bn.common.networkError
      );
    } finally {
      setBusyAction(null);
    }
  }

  if (authLoading) {
    return (
      <div className="sb-container-medium">
        <LoadingPlate />
      </div>
    );
  }

  // Logged in as non-electrician (e.g. customer) or non-sample electrician
  if (
    (user && user.role !== "electrician") ||
    (workspace && !workspace.isSampleElectrician)
  ) {
    return (
      <div className="sb-container-narrow sb-stack-plates">
        <header className="sb-stack" style={{ gap: 8 }}>
          <div>
            <Badge tone="warn">{bn.common.sampleData}</Badge>
          </div>
          <h1 className="sb-t-page">{bn.demo.title}</h1>
        </header>

        <Notice tone="warn">{bn.demo.notElectricianWarning}</Notice>

        <Button
          variant="danger"
          icon={<LogOut size={20} aria-hidden="true" />}
          onClick={() => void logout()}
        >
          {bn.nav.logout}
        </Button>
      </div>
    );
  }

  // Not logged in: show sample electrician login form
  if (!user) {
    return (
      <div className="sb-container-narrow sb-stack-plates">
        <header className="sb-stack" style={{ gap: 8 }}>
          <div>
            <Badge tone="warn">{bn.common.sampleData}</Badge>
          </div>
          <h1 className="sb-t-page">{bn.demo.loginTitle}</h1>
          <p className="sb-soft">{bn.demo.subtitle}</p>
        </header>

        <Notice tone="warn">{bn.demo.separateBrowserNote}</Notice>

        <Plate className="sb-stack">
          {loginError && <Notice tone="bad">{loginError}</Notice>}

          <form
            onSubmit={handleElectricianLogin}
            className="sb-stack"
            noValidate
          >
            <Field
              id="demo-email"
              label={bn.auth.emailLabel}
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
            />
            <Field
              id="demo-password"
              label={bn.auth.passwordLabel}
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
            />
            <Button
              type="submit"
              variant="main"
              busy={loginBusy}
              busyText={bn.auth.loggingIn}
              icon={<LogIn size={22} aria-hidden="true" />}
            >
              {bn.auth.loginButton}
            </Button>
          </form>
        </Plate>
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

  const activeDetailRows: BillRowItem[] = activeJob
    ? [
        { label: bn.demo.customerLabel, value: activeJob.customer.name },
        { label: bn.request.location.areaLabel, value: activeJob.area },
        ...(activeJob.address
          ? [{ label: bn.request.location.addressLabel, value: activeJob.address }]
          : []),
        ...(activeJob.landmark
          ? [
              {
                label: bn.request.location.landmarkLabel,
                value: activeJob.landmark,
              },
            ]
          : []),
      ]
    : [];

  return (
    <div className="sb-container-medium sb-stack-plates">
      {/* Header directly on wall, sample badge always visible */}
      <header className="sb-stack" style={{ gap: 8 }}>
        <div>
          <Badge tone="warn">{bn.common.sampleData}</Badge>
        </div>
        <div className="sb-between">
          <h1 className="sb-t-page">
            {bn.demo.title} — {user.name}
          </h1>
          <Button
            variant="quiet"
            style={{ width: "auto", paddingLeft: 16, paddingRight: 16 }}
            busy={wsLoading}
            icon={<RefreshCw size={20} aria-hidden="true" />}
            onClick={() => void fetchWorkspace()}
          >
            {bn.common.retry}
          </Button>
        </div>
      </header>

      {wsError && (
        <ErrorPlate message={wsError} onRetry={() => void fetchWorkspace()} />
      )}

      {actionError && <Notice tone="bad">{actionError}</Notice>}

      {/* Active Job */}
      <section className="sb-stack-plates">
        <h2 className="sb-t-section">{bn.demo.activeJobTitle}</h2>

        {!activeJob ? (
          <Plate>
            <p className="sb-soft">{bn.demo.noActiveJob}</p>
          </Plate>
        ) : (
          <>
            {/* Active job details plate */}
            <Plate current className="sb-stack">
              <div className="sb-between" style={{ alignItems: "baseline" }}>
                <h3 className="sb-t-section">
                  {activeJob.problemType.nameBn}
                </h3>
                <span className="sb-soft" style={{ fontWeight: 600 }}>
                  {bn.job.jobNumberLabel(toBanglaDigits(activeJob.jobNumber))}
                </span>
              </div>

              <div>
                <JobStatusBadge state={activeJob.state} />
              </div>

              {activeJob.hasHazard && (
                <Notice
                  tone="bad"
                  icon={<AlertTriangle size={22} aria-hidden="true" />}
                >
                  {bn.request.confirm.hazardNoted}
                </Notice>
              )}

              <Bill facts rows={activeDetailRows} />

              {activeJob.customer.phone && (
                <Button
                  variant="outline"
                  href={`tel:${activeJob.customer.phone}`}
                  icon={<Phone size={21} strokeWidth={2.4} aria-hidden="true" />}
                >
                  <span className="sb-inline-btn-pair">
                    <span>{bn.job.callElectrician}</span>
                    <PhoneNumber phone={activeJob.customer.phone} />
                  </span>
                </Button>
              )}

              {activeJob.description && <p>{activeJob.description}</p>}

              {activeJob.photoUrl && (
                <div>
                  <img
                    src={activeJob.photoUrl}
                    alt={bn.request.problem.photoLabel}
                    className="sb-job-photo"
                  />
                </div>
              )}
            </Plate>

            {/* Action for accepted: enter 4-digit start code */}
            {activeJob.state === "accepted" && (
              <Plate className="sb-stack">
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
                  className="sb-stack"
                >
                  <Field
                    id="demo-start-code"
                    label={bn.demo.enterStartCodeTitle}
                    variant="digits"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder={bn.demo.startCodePlaceholder}
                    required
                    value={startCodeInput}
                    onChange={(e) => setStartCodeInput(e.target.value)}
                  />
                  <Button
                    type="submit"
                    variant="main"
                    disabled={busyAction !== null}
                    busy={busyAction === "start-code"}
                    icon={<KeyRound size={22} aria-hidden="true" />}
                  >
                    {bn.demo.submitStartCode}
                  </Button>
                </form>
              </Plate>
            )}

            {/* Action for arrived: send quote (or wait) + end visit */}
            {activeJob.state === "arrived" && (
              <>
                {activeJob.pendingQuote ? (
                  <>
                    <Notice tone="warn">{bn.demo.waitingQuoteApproval}</Notice>
                    <Plate>
                      <Bill
                        rows={[
                          {
                            label: bn.common.labour,
                            amount: activeJob.pendingQuote.labourTk,
                          },
                          {
                            label: bn.common.materials,
                            amount: activeJob.pendingQuote.materialsTk,
                          },
                        ]}
                        total={{
                          label: bn.common.total,
                          amount: activeJob.pendingQuote.totalTk,
                        }}
                      />
                    </Plate>
                  </>
                ) : (
                  <Plate title={bn.demo.sendQuoteTitle} className="sb-stack">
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
                      className="sb-stack"
                    >
                      <div className="sb-pair">
                        <Field
                          id="demo-labour"
                          label={bn.common.labour}
                          variant="money"
                          inputMode="numeric"
                          placeholder={bn.demo.labourPlaceholder}
                          value={labourInput}
                          onChange={(e) => setLabourInput(e.target.value)}
                        />
                        <Field
                          id="demo-materials"
                          label={bn.common.materials}
                          variant="money"
                          inputMode="numeric"
                          placeholder={bn.demo.materialsPlaceholder}
                          value={materialsInput}
                          onChange={(e) => setMaterialsInput(e.target.value)}
                        />
                      </div>

                      <Field
                        id="demo-quote-note"
                        label={bn.job.quoteNoteLabel}
                        placeholder={bn.demo.quoteNotePlaceholder}
                        maxLength={500}
                        value={quoteNoteInput}
                        onChange={(e) => setQuoteNoteInput(e.target.value)}
                      />

                      <div className="sb-between">
                        <span className="sb-t-item">{bn.common.total}</span>
                        <Price amount={liveQuoteTotal} variant="bill" />
                      </div>

                      <Button
                        type="submit"
                        variant="main"
                        disabled={busyAction !== null}
                        busy={busyAction === "send-quote"}
                        icon={<Send size={21} aria-hidden="true" />}
                      >
                        {bn.demo.sendQuoteButton}
                      </Button>
                    </form>
                  </Plate>
                )}

                <Button
                  variant="quiet"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(
                      "end-visit",
                      `/api/jobs/${activeJob.id}/end-visit`
                    )
                  }
                >
                  <span className="sb-inline-btn-pair">
                    <span>{bn.job.endVisitButton}</span>
                    <Price amount={activeJob.visitFeeTk} />
                  </span>
                </Button>
              </>
            )}

            {/* Action for in_progress: enter finish code + optional extra quote */}
            {activeJob.state === "in_progress" && (
              <>
                <Plate>
                  <div className="sb-between">
                    <span className="sb-t-item">
                      {bn.job.approvedPriceTitle}
                    </span>
                    <Price amount={activeJob.approvedTotalTk} variant="bill" />
                  </div>
                </Plate>

                {activeJob.pendingQuote ? (
                  <Notice tone="warn">{bn.demo.pendingExtraBlocksFinish}</Notice>
                ) : (
                  <>
                    <Plate className="sb-stack">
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
                        className="sb-stack"
                      >
                        <Field
                          id="demo-finish-code"
                          label={bn.demo.enterFinishCodeTitle}
                          variant="digits"
                          inputMode="numeric"
                          maxLength={4}
                          placeholder={bn.demo.finishCodePlaceholder}
                          required
                          value={finishCodeInput}
                          onChange={(e) => setFinishCodeInput(e.target.value)}
                        />
                        <Button
                          type="submit"
                          variant="main"
                          disabled={busyAction !== null}
                          busy={busyAction === "finish-code"}
                          icon={<CheckCircle2 size={22} aria-hidden="true" />}
                        >
                          {bn.demo.submitFinishCode}
                        </Button>
                      </form>
                    </Plate>

                    <Plate>
                      <details>
                        <summary
                          className="sb-t-item"
                          style={{
                            cursor: "pointer",
                            minHeight: 44,
                            display: "flex",
                            alignItems: "center",
                          }}
                        >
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
                          className="sb-stack"
                          style={{ marginTop: 12 }}
                        >
                          <div className="sb-pair">
                            <Field
                              id="demo-extra-labour"
                              label={bn.common.labour}
                              variant="money"
                              inputMode="numeric"
                              placeholder="0"
                              value={labourInput}
                              onChange={(e) => setLabourInput(e.target.value)}
                            />
                            <Field
                              id="demo-extra-materials"
                              label={bn.common.materials}
                              variant="money"
                              inputMode="numeric"
                              placeholder="100"
                              value={materialsInput}
                              onChange={(e) =>
                                setMaterialsInput(e.target.value)
                              }
                            />
                          </div>
                          <Field
                            id="demo-extra-note"
                            label={bn.job.quoteNoteLabel}
                            placeholder={bn.demo.quoteNotePlaceholder}
                            maxLength={500}
                            value={quoteNoteInput}
                            onChange={(e) => setQuoteNoteInput(e.target.value)}
                          />
                          <div className="sb-between">
                            <span className="sb-t-item">{bn.common.total}</span>
                            <Price amount={liveQuoteTotal} variant="bill" />
                          </div>
                          <Button
                            type="submit"
                            variant="quiet"
                            disabled={busyAction !== null}
                            busy={busyAction === "extra-quote"}
                            icon={<Send size={20} aria-hidden="true" />}
                          >
                            {bn.demo.sendQuoteButton}
                          </Button>
                        </form>
                      </details>
                    </Plate>
                  </>
                )}
              </>
            )}

            {/* Action for awaiting_payment: confirm payment with method */}
            {activeJob.state === "awaiting_payment" && (
              <Plate title={bn.demo.confirmPaymentTitle} className="sb-stack">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(
                      "confirm-payment",
                      `/api/jobs/${activeJob.id}/confirm-payment`,
                      { method: paymentMethod }
                    );
                  }}
                  className="sb-stack"
                >
                  <Bill
                    rows={[]}
                    total={{
                      label: bn.demo.billAmount,
                      amount: activeJob.finalAmountTk ?? activeJob.visitFeeTk,
                    }}
                  />

                  <fieldset
                    className="sb-stack"
                    style={{ border: 0, margin: 0, padding: 0, gap: 8 }}
                  >
                    <legend className="sb-label">
                      {bn.demo.paymentMethodLabel}
                    </legend>
                    <div className="sb-pay-methods">
                      {(["cash", "bkash", "nagad"] as const).map((m) => (
                        <SmallSwitch
                          key={m}
                          on={paymentMethod === m}
                          onClick={() => setPaymentMethod(m)}
                        >
                          {bn.common[m]}
                        </SmallSwitch>
                      ))}
                    </div>
                  </fieldset>

                  <Button
                    type="submit"
                    variant="main"
                    disabled={busyAction !== null}
                    busy={busyAction === "confirm-payment"}
                    icon={<Banknote size={22} aria-hidden="true" />}
                  >
                    {bn.demo.paymentReceivedButton}
                  </Button>
                </form>
              </Plate>
            )}
          </>
        )}
      </section>

      {/* Incoming Offers */}
      <section className="sb-stack-plates">
        <h2 className="sb-t-section">
          {bn.demo.incomingTitle} ({toBanglaDigits(incomingOffers.length)})
        </h2>

        {incomingOffers.length === 0 ? (
          <Plate>
            <p className="sb-soft">{bn.demo.noIncoming}</p>
          </Plate>
        ) : (
          <div className="sb-stack-plates">
            {incomingOffers.map((offer) => (
              <Plate key={offer.id} as="article" className="sb-stack">
                <div className="sb-between" style={{ alignItems: "baseline" }}>
                  <h3 className="sb-t-section">{offer.problemType.nameBn}</h3>
                  <span className="sb-soft" style={{ fontWeight: 600 }}>
                    {bn.job.jobNumberLabel(toBanglaDigits(offer.jobNumber))}
                  </span>
                </div>

                <div>
                  <JobStatusBadge state={offer.state} />
                </div>

                {offer.hasHazard && (
                  <Notice
                    tone="bad"
                    icon={<AlertTriangle size={22} aria-hidden="true" />}
                  >
                    {bn.request.confirm.hazardNoted}
                  </Notice>
                )}

                <Bill
                  facts
                  rows={[
                    { label: bn.request.location.areaLabel, value: offer.area },
                  ]}
                />

                {offer.description && <p>{offer.description}</p>}

                {offer.photoUrl && (
                  <div>
                    <img
                      src={offer.photoUrl}
                      alt={bn.request.problem.photoLabel}
                      className="sb-job-photo"
                    />
                  </div>
                )}

                <p className="sb-small sb-soft">{bn.demo.areaOnlyNote}</p>

                <div className="sb-pair-long">
                  <Button
                    variant="main"
                    disabled={busyAction !== null}
                    busy={busyAction === `accept-${offer.id}`}
                    icon={<CheckCircle2 size={21} aria-hidden="true" />}
                    onClick={() =>
                      void runAction(
                        `accept-${offer.id}`,
                        `/api/jobs/${offer.id}/accept`
                      )
                    }
                  >
                    {bn.demo.acceptButton}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction(
                        `decline-${offer.id}`,
                        `/api/jobs/${offer.id}/decline`
                      )
                    }
                  >
                    {bn.demo.declineButton}
                  </Button>
                </div>
              </Plate>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
