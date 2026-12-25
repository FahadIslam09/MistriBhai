import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  LogIn,
  MapPin,
  Pencil,
  Send,
  UserPlus,
} from "lucide-react";
import type {
  ElectricianProfileDto,
  JobState,
  ProblemTypeDto,
} from "@mistribhai/shared";
import { RequestProgress } from "../components/RequestProgress";
import {
  Bill,
  Button,
  ElectricianSummary,
  ErrorPlate,
  LoadingPlate,
  Notice,
  PhoneNumber,
  Plate,
  TextLink,
} from "../components/ui";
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
  const [electrician, setElectrician] = useState<ElectricianProfileDto | null>(
    null
  );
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
    <div className="sb-container-medium sb-stack-plates">
      <RequestProgress currentStep={4} />

      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">{bn.request.confirm.title}</h1>
        <p className="sb-soft">{bn.request.confirm.subtitle}</p>
      </header>

      {loading && <LoadingPlate />}

      {!loading && loadError && (
        <ErrorPlate message={loadError} onRetry={() => void loadSummary()} />
      )}

      {!loading && !loadError && (
        <>
          {/* Running-job warning: warning message + outline button */}
          {isBlockingActiveJob && activeJob && (
            <div className="sb-stack">
              <Notice
                tone="warn"
                icon={<AlertTriangle size={22} aria-hidden="true" />}
              >
                <span>
                  <strong>{bn.request.confirm.activeJobTitle}:</strong>{" "}
                  {bn.request.confirm.activeJobMessage}
                </span>
              </Notice>
              <Button
                variant="outline"
                to={`/jobs/${activeJob.id}`}
                trailingIcon={<ArrowRight size={21} aria-hidden="true" />}
              >
                {bn.request.confirm.openActiveJob}
              </Button>
            </div>
          )}

          {/* 1. Problem plate */}
          <Plate
            title={bn.request.confirm.problemSection}
            headerRight={
              <TextLink
                to="/request/problem"
                icon={<Pencil size={19} aria-hidden="true" />}
              >
                {bn.common.edit}
              </TextLink>
            }
            className="sb-stack"
          >
            <p className="sb-t-item">
              {problemType?.nameBn ?? draft.problemTypeId}
            </p>
            {draft.hasHazard && (
              <Notice
                tone="bad"
                icon={<AlertTriangle size={22} aria-hidden="true" />}
              >
                {bn.request.confirm.hazardNoted}
              </Notice>
            )}
            {draft.description && (
              <p className="sb-soft">{draft.description}</p>
            )}
            {photoPreviewUrl && (
              <div className="sb-wrap">
                <img
                  src={photoPreviewUrl}
                  alt={bn.request.confirm.photoAttached}
                  className="sb-photo-thumb"
                />
                <span className="sb-small sb-soft">
                  {bn.request.confirm.photoAttached}
                </span>
              </div>
            )}
          </Plate>

          {/* 2. Address plate */}
          <Plate
            title={bn.request.confirm.locationSection}
            headerRight={
              <TextLink
                to="/request/location"
                icon={<Pencil size={19} aria-hidden="true" />}
              >
                {bn.common.edit}
              </TextLink>
            }
            className="sb-stack"
          >
            <p className="sb-t-item">{draft.area}</p>
            <p>{draft.address}</p>
            {draft.landmark && (
              <p className="sb-soft">
                {bn.request.location.landmarkLabel}: {draft.landmark}
              </p>
            )}
            {draft.lat !== null && draft.lng !== null && (
              <p className="sb-verified">
                <MapPin size={19} aria-hidden="true" />
                <span>{bn.request.confirm.pinAttached}</span>
              </p>
            )}
          </Plate>

          {/* 3. Electrician plate */}
          {electrician && (
            <Plate
              title={bn.request.confirm.electricianSection}
              headerRight={
                <TextLink
                  to="/request/electrician"
                  icon={<Pencil size={19} aria-hidden="true" />}
                >
                  {bn.common.edit}
                </TextLink>
              }
            >
              <ElectricianSummary
                name={electrician.name}
                photoUrl={electrician.photoUrl}
                isVerified={electrician.isVerified}
                isSample={electrician.isSample}
                avatarSize="md"
              />
            </Plate>
          )}

          {/* 4. Contact & Visit fee plate */}
          <Plate title={bn.request.confirm.contactSection} className="sb-stack">
            <Bill
              facts
              rows={[
                ...(user
                  ? [
                      {
                        label: bn.request.confirm.yourPhone,
                        value: <PhoneNumber phone={user.phone} />,
                      },
                    ]
                  : []),
                {
                  label: bn.common.visitFee,
                  amount: visitFeeTk,
                  priceVariant: "bill" as const,
                },
              ]}
            />
            <Notice tone="good">{bn.messages.visitFeeNote}</Notice>
          </Plate>

          {submitError && <Notice tone="bad">{submitError}</Notice>}

          {/* Action area */}
          {!authLoading && !user && (
            <Plate className="sb-stack">
              <p className="sb-soft">{bn.request.confirm.loginRequiredNote}</p>
              <Button
                variant="main"
                to="/register?redirect=%2Frequest%2Fconfirm"
                icon={<UserPlus size={22} aria-hidden="true" />}
              >
                {bn.request.confirm.registerToSend}
              </Button>
              <Button
                variant="outline"
                to="/login?redirect=%2Frequest%2Fconfirm"
                icon={<LogIn size={21} aria-hidden="true" />}
              >
                {bn.request.confirm.loginToSend}
              </Button>
            </Plate>
          )}

          {!authLoading && user && !user.emailVerified && (
            <Button
              variant="main"
              to="/verify-email?redirect=%2Frequest%2Fconfirm"
              trailingIcon={<ArrowRight size={22} aria-hidden="true" />}
            >
              {bn.request.confirm.verifyEmailToSend}
            </Button>
          )}

          {!authLoading &&
            user &&
            user.emailVerified &&
            user.role !== "customer" && (
              <Notice tone="warn">
                {bn.request.confirm.electricianOnlyWarning}
              </Notice>
            )}

          {!authLoading &&
            user &&
            user.emailVerified &&
            user.role === "customer" &&
            !isBlockingActiveJob && (
              <div className="sb-step-actions">
                <Button
                  variant="main"
                  busy={submitting}
                  busyText={bn.request.confirm.sending}
                  onClick={() => void handleSendRequest()}
                  icon={<Send size={22} aria-hidden="true" />}
                >
                  {bn.request.confirm.sendRequest}
                </Button>
                <Button
                  variant="quiet"
                  to="/request/electrician"
                  icon={<ArrowLeft size={20} aria-hidden="true" />}
                >
                  {bn.common.back}
                </Button>
              </div>
            )}
        </>
      )}
    </div>
  );
}
