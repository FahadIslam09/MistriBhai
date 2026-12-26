import {
  formatBangladeshDateTime,
  formatTaka,
  type JobEventDto,
} from "@mistribhai/shared";
import { bn } from "../i18n/bn";
import { Timeline } from "./ui";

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
    case "job_cancelled": {
      const reason =
        typeof details.reason === "string" ? details.reason.trim() : "";
      return reason
        ? `${bn.timelineEvents.job_cancelled} (${reason})`
        : bn.timelineEvents.job_cancelled;
    }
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
      const methodKey = String(details.method ?? "cash") as
        | "cash"
        | "bkash"
        | "nagad";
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
  const entries = events.map((ev) => ({
    id: ev.id,
    text: describeEvent(ev),
    time: formatBangladeshDateTime(ev.createdAt),
  }));

  return <Timeline title={bn.timelineEvents.heading} entries={entries} />;
}
