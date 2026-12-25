import { Clock } from "lucide-react";
import {
  formatBangladeshDateTime,
  formatTaka,
  type JobEventDto,
} from "@mistribhai/shared";
import { bn } from "../i18n/bn";

interface JobEventsTimelineProps {
  events: JobEventDto[];
}

function describeEvent(ev: JobEventDto): string {
  const details = ev.details ?? {};
  switch (ev.eventType) {
    case "job_requested":
      return bn.timelineEvents.job_requested;
    case "job_accepted":
      return bn.timelineEvents.job_accepted;
    case "offer_declined":
      return bn.timelineEvents.offer_declined;
    case "job_expired":
      return bn.timelineEvents.job_expired;
    case "job_cancelled":
      return bn.timelineEvents.job_cancelled;
    case "job_arrived":
      return bn.timelineEvents.job_arrived;
    case "start_code_regenerated":
      return bn.timelineEvents.start_code_regenerated;
    case "finish_code_regenerated":
      return bn.timelineEvents.finish_code_regenerated;
    case "quote_sent": {
      const total = Number(details.totalTk ?? 0);
      return details.isExtra
        ? bn.timelineEvents.extra_quote_sent(formatTaka(total))
        : bn.timelineEvents.quote_sent(formatTaka(total));
    }
    case "quote_approved": {
      const total = Number(details.totalTk ?? 0);
      return bn.timelineEvents.quote_approved(formatTaka(total));
    }
    case "quote_rejected":
      return bn.timelineEvents.quote_rejected;
    case "visit_ended": {
      const amt = Number(details.finalAmountTk ?? 0);
      return bn.timelineEvents.visit_ended(formatTaka(amt));
    }
    case "job_finished": {
      const amt = Number(details.finalAmountTk ?? 0);
      return bn.timelineEvents.job_finished(formatTaka(amt));
    }
    case "payment_confirmed": {
      const amt = Number(details.amountTk ?? 0);
      const methodKey = String(details.method ?? "cash") as "cash" | "bkash" | "nagad";
      const methodBn = bn.common[methodKey] ?? bn.common.cash;
      return bn.timelineEvents.payment_confirmed(formatTaka(amt), methodBn);
    }
    case "review_submitted":
      return bn.timelineEvents.review_submitted;
    default:
      return ev.eventType;
  }
}

export function JobEventsTimeline({ events }: JobEventsTimelineProps) {
  if (events.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <h2 className="flex items-center gap-2 text-base font-bold text-[var(--ink-primary)]">
        <Clock className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
        <span>{bn.timelineEvents.heading}</span>
      </h2>

      <ol className="mt-4 space-y-3 border-l-2 border-[var(--border-subtle)] pl-4">
        {events.map((ev) => (
          <li key={ev.id} className="relative">
            <span
              className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--brand-primary)]"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-[var(--ink-primary)]">
              {describeEvent(ev)}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              {formatBangladeshDateTime(ev.createdAt)}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
