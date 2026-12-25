import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  ClipboardList,
  KeyRound,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { formatTaka, type ProblemTypeDto } from "@mistribhai/shared";
import { ProblemIcon } from "../components/ProblemIcon";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

interface CatalogResponse {
  problemTypes: ProblemTypeDto[];
  settings: {
    visitFeeTk: number;
  };
}

export function HelpPage() {
  const [problemTypes, setProblemTypes] = useState<ProblemTypeDto[]>([]);
  const [visitFeeTk, setVisitFeeTk] = useState<number>(150);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-[var(--ink-primary)] sm:text-3xl">
          {bn.help.title}
        </h1>
        <p className="mt-1.5 text-base text-[var(--ink-muted)]">
          {bn.help.subtitle}
        </p>
      </header>

      {/* Electrical safety callout (prominent) */}
      <section
        aria-labelledby="safety-heading"
        className="rounded-xl border-2 border-red-300 bg-[var(--danger-tint)] p-5 sm:p-6"
      >
        <h2
          id="safety-heading"
          className="flex items-center gap-2 text-lg font-bold text-[var(--danger)]"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{bn.help.safetyTitle}</span>
        </h2>
        <p className="mt-2 text-base font-bold text-[var(--danger)]">
          {bn.messages.safety}
        </p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-red-950 sm:text-base">
          {bn.help.safetyTips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--ink-primary)]">
          <ClipboardList className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>{bn.help.howItWorksTitle}</span>
        </h2>
        <ol className="mt-4 space-y-3 text-sm text-[var(--ink-primary)] sm:text-base">
          {bn.help.howItWorksItems.map((item, idx) => (
            <li key={item} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--brand-tint)] text-xs font-bold text-[var(--brand-primary)]">
                {["১", "২", "৩", "৪"][idx]}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Pricing & visit fee */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--ink-primary)]">
          <Banknote className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>{bn.help.pricingTitle}</span>
        </h2>
        <p className="mt-3 text-sm text-[var(--ink-primary)] sm:text-base">
          {bn.help.visitFeeExplain(formatTaka(visitFeeTk))}
        </p>
        <p className="mt-2 text-sm text-[var(--ink-muted)] sm:text-base">
          {bn.help.visitOnlyExplain}
        </p>

        <div className="mt-5">
          <h3 className="text-base font-bold text-[var(--ink-primary)]">
            {bn.help.priceRangeTitle}
          </h3>
          <p className="mt-1 text-xs text-[var(--ink-muted)] sm:text-sm">
            {bn.help.priceRangeNote}
          </p>

          {loading && (
            <div className="mt-3 flex items-center gap-2 text-sm text-[var(--ink-muted)]">
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{bn.common.loading}</span>
            </div>
          )}

          {!loading && error && (
            <div className="mt-3 rounded-lg bg-[var(--danger-tint)] p-3 text-sm text-[var(--danger)]">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadCatalog()}
                className="mt-2 font-semibold underline"
              >
                {bn.common.retry}
              </button>
            </div>
          )}

          {!loading && !error && (
            <div className="mt-3 divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
              {problemTypes.map((pt) => (
                <div
                  key={pt.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:text-base"
                >
                  <span className="flex items-center gap-2.5 font-medium text-[var(--ink-primary)]">
                    <ProblemIcon
                      icon={pt.icon}
                      className="h-4 w-4 text-[var(--brand-primary)]"
                    />
                    <span>{pt.nameBn}</span>
                  </span>
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {pt.minPriceTk !== null && pt.maxPriceTk !== null
                      ? `${formatTaka(pt.minPriceTk)} – ${formatTaka(pt.maxPriceTk)}`
                      : bn.common.decidedAfterInspection}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Start and finish codes */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--ink-primary)]">
          <KeyRound className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>{bn.help.codesTitle}</span>
        </h2>
        <div className="mt-3 space-y-3 text-sm text-[var(--ink-primary)] sm:text-base">
          <p>{bn.help.startCodeExplain}</p>
          <p>{bn.help.finishCodeExplain}</p>
        </div>
      </section>

      {/* What "Verified" means */}
      <section className="rounded-xl border border-amber-300 bg-[var(--amber-tint)] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--amber-ink)]">
          <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{bn.help.verifiedTitle}</span>
        </h2>
        <p className="mt-2 text-sm text-[var(--amber-ink)] sm:text-base">
          {bn.help.verifiedExplain}
        </p>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[var(--brand-primary)]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>{bn.common.verified}</span>
        </div>
      </section>

      <div className="pt-2">
        <Link
          to="/request/problem"
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)] sm:w-auto"
        >
          <Search className="h-5 w-5" aria-hidden="true" />
          <span>{bn.help.ctaButton}</span>
        </Link>
      </div>
    </div>
  );
}
