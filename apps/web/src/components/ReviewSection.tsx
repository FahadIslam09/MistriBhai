import { useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import {
  REVIEW_TAG_KEYS,
  formatBangladeshDate,
  type JobDetailDto,
  type ReviewTagKey,
} from "@mistribhai/shared";
import {
  Badge,
  Button,
  Field,
  Notice,
  Plate,
  SmallSwitch,
  StarPicker,
  StarRatingRow,
  TextLink,
} from "./ui";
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
      <Plate
        title={bn.review.submittedTitle}
        headerRight={
          <span className="sb-small sb-soft">
            {formatBangladeshDate(job.review.createdAt)}
          </span>
        }
        className="sb-stack"
      >
        <StarRatingRow stars={job.review.stars} />

        {job.review.tags.length > 0 && (
          <div className="sb-wrap">
            {job.review.tags.map((tag) => (
              <Badge key={tag} tone="good">
                {bn.reviewTags[tag] ?? tag}
              </Badge>
            ))}
          </div>
        )}

        {job.review.comment && <p>{job.review.comment}</p>}

        {job.electrician && (
          <div>
            <TextLink to={`/electricians/${job.electrician.id}`}>
              {bn.review.viewElectricianProfile}
            </TextLink>
          </div>
        )}
      </Plate>
    );
  }

  if (!job.canReview) {
    return null;
  }

  if (skipped) {
    return (
      <Plate className="sb-between">
        <span className="sb-soft">{bn.review.skippedNote}</span>
        <TextLink onClick={() => setSkipped(false)}>{bn.review.title}</TextLink>
      </Plate>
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
    <div id="review-section">
      <Plate title={bn.review.title} className="sb-stack">
        <p className="sb-soft">{bn.review.subtitle}</p>

        {error && <Notice tone="bad">{error}</Notice>}

        <form onSubmit={handleSubmit} className="sb-stack" noValidate>
          <fieldset
            className="sb-stack"
            style={{ border: 0, margin: 0, padding: 0, gap: 8 }}
          >
            <legend className="sb-label">
              {bn.review.starsLabel} ({bn.common.required})
            </legend>
            <StarPicker
              value={stars}
              onChange={(value) => {
                setStars(value);
                if (error) setError("");
              }}
            />
          </fieldset>

          <fieldset
            className="sb-stack"
            style={{ border: 0, margin: 0, padding: 0, gap: 8 }}
          >
            <legend className="sb-label">
              {bn.review.tagsLabel} ({bn.common.optional})
            </legend>
            <div className="sb-wrap">
              {REVIEW_TAG_KEYS.map((tagKey) => (
                <SmallSwitch
                  key={tagKey}
                  on={tags.includes(tagKey)}
                  onClick={() => toggleTag(tagKey)}
                >
                  {bn.reviewTags[tagKey]}
                </SmallSwitch>
              ))}
            </div>
          </fieldset>

          <Field
            id="review-comment"
            label={`${bn.review.commentLabel} (${bn.common.optional})`}
            multiline
            showCount
            maxLength={500}
            placeholder={bn.review.commentPlaceholder}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />

          <div className="sb-step-actions">
            <Button
              type="submit"
              variant="main"
              busy={submitting}
              busyText={bn.review.submitting}
              icon={<Star size={21} aria-hidden="true" />}
            >
              {bn.review.submitButton}
            </Button>
            <Button
              variant="quiet"
              disabled={submitting}
              onClick={() => setSkipped(true)}
            >
              {bn.review.skipButton}
            </Button>
          </div>
        </form>
      </Plate>
    </div>
  );
}
