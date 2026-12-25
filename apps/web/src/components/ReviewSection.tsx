import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Star } from "lucide-react";
import {
  REVIEW_TAG_KEYS,
  formatBangladeshDate,
  toBanglaDigits,
  type JobDetailDto,
  type ReviewTagKey,
} from "@mistribhai/shared";
import { bn } from "../i18n/bn";
import { ApiError, apiFetch } from "../lib/api";

interface ReviewSectionProps {
  job: JobDetailDto;
  onJobUpdated: (job: JobDetailDto) => void;
}

export function ReviewSection({ job, onJobUpdated }: ReviewSectionProps) {
  const [stars, setStars] = useState<number>(0);
  const [tags, setTags] = useState<ReviewTagKey[]>([]);
  const [comment, setComment] = useState("");
  const [skipped, setSkipped] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Show saved review if already submitted
  if (job.review) {
    return (
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--brand-primary)]">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <span>{bn.review.submittedTitle}</span>
          </h2>
          <span className="text-xs text-[var(--ink-muted)]">
            {formatBangladeshDate(job.review.createdAt)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`h-5 w-5 ${
                i < job.review!.stars
                  ? "fill-amber-400 text-amber-500"
                  : "text-slate-300"
              }`}
              aria-hidden="true"
            />
          ))}
          <span className="ml-1.5 text-sm font-bold text-[var(--ink-primary)]">
            {toBanglaDigits(job.review.stars)}/৫
          </span>
        </div>

        {job.review.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {job.review.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-[var(--brand-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-primary)]"
              >
                {bn.reviewTags[tag] ?? tag}
              </span>
            ))}
          </div>
        )}

        {job.review.comment && (
          <p className="text-sm text-[var(--ink-primary)]">
            {job.review.comment}
          </p>
        )}

        {job.electrician && (
          <p className="pt-1 text-sm">
            <Link
              to={`/electricians/${job.electrician.id}`}
              className="font-semibold text-[var(--brand-primary)] hover:underline"
            >
              {bn.review.viewElectricianProfile}
            </Link>
          </p>
        )}
      </section>
    );
  }

  if (!job.canReview) {
    return null;
  }

  if (skipped) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-sm">
        <span className="text-[var(--ink-muted)]">{bn.review.skippedNote}</span>
        <button
          type="button"
          onClick={() => setSkipped(false)}
          className="font-semibold text-[var(--brand-primary)] hover:underline"
        >
          {bn.review.title}
        </button>
      </section>
    );
  }

  function toggleTag(tag: ReviewTagKey) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (stars < 1 || stars > 5) {
      setError(bn.review.starsRequiredError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ job: JobDetailDto }>(
        `/api/jobs/${job.id}/review`,
        {
          method: "POST",
          body: JSON.stringify({ stars, tags, comment }),
        }
      );
      onJobUpdated(res.job);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : bn.common.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="review-section"
      className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div>
        <h2 className="text-xl font-bold text-[var(--ink-primary)]">
          {bn.review.title}
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          {bn.review.subtitle}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--danger-tint)] p-3 text-sm font-medium text-[var(--danger)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Star selector */}
        <fieldset>
          <legend className="text-sm font-semibold text-[var(--ink-primary)]">
            {bn.review.starsLabel} ({bn.common.required})
          </legend>
          <div className="mt-2 flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((value) => {
              const filled = value <= stars;
              return (
                <button
                  key={value}
                  type="button"
                  aria-label={`${toBanglaDigits(value)} স্টার`}
                  aria-pressed={stars === value}
                  onClick={() => {
                    setStars(value);
                    if (error) setError("");
                  }}
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white hover:bg-[var(--amber-tint)]/40"
                >
                  <Star
                    className={`h-7 w-7 ${
                      filled
                        ? "fill-amber-400 text-amber-500"
                        : "text-slate-300"
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Optional tags */}
        <fieldset>
          <legend className="text-sm font-semibold text-[var(--ink-primary)]">
            {bn.review.tagsLabel} ({bn.common.optional})
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {REVIEW_TAG_KEYS.map((tagKey) => {
              const selected = tags.includes(tagKey);
              return (
                <button
                  key={tagKey}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleTag(tagKey)}
                  className={`min-h-[42px] rounded-full border-2 px-4 py-1.5 text-sm font-semibold transition-colors ${
                    selected
                      ? "border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-primary)]"
                      : "border-[var(--border-subtle)] bg-white text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {bn.reviewTags[tagKey]}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Optional comment */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="review-comment"
              className="text-sm font-semibold text-[var(--ink-primary)]"
            >
              {bn.review.commentLabel} ({bn.common.optional})
            </label>
            <span className="text-xs text-[var(--ink-muted)] tabular-nums">
              {toBanglaDigits(comment.length)}/{toBanglaDigits(500)}
            </span>
          </div>
          <textarea
            id="review-comment"
            rows={3}
            maxLength={500}
            placeholder={bn.review.commentPlaceholder}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-white px-3.5 py-2.5 text-base text-[var(--ink-primary)] placeholder:text-slate-400 focus:border-[var(--brand-primary)]"
          />
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-base font-bold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            <Star className="h-5 w-5" aria-hidden="true" />
            <span>{submitting ? bn.review.submitting : bn.review.submitButton}</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => setSkipped(true)}
            className="min-h-[48px] rounded-xl border border-[var(--border-subtle)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
          >
            {bn.review.skipButton}
          </button>
        </div>
      </form>
    </section>
  );
}
