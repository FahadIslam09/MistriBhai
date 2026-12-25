import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  RefreshCw,
  ShieldCheck,
  Star,
  UserCheck,
  Wrench,
} from "lucide-react";
import {
  formatBangladeshDate,
  formatRating,
  formatTaka,
  toBanglaDigits,
  type ElectricianProfileDto,
  type ProblemTypeDto,
} from "@mistribhai/shared";
import {
  isStep1Complete,
  isStep2Complete,
  useRequestDraft,
} from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

export function ElectricianProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { draft, updateDraft } = useRequestDraft();
  const navigate = useNavigate();

  const [electrician, setElectrician] = useState<ElectricianProfileDto | null>(null);
  const [problemTypes, setProblemTypes] = useState<ProblemTypeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const [profRes, catRes] = await Promise.all([
        apiFetch<{ electrician: ElectricianProfileDto }>(
          `/api/electricians/${encodeURIComponent(id)}`
        ),
        apiFetch<{ problemTypes: ProblemTypeDto[] }>("/api/catalog"),
      ]);
      setElectrician(profRes.electrician);
      setProblemTypes(catRes.problemTypes);
    } catch (err) {
      setError(err instanceof Error ? err.message : bn.common.networkError);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  function handleRequestElectrician() {
    if (!electrician) return;
    updateDraft({ electricianId: electrician.id });
    if (isStep1Complete(draft) && isStep2Complete(draft)) {
      navigate("/request/confirm");
    } else if (!isStep1Complete(draft)) {
      navigate("/request/problem");
    } else {
      navigate("/request/location");
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-2xl items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-base text-[var(--ink-muted)]">
        <RefreshCw className="h-5 w-5 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
        <span>{bn.common.loading}</span>
      </div>
    );
  }

  if (error || !electrician) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-[var(--danger-tint)] p-6">
        <p className="flex items-center gap-2 text-base font-medium text-[var(--danger)]">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error || bn.notFound.title}</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadProfile()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{bn.common.retry}</span>
          </button>
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-white px-4 py-2 text-sm font-semibold text-[var(--ink-primary)]"
          >
            {bn.notFound.backHome}
          </Link>
        </div>
      </div>
    );
  }

  const skillNameMap = new Map(problemTypes.map((p) => [p.id, p.nameBn]));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-primary)] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{bn.common.back}</span>
      </button>

      {/* Profile Header */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7">
        <div className="flex items-start gap-4">
          <img
            src={electrician.photoUrl}
            alt={electrician.name}
            className="h-24 w-24 shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--brand-tint)] object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
                {electrician.name}
              </h1>
              {electrician.isVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-primary)]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{bn.common.verified}</span>
                </span>
              )}
              {electrician.isSample && (
                <span className="inline-flex items-center rounded-full bg-[var(--amber-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--amber-ink)]">
                  {bn.common.sampleData}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-primary)]">
                <Star
                  className="h-4 w-4 fill-amber-400 text-amber-500"
                  aria-hidden="true"
                />
                {electrician.ratingCount >= 3 && electrician.ratingAverage !== null ? (
                  <>
                    <span>{formatRating(electrician.ratingAverage)}</span>
                    <span className="font-normal text-[var(--ink-muted)]">
                      {bn.request.electrician.reviewsCount(
                        toBanglaDigits(electrician.ratingCount)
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
                    toBanglaDigits(electrician.yearsExperience)
                  )}
                </span>
              </span>
            </div>

            <p className="mt-2 text-sm text-[var(--ink-muted)]">
              {bn.common.visitFee}:{" "}
              <span className="font-bold text-[var(--ink-primary)]">
                {formatTaka(electrician.visitFeeTk)}
              </span>{" "}
              ({bn.messages.visitFeeNote})
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRequestElectrician}
          className="mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)]"
        >
          <UserCheck className="h-5 w-5" aria-hidden="true" />
          <span>{bn.request.profile.requestThis}</span>
        </button>
      </section>

      {/* Skills */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--ink-primary)]">
          <Wrench className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>{bn.request.profile.skillsTitle}</span>
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {electrician.skills.map((skillId) => (
            <span
              key={skillId}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm font-medium text-[var(--ink-primary)]"
            >
              {skillNameMap.get(skillId) ?? skillId}
            </span>
          ))}
        </div>
      </section>

      {/* Reviews */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[var(--ink-primary)]">
          {bn.request.profile.reviewsTitle} (
          {toBanglaDigits(electrician.reviews.length)})
        </h2>

        {electrician.reviews.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--ink-muted)]">
            {bn.request.profile.noReviews}
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[var(--border-subtle)]">
            {electrician.reviews.map((rev) => (
              <article key={rev.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {rev.reviewerName}
                    </span>
                    {rev.isSample && (
                      <span className="rounded-full bg-[var(--amber-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--amber-ink)]">
                        {bn.common.sampleData}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[var(--ink-muted)]">
                    {formatBangladeshDate(rev.createdAt)}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center gap-1 text-amber-500">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-4 w-4 ${
                        i < rev.stars ? "fill-amber-400 text-amber-500" : "text-slate-300"
                      }`}
                      aria-hidden="true"
                    />
                  ))}
                  <span className="ml-1 text-xs font-semibold text-[var(--ink-primary)]">
                    {toBanglaDigits(rev.stars)}/৫
                  </span>
                </div>

                {rev.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {rev.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-[var(--brand-tint)] px-2.5 py-0.5 text-xs font-medium text-[var(--brand-primary)]"
                      >
                        {bn.reviewTags[tag] ?? tag}
                      </span>
                    ))}
                  </div>
                )}

                {rev.comment && (
                  <p className="mt-2 text-sm text-[var(--ink-primary)]">
                    {rev.comment}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
