import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, Search, UserCheck } from "lucide-react";
import type { ElectricianSummaryDto, ProblemTypeDto } from "@mistribhai/shared";
import { RequestProgress } from "../components/RequestProgress";
import {
  Bill,
  Button,
  ElectricianSummary,
  EmptyPlate,
  ErrorPlate,
  LoadingPlate,
  Plate,
  Price,
} from "../components/ui";
import {
  getRedirectIfEarlierStepUnfinished,
  useRequestDraft,
} from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

export function RequestElectricianPage() {
  const { draft, updateDraft } = useRequestDraft();
  const navigate = useNavigate();

  const [electricians, setElectricians] = useState<ElectricianSummaryDto[]>([]);
  const [problemType, setProblemType] = useState<ProblemTypeDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const redirectPath = getRedirectIfEarlierStepUnfinished(draft, 3);

  const loadData = useCallback(async () => {
    if (!draft.problemTypeId) return;
    setLoading(true);
    setError("");
    try {
      const [elecRes, catalogRes] = await Promise.all([
        apiFetch<{ electricians: ElectricianSummaryDto[] }>(
          `/api/electricians?problemTypeId=${encodeURIComponent(draft.problemTypeId)}`
        ),
        apiFetch<{ problemTypes: ProblemTypeDto[] }>("/api/catalog"),
      ]);
      setElectricians(elecRes.electricians);
      setProblemType(
        catalogRes.problemTypes.find((p) => p.id === draft.problemTypeId) ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : bn.common.networkError);
    } finally {
      setLoading(false);
    }
  }, [draft.problemTypeId]);

  useEffect(() => {
    if (!redirectPath) {
      void loadData();
    }
  }, [loadData, redirectPath]);

  if (redirectPath) {
    return <Navigate to={redirectPath} replace />;
  }

  function handleSelectElectrician(electricianId: string) {
    updateDraft({ electricianId });
    navigate("/request/confirm");
  }

  const hasRange =
    problemType !== null &&
    problemType.minPriceTk !== null &&
    problemType.maxPriceTk !== null;

  return (
    <div className="sb-container-medium sb-stack-plates">
      <RequestProgress currentStep={3} />

      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">{bn.request.electrician.title}</h1>
        <p className="sb-soft">{bn.request.electrician.subtitle}</p>
      </header>

      {loading && <LoadingPlate />}

      {!loading && error && (
        <ErrorPlate message={error} onRetry={() => void loadData()} />
      )}

      {!loading && !error && electricians.length === 0 && (
        <EmptyPlate
          icon={<Search size={40} aria-hidden="true" />}
          title={bn.request.electrician.empty}
        />
      )}

      {!loading && !error && electricians.length > 0 && (
        <div className="sb-stack-plates">
          {electricians.map((elec) => (
            <Plate as="article" key={elec.id} className="sb-stack">
              <ElectricianSummary
                name={elec.name}
                photoUrl={elec.photoUrl}
                isVerified={elec.isVerified}
                isSample={elec.isSample}
                ratingAverage={elec.ratingAverage}
                ratingCount={elec.ratingCount}
                yearsExperience={elec.yearsExperience}
                avatarSize="lg"
                showMetaRow
              />

              <Bill
                facts
                rows={[
                  { label: bn.common.visitFee, amount: elec.visitFeeTk },
                  {
                    label: bn.request.electrician.usualPriceLabel,
                    value:
                      hasRange && problemType ? (
                        <Price
                          min={problemType.minPriceTk!}
                          max={problemType.maxPriceTk!}
                        />
                      ) : (
                        <span className="sb-soft">
                          {bn.common.decidedAfterInspection}
                        </span>
                      ),
                  },
                ]}
              />

              <Button
                variant="main"
                icon={<UserCheck size={23} aria-hidden="true" />}
                onClick={() => handleSelectElectrician(elec.id)}
              >
                {bn.request.electrician.requestThis}
              </Button>

              <Button variant="quiet" to={`/electricians/${elec.id}`}>
                {bn.request.electrician.viewProfile}
              </Button>
            </Plate>
          ))}
        </div>
      )}

      <Button
        variant="quiet"
        to="/request/location"
        icon={<ArrowLeft size={20} aria-hidden="true" />}
      >
        {bn.common.back}
      </Button>
    </div>
  );
}
