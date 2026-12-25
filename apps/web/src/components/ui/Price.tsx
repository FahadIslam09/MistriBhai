import { toBanglaDigits } from "@mistribhai/shared";

export type PriceVariant = "list" | "fee" | "bill" | "total";

interface PriceSingleProps {
  amount: number;
  min?: undefined;
  max?: undefined;
  variant?: PriceVariant;
  className?: string;
  "data-testid"?: string;
}

interface PriceRangeProps {
  amount?: undefined;
  min: number;
  max: number;
  variant?: PriceVariant;
  className?: string;
  "data-testid"?: string;
}

export type PriceProps = PriceSingleProps | PriceRangeProps;

function formatNumberBn(n: number): string {
  const whole = Math.round(n);
  return toBanglaDigits(whole.toLocaleString("en-US"));
}

export function Price(props: PriceProps) {
  const { variant = "list", className = "", "data-testid": testId } = props;

  let valueText: string;
  let isLongTotal = false;

  if (props.amount !== undefined) {
    const whole = Math.round(props.amount);
    valueText = formatNumberBn(whole);
    if (variant === "total" && Math.abs(whole) >= 100000) {
      isLongTotal = true;
    }
  } else {
    valueText = `${formatNumberBn(props.min)} – ${formatNumberBn(props.max)}`;
  }

  const variantClass =
    variant === "fee"
      ? "sb-price-fee"
      : variant === "bill"
        ? "sb-price-bill"
        : variant === "total"
          ? isLongTotal
            ? "sb-price-total sb-price-total-long"
            : "sb-price-total"
          : "";

  // Zero space character between ৳ and digits — gap is created purely in CSS (0.16em)
  // so textContent stays exactly "৳৮০০" and copying yields a clean number.
  return (
    <span
      data-testid={testId}
      className={`sb-price ${variantClass} ${className}`.trim()}
    >
      <span className="sb-tk">৳</span>
      <span>{valueText}</span>
    </span>
  );
}
