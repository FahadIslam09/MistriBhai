import { XCircle } from "lucide-react";
import type { JobState } from "@mistribhai/shared";
import { bn } from "../i18n/bn";
import { Breakers, JobStatusBadge, Notice } from "./ui";

const JOB_STEPS = [
  { label: bn.states.searching },
  { label: bn.states.accepted },
  { label: bn.states.arrived },
  { label: bn.states.in_progress },
  { label: bn.states.awaiting_payment },
  { label: bn.states.completed },
] as const;

const STATE_STEP_NUMBER: Record<JobState, number> = {
  searching: 1,
  accepted: 2,
  arrived: 3,
  in_progress: 4,
  awaiting_payment: 5,
  completed: 6,
  expired: 0,
  cancelled: 0,
};

export function JobStateBadge({ state }: { state: JobState }) {
  return <JobStatusBadge state={state} />;
}

export function JobTimeline({
  state,
  hasPendingQuote = false,
}: {
  state: JobState;
  hasPendingQuote?: boolean;
}) {
  if (state === "expired" || state === "cancelled") {
    return (
      <Notice tone="bad" icon={<XCircle size={22} aria-hidden="true" />}>
        {bn.states[state]}
      </Notice>
    );
  }

  const currentStep = STATE_STEP_NUMBER[state];
  const currentLabel =
    hasPendingQuote && (state === "arrived" || state === "in_progress")
      ? bn.job.priceWaitingProgress
      : bn.states[state];

  return (
    <Breakers
      steps={JOB_STEPS}
      currentStep={currentStep}
      currentLabel={currentLabel}
      navLabel="কাজের অগ্রগতি"
    />
  );
}
