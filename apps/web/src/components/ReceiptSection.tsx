import { Link } from "react-router-dom";
import { CheckCircle2, Receipt } from "lucide-react";
import {
  formatBangladeshDateTime,
  formatTaka,
  toBanglaDigits,
  type JobDetailDto,
} from "@mistribhai/shared";
import { bn } from "../i18n/bn";

interface ReceiptSectionProps {
  job: JobDetailDto;
}

export function ReceiptSection({ job }: ReceiptSectionProps) {
  const isVisitOnly = job.outcome === "visit_only";
  const paidAmount = job.payment?.amountTk ?? job.finalAmountTk ?? 0;
  const methodLabel = job.payment ? bn.common[job.payment.method] : "—";
  const paidDate = job.payment?.confirmedAt ?? job.completedAt ?? job.createdAt;

  return (
    <section
      aria-labelledby="receipt-heading"
      className="space-y-4 rounded-2xl border border-emerald-200 bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="receipt-heading"
          className="flex items-center gap-2 text-xl font-bold text-[var(--brand-primary)]"
        >
          <Receipt className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{bn.receipt.title}</span>
        </h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-tint)] px-3 py-1 text-xs font-bold text-[var(--brand-primary)]">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>{bn.receipt.paidBadge}</span>
        </span>
      </div>

      <dl className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 text-sm sm:text-base">
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="text-[var(--ink-muted)]">{bn.receipt.jobNumber}</dt>
          <dd className="font-semibold text-[var(--ink-primary)]">
            #{toBanglaDigits(job.jobNumber)}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="text-[var(--ink-muted)]">{bn.receipt.date}</dt>
          <dd className="font-semibold text-[var(--ink-primary)]">
            {formatBangladeshDateTime(paidDate)}
          </dd>
        </div>

        {job.electrician && (
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="text-[var(--ink-muted)]">{bn.receipt.electrician}</dt>
            <dd>
              <Link
                to={`/electricians/${job.electrician.id}`}
                className="font-semibold text-[var(--brand-primary)] hover:underline"
              >
                {job.electrician.name}
              </Link>
            </dd>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="text-[var(--ink-muted)]">{bn.receipt.problem}</dt>
          <dd className="font-semibold text-[var(--ink-primary)]">
            {job.problemType.nameBn}
          </dd>
        </div>

        {isVisitOnly ? (
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="text-[var(--ink-muted)]">{bn.common.visitFee}</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatTaka(job.visitFeeTk)}
            </dd>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-[var(--ink-muted)]">{bn.common.labour}</dt>
              <dd className="font-semibold text-[var(--ink-primary)]">
                {formatTaka(job.approvedLabourTk)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-[var(--ink-muted)]">{bn.common.materials}</dt>
              <dd className="font-semibold text-[var(--ink-primary)]">
                {formatTaka(job.approvedMaterialsTk)}
              </dd>
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="text-[var(--ink-muted)]">{bn.receipt.method}</dt>
          <dd className="font-semibold text-[var(--ink-primary)]">
            {methodLabel}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3 py-3.5 text-base sm:text-lg">
          <dt className="font-bold text-[var(--ink-primary)]">
            {bn.receipt.amountPaid}
          </dt>
          <dd
            data-testid="receipt-amount"
            className="text-xl font-bold text-[var(--brand-primary)]"
          >
            {formatTaka(paidAmount)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
