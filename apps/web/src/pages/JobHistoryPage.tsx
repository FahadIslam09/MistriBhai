import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  ClipboardList,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
} from "lucide-react";
import {
  formatBangladeshDateTime,
  formatTaka,
  toBanglaDigits,
  type JobHistoryItemDto,
} from "@mistribhai/shared";
import { JobStateBadge } from "../components/JobTimeline";
import { ProblemIcon } from "../components/ProblemIcon";
import { useRequestDraft } from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

type HistoryFilter = "all" | "completed" | "cancelled";

export function JobHistoryPage() {
  const navigate = useNavigate();
  const { prefillDraft } = useRequestDraft();

  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [jobs, setJobs] = useState<JobHistoryItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ jobs: JobHistoryItemDto[] }>(
        `/api/jobs?filter=${encodeURIComponent(filter)}`
      );
      setJobs(res.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : bn.common.networkError);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  function handleBookAgain(item: JobHistoryItemDto) {
    prefillDraft({
      problemTypeId: item.problemTypeId,
      hasHazard: item.hasHazard,
      description: item.description,
      area: item.area,
      address: item.address,
      landmark: item.landmark,
      lat: item.lat,
      lng: item.lng,
      electricianId: item.electricianId ?? "",
    });
    navigate("/request/confirm");
  }

  const activeJobs = jobs.filter((j) => j.isActive);
  const pastJobs = jobs.filter((j) => !j.isActive);

  function renderJobCard(item: JobHistoryItemDto) {
    const displayAmount =
      item.finalAmountTk !== null
        ? formatTaka(item.finalAmountTk)
        : item.approvedTotalTk > 0
          ? formatTaka(item.approvedTotalTk)
          : null;

    return (
      <article
        key={item.id}
        className={`rounded-2xl border bg-[var(--bg-surface)] p-5 ${
          item.isActive
            ? "border-2 border-[var(--brand-primary)]"
            : "border-[var(--border-subtle)]"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-tint)] text-[var(--brand-primary)]">
              <ProblemIcon icon={item.problemIcon} className="h-5 w-5" />
            </span>
            <div>
              <Link
                to={`/jobs/${item.id}`}
                className="text-lg font-bold text-[var(--ink-primary)] hover:text-[var(--brand-primary)] hover:underline"
              >
                {item.problemNameBn}
              </Link>
              <p className="text-xs text-[var(--ink-muted)] sm:text-sm">
                #{toBanglaDigits(item.jobNumber)} •{" "}
                {formatBangladeshDateTime(item.createdAt)}
              </p>
            </div>
          </div>

          <JobStateBadge state={item.state} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-canvas)] p-3.5 text-sm">
          <div>
            <p className="text-xs text-[var(--ink-muted)]">
              {bn.history.electricianLabel}
            </p>
            <p className="font-semibold text-[var(--ink-primary)]">
              {item.electricianName ?? bn.history.notAssigned}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--ink-muted)]">
              {bn.history.amountLabel}
            </p>
            <p className="font-bold text-[var(--ink-primary)]">
              {displayAmount ?? "—"}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <Link
            to={`/jobs/${item.id}`}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <span>{bn.history.viewDetails}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          {item.canReview && (
            <Link
              to={`/jobs/${item.id}#review-section`}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              <Star className="h-4 w-4" aria-hidden="true" />
              <span>{bn.history.rateNow}</span>
            </Link>
          )}

          {!item.isActive && (
            <button
              type="button"
              onClick={() => handleBookAgain(item)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--brand-primary-hover)]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{bn.history.bookAgain}</span>
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
            {bn.history.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            {bn.history.subtitle}
          </p>
        </div>
      </div>

      {/* Filters: All, Completed, Cancelled (includes Expired) */}
      <div role="tablist" aria-label={bn.history.filterLabel} className="flex flex-wrap gap-2">
        {(
          [
            { key: "all", label: bn.history.filterAll },
            { key: "completed", label: bn.history.filterCompleted },
            { key: "cancelled", label: bn.history.filterCancelled },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.key)}
              className={`min-h-[42px] rounded-full border-2 px-4 py-1.5 text-sm font-bold transition-colors ${
                active
                  ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white"
                  : "border-[var(--border-subtle)] bg-white text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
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
            onClick={() => void loadJobs()}
            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{bn.common.retry}</span>
          </button>
        </div>
      )}

      {!loading && !error && jobs.length === 0 && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-tint)] text-[var(--brand-primary)]">
            <ClipboardList className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[var(--ink-primary)]">
            {filter === "all"
              ? bn.history.emptyTitle
              : bn.history.emptyFilteredTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
            {bn.history.emptyDesc}
          </p>
          <Link
            to="/request/problem"
            className="mt-5 inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)]"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
            <span>{bn.home.primaryCta}</span>
          </Link>
        </section>
      )}

      {!loading && !error && jobs.length > 0 && (
        <div className="space-y-6">
          {activeJobs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[var(--brand-primary)]">
                {bn.history.activeSectionTitle}
              </h2>
              <div className="space-y-3">{activeJobs.map(renderJobCard)}</div>
            </section>
          )}

          {pastJobs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                {bn.history.pastSectionTitle}
              </h2>
              <div className="space-y-3">{pastJobs.map(renderJobCard)}</div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
