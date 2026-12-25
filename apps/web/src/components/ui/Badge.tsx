import type { ReactNode } from "react";
import {
  Banknote,
  CheckCircle2,
  Clock,
  Search,
  UserCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import type { JobState } from "@mistribhai/shared";
import { bn } from "../../i18n/bn";

export type BadgeTone = "plain" | "good" | "warn" | "bad";

interface BadgeProps {
  tone?: BadgeTone;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Badge({
  tone = "plain",
  icon,
  className = "",
  children,
}: BadgeProps) {
  const toneClass = tone === "plain" ? "" : `sb-badge-${tone}`;
  return (
    <span className={`sb-badge ${toneClass} ${className}`.trim()}>
      {icon}
      <span>{children}</span>
    </span>
  );
}

const JOB_STATE_META: Record<
  JobState,
  { tone: BadgeTone; Icon: typeof Clock }
> = {
  searching: { tone: "good", Icon: Clock },
  accepted: { tone: "good", Icon: UserCheck },
  arrived: { tone: "good", Icon: Search },
  in_progress: { tone: "good", Icon: Wrench },
  awaiting_payment: { tone: "warn", Icon: Banknote },
  completed: { tone: "good", Icon: CheckCircle2 },
  expired: { tone: "bad", Icon: XCircle },
  cancelled: { tone: "bad", Icon: XCircle },
};

export function JobStatusBadge({
  state,
  className = "",
}: {
  state: JobState;
  className?: string;
}) {
  const { tone, Icon } = JOB_STATE_META[state];
  return (
    <Badge
      tone={tone}
      icon={<Icon size={18} aria-hidden="true" />}
      className={className}
    >
      {bn.states[state]}
    </Badge>
  );
}
