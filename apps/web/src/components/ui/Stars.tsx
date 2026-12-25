import { Star } from "lucide-react";
import { formatRating, toBanglaDigits } from "@mistribhai/shared";
import { bn } from "../../i18n/bn";
import { Badge } from "./Badge";

interface StarRatingSummaryProps {
  average: number | null;
  count: number;
}

export function StarRatingSummary({ average, count }: StarRatingSummaryProps) {
  if (count < 3 || average === null) {
    return <Badge>{bn.common.newBadge}</Badge>;
  }
  return (
    <span className="sb-stars">
      <Star size={22} className="sb-star-full" aria-hidden="true" />
      <strong>{formatRating(average)}</strong>
      <span className="sb-soft">
        ({toBanglaDigits(count)}টি রিভিউ)
      </span>
    </span>
  );
}

interface StarRatingRowProps {
  stars: number;
}

export function StarRatingRow({ stars }: StarRatingRowProps) {
  return (
    <span
      className="sb-stars"
      role="img"
      aria-label={`৫ এর মধ্যে ${toBanglaDigits(stars)}`}
    >
      {[1, 2, 3, 4, 5].map((idx) => (
        <Star
          key={idx}
          size={22}
          className={idx <= stars ? "sb-star-full" : "sb-star"}
          aria-hidden="true"
        />
      ))}
      <strong>{toBanglaDigits(stars)}/৫</strong>
    </span>
  );
}

interface StarPickerProps {
  value: number;
  onChange: (stars: number) => void;
}

export function StarPicker({ value, onChange }: StarPickerProps) {
  return (
    <div className="sb-star-pick">
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= value;
        return (
          <button
            key={n}
            type="button"
            aria-label={`${toBanglaDigits(n)} স্টার`}
            aria-pressed={value === n}
            onClick={() => onChange(n)}
          >
            <Star
              size={30}
              className={filled ? "sb-star-full" : "sb-star"}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
}
