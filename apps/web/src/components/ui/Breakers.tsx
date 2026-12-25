import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { toBanglaDigits } from "@mistribhai/shared";

export interface BreakerStep {
  label: string;
  to?: string;
}

interface BreakersProps {
  steps: readonly BreakerStep[];
  /** 1-based current step index */
  currentStep: number;
  /** Optional override for the visible current step label (e.g., quote waiting) */
  currentLabel?: string;
  navLabel?: string;
  className?: string;
}

export function Breakers({
  steps,
  currentStep,
  currentLabel,
  navLabel = "অগ্রগতি",
  className = "",
}: BreakersProps) {
  const total = steps.length;
  const clamped = Math.max(1, Math.min(currentStep, total));
  const activeText = currentLabel ?? steps[clamped - 1]?.label ?? "";

  return (
    <nav aria-label={navLabel} className={`sb-progress ${className}`.trim()}>
      <ol
        className="sb-breakers"
        style={{ "--n": total } as CSSProperties}
      >
        {steps.map((step, idx) => {
          const stepNumber = idx + 1;
          const isOn = stepNumber <= clamped;
          const isCurrent = stepNumber === clamped;
          const isLinked = stepNumber < clamped && Boolean(step.to);

          // Screen-reader text inside element (NOT aria-label) per REDESIGN_PLAN section 5
          return (
            <li
              key={step.label}
              className={`${isOn ? "sb-on" : ""} ${isLinked ? "sb-breaker-linked" : ""}`.trim()}
              aria-current={isCurrent ? "step" : undefined}
            >
              {isLinked && step.to ? (
                <Link to={step.to} className="sb-breaker-link">
                  <span className="sr-only">{step.label}</span>
                  <span className="sb-lever" aria-hidden="true" />
                </Link>
              ) : (
                <>
                  <span className="sr-only">{step.label}</span>
                  <span className="sb-lever" aria-hidden="true" />
                </>
              )}
            </li>
          );
        })}
      </ol>

      <p className="sb-progress-caption">
        <span className="sb-soft">
          ধাপ {toBanglaDigits(clamped)} / {toBanglaDigits(total)}:
        </span>{" "}
        <strong>{activeText}</strong>
      </p>
    </nav>
  );
}
