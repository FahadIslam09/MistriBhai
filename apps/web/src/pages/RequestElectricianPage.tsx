import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  RefreshCw,
  ShieldCheck,
  Star,
  UserCheck,
} from "lucide-react";
import {
  formatRating,
  formatTaka,
  toBanglaDigits,
  type ElectricianSummaryDto,
  type ProblemTypeDto,
} from "@mistribhai/shared";
import { RequestProgress } from "../components/RequestProgress";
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

  const priceRangeText =
    problemType &&
    problemType.minPriceTk !== null &&
    problemType.maxPriceTk !== null
      ? `${formatTaka(problemType.minPriceTk)}–${formatTaka(problemType.maxPriceTk)}`
      : bn.common.decidedAfterInspection;

  function handleSelectElectrician(electricianId: string) {
    updateDraft({ electricianId });
    navigate("/request/confirm");
  }

  return (
    <div className="mx-auto max-w-2xl">
      <RequestProgress currentStep={3} />

      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
            {bn.request.electrician.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)] sm:text-base">
            {bn.request.electrician.subtitle}
          </p>
        </div>

        {loading && (
          <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-base text-[var(--ink-muted)]">
            <RefreshCw className="h-5 w-5 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{bn.common.loading}</span>
          </div>
        )}

        {!loading && error && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-[var(--danger-tint)] p-5">
            <p className="flex items-center gap-2 text-sm font-medium text-[var(--danger)]">
              <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{bn.common.retry}</span>
            </button>
          </div>
        )}

        {!loading && !error && electricians.length === 0 && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-base text-[var(--ink-muted)]">
            {bn.request.electrician.empty}
          </div>
        )}

        {!loading && !error && (
          <div className="space-y-4">
            {electricians.map((elec) => (
              <article
                key={elec.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
              >
                <div className="flex items-start gap-4">
                  <img
                    src={elec.photoUrl}
                    alt={elec.name}
                    className="h-20 w-20 shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--brand-tint)] object-cover"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                        {elec.name}
                      </h2>
                      {elec.isVerified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-primary)]">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{bn.common.verified}</span>
                        </span>
                      )}
                      {elec.isSample && (
                        <span className="inline-flex items-center rounded-full bg-[var(--amber-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--amber-ink)]">
                          {bn.common.sampleData}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--ink-muted)]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-primary)]">
                        <Star
                          className="h-4 w-4 fill-amber-400 text-amber-500"
                          aria-hidden="true"
                        />
                        {elec.ratingCount >= 3 && elec.ratingAverage !== null ? (
                          <>
                            <span>{formatRating(elec.ratingAverage)}</span>
                            <span className="font-normal text-[var(--ink-muted)]">
                              {bn.request.electrician.reviewsCount(
                                toBanglaDigits(elec.ratingCount)
                              )}
                            </span>
                          </>
                        ) : (
                          <span>{bn.common.newBadge}</span>
                        )}
                      </span>

                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {bn.request.electrician.experience(
                            toBanglaDigits(elec.yearsExperience)
                          )}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-canvas)] p-3.5 text-sm">
                  <div>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {bn.common.visitFee}
                    </p>
                    <p className="font-bold text-[var(--ink-primary)]">
                      {formatTaka(elec.visitFeeTk)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {bn.request.electrician.usualPriceLabel}
                      {problemType ? ` (${problemType.nameBn})` : ""}
                    </p>
                    <p className="font-bold text-[var(--ink-primary)]">
                      {priceRangeText}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                  <Link
                    to={`/electricians/${elec.id}`}
                    className="inline-flex min-h-[46px] flex-1 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    {bn.request.electrician.viewProfile}
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleSelectElectrician(elec.id)}
                    className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)]"
                  >
                    <UserCheck className="h-5 w-5" aria-hidden="true" />
                    <span>{bn.request.electrician.requestThis}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="pt-2">
          <Link
            to="/request/location"
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{bn.common.back}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
