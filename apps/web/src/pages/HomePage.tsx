import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Clock,
  FileCheck2,
  HelpCircle,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  formatTaka,
  type JobState,
  type ProblemTypeDto,
} from "@mistribhai/shared";
import { ProblemIcon } from "../components/ProblemIcon";
import { useAuth } from "../context/AuthContext";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

interface CatalogResponse {
  problemTypes: ProblemTypeDto[];
  settings: {
    visitFeeTk: number;
    phase1WaitMinutes: number;
    reviewPeriodDays: number;
  };
}

interface ActiveJobSummary {
  id: string;
  jobNumber: number;
  state: JobState;
  problemNameBn: string;
}

export function HomePage() {
  const { user } = useAuth();
  const [problemTypes, setProblemTypes] = useState<ProblemTypeDto[]>([]);
  const [visitFeeTk, setVisitFeeTk] = useState<number>(150);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeJob, setActiveJob] = useState<ActiveJobSummary | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<CatalogResponse>("/api/catalog");
      setProblemTypes(data.problemTypes);
      setVisitFeeTk(data.settings.visitFeeTk);
    } catch (err) {
      setError(err instanceof Error ? err.message : bn.common.networkError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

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

  const trustIcons = {
    verified: ShieldCheck,
    price: FileCheck2,
    codes: KeyRound,
  } as const;

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Active job link bar */}
      {activeJob && (
        <div
          role="region"
          aria-label={bn.home.activeJobBannerPrefix}
          className="flex flex-col gap-3 rounded-xl border border-emerald-700/20 bg-[var(--brand-primary)] p-4 text-white sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
            <div className="text-sm sm:text-base">
              <p className="font-semibold">
                {bn.home.activeJobBannerPrefix} {activeJob.problemNameBn}
              </p>
              <p className="text-emerald-100">
                {bn.states[activeJob.state]}
              </p>
            </div>
          </div>
          <Link
            to={`/jobs/${activeJob.id}`}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-bold text-[var(--brand-primary)] hover:bg-emerald-50"
          >
            <span>{bn.home.activeJobBannerAction}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Hero */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-10">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold leading-snug text-[var(--ink-primary)] sm:text-4xl sm:leading-tight">
            {bn.home.headline}
          </h1>
          <p className="mt-3 text-base text-[var(--ink-muted)] sm:text-lg">
            {bn.home.subtitle}
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              to="/request/problem"
              className="inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl bg-[var(--brand-primary)] px-7 py-3.5 text-lg font-bold text-white hover:bg-[var(--brand-primary-hover)] sm:w-auto"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
              <span>{bn.home.primaryCta}</span>
            </Link>
            <p className="text-sm text-[var(--ink-muted)]">
              {bn.common.visitFee}:{" "}
              <span className="font-semibold text-[var(--ink-primary)]">
                {formatTaka(visitFeeTk)}
              </span>{" "}
              — {bn.messages.visitFeeNote}
            </p>
          </div>
        </div>
      </section>

      {/* Six problem icons */}
      <section aria-labelledby="problems-heading" className="space-y-4">
        <div>
          <h2
            id="problems-heading"
            className="text-xl font-bold text-[var(--ink-primary)] sm:text-2xl"
          >
            {bn.home.problemsTitle}
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)] sm:text-base">
            {bn.home.problemsSubtitle}
          </p>
        </div>

        {loading && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-32 animate-pulse rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              />
            ))}
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-[var(--danger-tint)] p-5"
          >
            <div className="flex items-start gap-2.5 text-sm font-medium text-[var(--danger)] sm:text-base">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{bn.common.retry}</span>
            </button>
          </div>
        )}

        {!loading && !error && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {problemTypes.map((pt) => {
              const priceText =
                pt.minPriceTk !== null && pt.maxPriceTk !== null
                  ? `${formatTaka(pt.minPriceTk)}–${formatTaka(pt.maxPriceTk)}`
                  : bn.common.decidedAfterInspection;
              return (
                <Link
                  key={pt.id}
                  to={`/request/problem?problem=${encodeURIComponent(pt.id)}`}
                  className="group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)]/40"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[var(--brand-tint)] text-[var(--brand-primary)]">
                    <ProblemIcon icon={pt.icon} className="h-6 w-6" />
                  </span>
                  <div className="mt-3">
                    <p className="text-base font-bold text-[var(--ink-primary)]">
                      {pt.nameBn}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)] sm:text-sm">
                      {priceText}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* How it works in 3 steps */}
      <section
        aria-labelledby="how-it-works-heading"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8"
      >
        <h2
          id="how-it-works-heading"
          className="text-xl font-bold text-[var(--ink-primary)] sm:text-2xl"
        >
          {bn.home.howItWorksTitle}
        </h2>
        <ol className="mt-5 grid gap-5 md:grid-cols-3">
          {bn.home.steps.map((step) => (
            <li key={step.num} className="flex gap-3.5 md:flex-col">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary)] text-base font-bold text-white">
                {step.num}
              </span>
              <div>
                <h3 className="text-base font-bold text-[var(--ink-primary)]">
                  {step.title}
                </h3>
                <p className="mt-1 text-sm text-[var(--ink-muted)]">
                  {step.desc}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Trust points */}
      <section aria-labelledby="trust-heading" className="space-y-4">
        <h2
          id="trust-heading"
          className="text-xl font-bold text-[var(--ink-primary)] sm:text-2xl"
        >
          {bn.home.trustTitle}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {bn.home.trustPoints.map((point) => {
            const Icon = trustIcons[point.key];
            return (
              <div
                key={point.key}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
              >
                <div className="flex items-center gap-2.5 text-[var(--brand-primary)]">
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">
                    {point.title}
                  </h3>
                </div>
                <p className="mt-2 text-sm text-[var(--ink-muted)]">
                  {point.desc}
                </p>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
          <Link
            to="/help"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--brand-primary)] hover:underline sm:text-base"
          >
            <HelpCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{bn.home.helpLinkText}</span>
            <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
