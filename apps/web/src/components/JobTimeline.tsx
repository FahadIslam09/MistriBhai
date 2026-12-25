import {
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Search,
  UserCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import type { JobState } from "@mistribhai/shared";
import { bn } from "../i18n/bn";

const TIMELINE_STAGES: Array<{
  state: JobState;
  label: string;
}> = [
  { state: "searching", label: "অপেক্ষা" },
  { state: "accepted", label: "আসছেন" },
  { state: "arrived", label: "পরীক্ষা" },
  { state: "in_progress", label: "কাজ চলছে" },
  { state: "awaiting_payment", label: "পেমেন্ট" },
  { state: "completed", label: "সম্পন্ন" },
];

const STATE_INDEX: Record<JobState, number> = {
  searching: 0,
  accepted: 1,
  arrived: 2,
  in_progress: 3,
  awaiting_payment: 4,
  completed: 5,
  expired: -1,
  cancelled: -1,
};

export function JobStateBadge({ state }: { state: JobState }) {
  const iconMap: Record<JobState, typeof Clock> = {
    searching: Clock,
    accepted: UserCheck,
    arrived: Search,
    in_progress: Wrench,
    awaiting_payment: Banknote,
    completed: CheckCircle2,
    expired: XCircle,
    cancelled: XCircle,
  };
  const Icon = iconMap[state];

  const tone =
    state === "completed"
      ? "bg-[var(--brand-tint)] text-[var(--brand-primary)] border-emerald-200"
      : state === "expired" || state === "cancelled"
        ? "bg-[var(--danger-tint)] text-[var(--danger)] border-red-200"
        : state === "awaiting_payment"
          ? "bg-[var(--amber-tint)] text-[var(--amber-ink)] border-amber-300"
          : "bg-[var(--brand-tint)] text-[var(--brand-primary)] border-emerald-200";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold ${tone}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{bn.states[state]}</span>
    </span>
  );
}

export function JobTimeline({ state }: { state: JobState }) {
  const currentIdx = STATE_INDEX[state];
  const isTerminalEnded = state === "expired" || state === "cancelled";

  if (isTerminalEnded) {
    return (
      <div className="rounded-xl border border-red-200 bg-[var(--danger-tint)] px-4 py-3">
        <JobStateBadge state={state} />
      </div>
    );
  }

  return (
    <nav aria-label="কাজের অগ্রগতি" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <JobStateBadge state={state} />
      </div>
      <ol className="grid grid-cols-6 gap-1">
        {TIMELINE_STAGES.map((stage, idx) => {
          const isDone = idx < currentIdx || state === "completed";
          const isCurrent = idx === currentIdx && state !== "completed";
          return (
            <li
              key={stage.state}
              aria-current={isCurrent ? "step" : undefined}
              className="flex flex-col items-center gap-1 text-center"
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  isDone
                    ? "bg-[var(--brand-primary)] text-white"
                    : isCurrent
                      ? "border-2 border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-primary)]"
                      : "border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]"
                }`}
              >
                {isDone ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  ["১", "২", "৩", "৪", "৫", "৬"][idx]
                )}
              </span>
              <span
                className={`min-w-0 break-words text-[10px] leading-tight sm:text-xs ${
                  isCurrent || isDone
                    ? "font-semibold text-[var(--ink-primary)]"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                {stage.label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
