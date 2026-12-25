import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { toBanglaDigits } from "@mistribhai/shared";
import { bn } from "../i18n/bn";

interface RequestProgressProps {
  currentStep: 1 | 2 | 3 | 4;
}

export function RequestProgress({ currentStep }: RequestProgressProps) {
  return (
    <nav aria-label="অনুরোধের ধাপ" className="mb-6">
      <ol className="grid grid-cols-4 gap-2">
        {bn.request.steps.map((step) => {
          const isDone = step.id < currentStep;
          const isCurrent = step.id === currentStep;

          const content = (
            <div className="flex flex-col items-center gap-1.5 text-center">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                  isDone
                    ? "bg-[var(--brand-primary)] text-white"
                    : isCurrent
                      ? "border-2 border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-primary)]"
                      : "border border-[var(--border-subtle)] bg-white text-[var(--ink-muted)]"
                }`}
              >
                {isDone ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  toBanglaDigits(step.id)
                )}
              </span>
              <span
                className={`text-xs font-semibold leading-tight sm:text-sm ${
                  isCurrent
                    ? "text-[var(--brand-primary)]"
                    : isDone
                      ? "text-[var(--ink-primary)]"
                      : "text-[var(--ink-muted)]"
                }`}
              >
                {step.label}
              </span>
            </div>
          );

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? "step" : undefined}
            >
              {isDone ? (
                <Link
                  to={step.path}
                  className="block rounded-lg p-1 hover:bg-[var(--bg-subtle)]"
                >
                  {content}
                </Link>
              ) : (
                <div className="p-1">{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
