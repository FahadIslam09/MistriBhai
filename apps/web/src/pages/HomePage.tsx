import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  FileCheck2,
  HelpCircle,
  KeyRound,
  Search,
  ShieldCheck,
} from "lucide-react";
import type { JobState, ProblemTypeDto } from "@mistribhai/shared";
import { ProblemIcon } from "../components/ProblemIcon";
import {
  Button,
  ErrorPlate,
  JobStatusBadge,
  Plate,
  Price,
  SwitchTile,
  SwitchTileSkeleton,
  TextLink,
} from "../components/ui";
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
    <div className="sb-container-wide sb-stack-plates" style={{ gap: 28 }}>
      {/* 1. Running job bar, if there is one */}
      {activeJob && (
        <Plate
          current
          role="region"
          aria-label={bn.home.activeJobBannerPrefix}
          className="sb-jobbar"
        >
          <div className="sb-stack" style={{ gap: 6 }}>
            <p className="sb-soft">{bn.home.activeJobBannerPrefix}</p>
            <p className="sb-name">{activeJob.problemNameBn}</p>
            <div>
              <JobStatusBadge state={activeJob.state} />
            </div>
          </div>
          <Button
            variant="outline"
            to={`/jobs/${activeJob.id}`}
            trailingIcon={<ArrowRight size={21} aria-hidden="true" />}
          >
            {bn.home.activeJobBannerAction}
          </Button>
        </Plate>
      )}

      {/* 2–5. Hero: Headline + short text, Switchboard Plate, Main button, Visit fee line */}
      <section className="sb-home-hero" aria-labelledby="home-headline">
        <div className="sb-home-intro">
          <h1 id="home-headline" className="sb-t-hero">
            {bn.home.headline}
          </h1>
          <p className="sb-soft">{bn.home.subtitle}</p>
        </div>

        <div className="sb-home-board">
          {error ? (
            <ErrorPlate message={error} onRetry={() => void loadCatalog()} />
          ) : (
            <Plate
              as="section"
              compact
              screws
              title={bn.home.problemsTitle}
              titleId="problems-heading"
              aria-labelledby="problems-heading"
            >
              {loading ? (
                <div className="sb-switches">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <SwitchTileSkeleton key={idx} />
                  ))}
                </div>
              ) : (
                <div className="sb-switches">
                  {problemTypes.map((pt) => (
                    <SwitchTile
                      key={pt.id}
                      to={`/request/problem?problem=${encodeURIComponent(pt.id)}`}
                      icon={<ProblemIcon icon={pt.icon} className="h-7 w-7" />}
                      name={pt.nameBn}
                      minPriceTk={pt.minPriceTk}
                      maxPriceTk={pt.maxPriceTk}
                      note={bn.common.decidedAfterInspection}
                    />
                  ))}
                </div>
              )}
            </Plate>
          )}
        </div>

        <div className="sb-home-cta">
          <Button
            variant="main"
            to="/request/problem"
            icon={<Search size={23} aria-hidden="true" />}
          >
            {bn.home.primaryCta}
          </Button>

          <p className="sb-home-fee-line">
            <strong>{bn.common.visitFee}</strong>
            <Price amount={visitFeeTk} variant="fee" />
            <span className="sb-small sb-soft">{bn.home.visitFeeShortNote}</span>
          </p>
        </div>
      </section>

      {/* 6. Three steps directly on the wall */}
      <section aria-labelledby="how-it-works-heading" className="sb-stack" style={{ gap: 16 }}>
        <h2 id="how-it-works-heading" className="sb-t-section">
          {bn.home.howItWorksTitle}
        </h2>
        <ol className="sb-home-steps">
          {bn.home.steps.map((step) => (
            <li key={step.num} className="sb-home-step">
              <span className="sb-home-step-num" aria-hidden="true">
                {step.num}
              </span>
              <div>
                <h3 className="sb-t-item">{step.title}</h3>
                <p className="sb-soft">{step.desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* 7. "কেন নিশ্চিন্ত থাকবেন": one plate with three rows */}
      <Plate
        title={bn.home.trustTitle}
        titleId="trust-heading"
        aria-labelledby="trust-heading"
      >
        <div className="sb-divider-list">
          {bn.home.trustPoints.map((point) => {
            const Icon = trustIcons[point.key];
            return (
              <div key={point.key} className="sb-trust-row">
                <Icon size={24} className="sb-trust-icon" aria-hidden="true" />
                <div>
                  <h3 className="sb-t-item">{point.title}</h3>
                  <p className="sb-soft">{point.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Plate>

      {/* 8. Help link */}
      <div>
        <TextLink to="/help" icon={<HelpCircle size={20} aria-hidden="true" />}>
          {bn.home.helpLinkText}
        </TextLink>
      </div>
    </div>
  );
}
