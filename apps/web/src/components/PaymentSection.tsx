import { useState } from "react";
import { Clock, Info } from "lucide-react";
import {
  formatTaka,
  type JobDetailDto,
  type PaymentMethod,
} from "@mistribhai/shared";
import {
  Bill,
  Notice,
  PhoneNumber,
  Plate,
  SmallSwitch,
  type BillRowItem,
} from "./ui";
import { bn } from "../i18n/bn";

interface PaymentSectionProps {
  job: JobDetailDto;
}

export function PaymentSection({ job }: PaymentSectionProps) {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>("cash");

  const isVisitOnly = job.outcome === "visit_only";
  const totalAmount =
    job.finalAmountTk ?? (isVisitOnly ? job.visitFeeTk : job.approvedTotalTk);
  const paymentNumber = job.electrician?.paymentNumber ?? "01XXXXXXXXX";

  const billRows: BillRowItem[] = isVisitOnly
    ? [{ label: bn.common.visitFee, amount: job.visitFeeTk }]
    : [
        { label: bn.common.labour, amount: job.approvedLabourTk },
        { label: bn.common.materials, amount: job.approvedMaterialsTk },
        {
          label: bn.common.visitFee,
          value: bn.payment.visitFeeWaived,
          softValue: true,
        },
      ];

  return (
    <div className="sb-stack-plates">
      {/* Bill plate */}
      <Plate current title={bn.payment.title}>
        <Bill
          rows={billRows}
          total={{
            label: bn.common.total,
            amount: totalAmount,
            testId: "payment-bill-total",
          }}
        />
      </Plate>

      {/* Three small switches for payment method */}
      <fieldset
        className="sb-stack"
        style={{ border: 0, margin: 0, padding: 0 }}
      >
        <legend className="sb-label">{bn.payment.chooseMethodLabel}</legend>
        <div className="sb-pay-methods">
          {(["cash", "bkash", "nagad"] as const).map((method) => (
            <SmallSwitch
              key={method}
              on={selectedMethod === method}
              onClick={() => setSelectedMethod(method)}
            >
              {bn.common[method]}
            </SmallSwitch>
          ))}
        </div>
      </fieldset>

      {/* Instruction plate with method's instruction, number and amount */}
      <Plate className="sb-stack">
        {selectedMethod === "cash" ? (
          <p>{bn.payment.cashInstruction(formatTaka(totalAmount))}</p>
        ) : (
          <>
            <p className="sb-t-item">
              {selectedMethod === "bkash"
                ? bn.payment.bkashInstruction
                : bn.payment.nagadInstruction}
            </p>
            <Bill
              facts
              rows={[
                {
                  label: bn.payment.electricianNumberLabel,
                  value: <PhoneNumber phone={paymentNumber} />,
                },
                {
                  label: bn.payment.amountToSendLabel,
                  amount: totalAmount,
                  priceVariant: "bill",
                },
              ]}
            />
          </>
        )}
      </Plate>

      {/* Demo message */}
      <Notice tone="warn" icon={<Info size={22} aria-hidden="true" />}>
        {bn.messages.demoPayment}
      </Notice>

      {/* Waiting message */}
      <Notice tone="good" icon={<Clock size={22} aria-hidden="true" />}>
        {bn.payment.waitingElectricianConfirm}
      </Notice>
    </div>
  );
}
