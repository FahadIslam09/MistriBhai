import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardList, Search, Star } from "lucide-react";
import {
  formatBangladeshDateTime,
  toBanglaDigits,
  type JobHistoryItemDto,
} from "@mistribhai/shared";
import { ProblemIcon } from "../components/ProblemIcon";
import {
  Button,
  EmptyPlate,
  ErrorPlate,
  JobStatusBadge,
  LoadingPlate,
  Plate,
  Price,
  SmallSwitch,
} from "../components/ui";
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

  function renderJobPlate(item: JobHistoryItemDto) {
    const displayAmountTk =
      item.finalAmountTk !== null
        ? item.finalAmountTk
        : item.approvedTotalTk > 0
          ? item.approvedTotalTk
          : null;

    return (
      <Plate
        key={item.id}
        as="article"
        current={item.isActive}
        className="sb-stack"
      >
        <div className="sb-person">
          <span style={{ color: "var(--green)", flex: "none" }}>
            <ProblemIcon icon={item.problemIcon} className="h-8 w-8" />
          </span>
          <div>
            <p className="sb-name">{item.problemNameBn}</p>
            <p className="sb-small sb-soft">
              <span className="sb-nowrap">
                {bn.job.jobNumberLabel(toBanglaDigits(item.jobNumber))},
              </span>{" "}
              <span className="sb-nowrap">
                {formatBangladeshDateTime(item.createdAt)}
              </span>
            </p>
          </div>
        </div>

        <div>
          <JobStatusBadge state={item.state} />
        </div>

        <div className="sb-between">
          <span>{item.electricianName ?? bn.history.notAssigned}</span>
          {displayAmountTk !== null ? (
            <Price amount={displayAmountTk} variant="bill" />
          ) : (
            <span className="sb-soft">—</span>
          )}
        </div>

        {item.canReview && (
          <Button
            variant="main"
            to={`/jobs/${item.id}#review-section`}
            icon={<Star size={22} aria-hidden="true" />}
          >
            {bn.history.rateNow}
          </Button>
        )}

        <div className="sb-pair-long">
          <Button variant="quiet" to={`/jobs/${item.id}`}>
            {bn.history.viewDetails}
          </Button>
          {!item.isActive && (
            <Button variant="quiet" onClick={() => handleBookAgain(item)}>
              {bn.history.bookAgain}
            </Button>
          )}
        </div>
      </Plate>
    );
  }

  return (
    <div className="sb-container-medium sb-stack-plates">
      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">{bn.history.title}</h1>
        <p className="sb-soft">{bn.history.subtitle}</p>
      </header>

      {/* Three small switches as the filter */}
      <div
        role="tablist"
        aria-label={bn.history.filterLabel}
        className="sb-wrap"
      >
        {(
          [
            { key: "all", label: bn.history.filterAll },
            { key: "completed", label: bn.history.filterCompleted },
            { key: "cancelled", label: bn.history.filterCancelled },
          ] as const
        ).map((tab) => (
          <SmallSwitch
            key={tab.key}
            roleType="tab"
            on={filter === tab.key}
            onClick={() => setFilter(tab.key)}
          >
            {tab.label}
          </SmallSwitch>
        ))}
      </div>

      {loading && <LoadingPlate />}

      {!loading && error && (
        <ErrorPlate message={error} onRetry={() => void loadJobs()} />
      )}

      {!loading && !error && jobs.length === 0 && (
        <EmptyPlate
          icon={<ClipboardList size={40} aria-hidden="true" />}
          title={
            filter === "all"
              ? bn.history.emptyTitle
              : bn.history.emptyFilteredTitle
          }
          description={bn.history.emptyDesc}
          action={
            <Button
              variant="main"
              to="/request/problem"
              icon={<Search size={23} aria-hidden="true" />}
            >
              {bn.home.primaryCta}
            </Button>
          }
        />
      )}

      {!loading && !error && jobs.length > 0 && (
        <div className="sb-stack-plates">
          {activeJobs.length > 0 && (
            <section className="sb-stack">
              <h2 className="sb-t-section">{bn.history.activeSectionTitle}</h2>
              <div className="sb-stack-plates">
                {activeJobs.map(renderJobPlate)}
              </div>
            </section>
          )}

          {pastJobs.length > 0 && (
            <section className="sb-stack">
              <h2 className="sb-t-section">{bn.history.pastSectionTitle}</h2>
              <div className="sb-stack-plates">
                {pastJobs.map(renderJobPlate)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
