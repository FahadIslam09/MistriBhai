import { useState } from "react";
import { Banknote, Clock, Info, Smartphone } from "lucide-react";
import {
  formatTaka,
  type JobDetailDto,
  type PaymentMethod,
} from "@mistribhai/shared";
import { bn } from "../i18n/bn";

interface PaymentSectionProps {
  job: JobDetailDto;
}

export function PaymentSection({ job }: PaymentSectionProps) {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>("cash");

  const isVisitOnly = job.outcome === "visit_only";
  const totalAmount = job.finalAmountTk ?? (isVisitOnly ? job.visitFeeTk : job.approvedTotalTk);
  const paymentNumber = job.electrician?.paymentNumber ?? "01XXXXXXXXX";

  return (
    <section className="space-y-5 rounded-2xl border-2 border-amber-300 bg-[var(--bg-surface)] p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <Banknote className="h-6 w-6 text-[var(--brand-primary)]" aria-hidden="true" />
        <h2 className="text-xl font-bold text-[var(--ink-primary)]">
          {bn.payment.title}
        </h2>
      </div>

      {/* Bill breakdown */}
      <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4">
        {isVisitOnly ? (
          <div className="flex items-center justify-between py-3 text-base">
            <span className="text-[var(--ink-muted)]">{bn.common.visitFee}</span>
            <span className="font-semibold text-[var(--ink-primary)]">
              {formatTaka(job.visitFeeTk)}
            </span>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between py-3 text-base">
              <span className="text-[var(--ink-muted)]">{bn.common.labour}</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {formatTaka(job.approvedLabourTk)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3 text-base">
              <span className="text-[var(--ink-muted)]">
                {bn.common.materials}
              </span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {formatTaka(job.approvedMaterialsTk)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3 text-sm">
              <span className="text-[var(--ink-muted)]">
                {bn.common.visitFee}
              </span>
              <span className="font-medium text-[var(--brand-primary)]">
                {bn.payment.visitFeeWaived}
              </span>
            </div>
          </>
        )}
        <div className="flex items-center justify-between py-3.5 text-lg">
          <span className="font-bold text-[var(--ink-primary)]">
            {bn.common.total}
          </span>
          <span
            data-testid="payment-bill-total"
            className="text-2xl font-bold text-[var(--brand-primary)]"
          >
            {formatTaka(totalAmount)}
          </span>
        </div>
      </div>

      {/* Payment method instructions selector (changes instructions only) */}
      <fieldset className="space-y-3">
        <legend className="text-sm font-bold text-[var(--ink-primary)]">
          {bn.payment.chooseMethodLabel}
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {(["cash", "bkash", "nagad"] as const).map((method) => {
            const active = selectedMethod === method;
            return (
              <button
                key={method}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedMethod(method)}
                className={`min-h-[46px] rounded-xl border-2 px-1.5 py-2 text-xs font-bold leading-snug transition-colors sm:px-2 sm:text-sm ${
                  active
                    ? "border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-primary)]"
                    : "border-[var(--border-subtle)] bg-white text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {bn.common[method]}
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-sm">
          {selectedMethod === "cash" ? (
            <p className="text-[var(--ink-primary)]">
              {bn.payment.cashInstruction(formatTaka(totalAmount))}
            </p>
          ) : (
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                <Smartphone className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>
                  {selectedMethod === "bkash"
                    ? bn.payment.bkashInstruction
                    : bn.payment.nagadInstruction}
                </span>
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3.5 py-2.5 border border-[var(--border-subtle)]">
                <span className="text-xs text-[var(--ink-muted)]">
                  {bn.payment.electricianNumberLabel}
                </span>
                <span className="text-lg font-bold tracking-wider text-[var(--ink-primary)] tabular-nums">
                  {paymentNumber}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3.5 py-2.5 border border-[var(--border-subtle)]">
                <span className="text-xs text-[var(--ink-muted)]">
                  {bn.payment.amountToSendLabel}
                </span>
                <span className="text-lg font-bold text-[var(--brand-primary)]">
                  {formatTaka(totalAmount)}
                </span>
              </div>
            </div>
          )}
        </div>
      </fieldset>

      {/* Clear demo payment note (Part D exact wording) */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-[var(--amber-tint)] p-3.5 text-sm font-semibold text-[var(--amber-ink)]">
        <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{bn.messages.demoPayment}</span>
      </div>

      {/* Waiting for electrician to confirm */}
      <div className="flex items-center gap-2.5 rounded-xl bg-[var(--brand-tint)] p-4 text-sm font-bold text-[var(--brand-primary)]">
        <Clock className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{bn.payment.waitingElectricianConfirm}</span>
      </div>
    </section>
  );
}
