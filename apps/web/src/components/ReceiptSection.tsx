import { CheckCircle2 } from "lucide-react";
import {
  formatBangladeshDateTime,
  toBanglaDigits,
  type JobDetailDto,
} from "@mistribhai/shared";
import { Badge, Bill, Plate, TextLink, type BillRowItem } from "./ui";
import { bn } from "../i18n/bn";

interface ReceiptSectionProps {
  job: JobDetailDto;
}

export function ReceiptSection({ job }: ReceiptSectionProps) {
  const isVisitOnly = job.outcome === "visit_only";
  const paidAmount = job.payment?.amountTk ?? job.finalAmountTk ?? 0;
  const methodLabel = job.payment ? bn.common[job.payment.method] : "—";
  const paidDate = job.payment?.confirmedAt ?? job.completedAt ?? job.createdAt;

  const rows: BillRowItem[] = [
    {
      label: bn.receipt.jobNumber,
      value: bn.job.jobNumberShort(toBanglaDigits(job.jobNumber)),
    },
    {
      label: bn.receipt.date,
      value: formatBangladeshDateTime(paidDate),
    },
    ...(job.electrician
      ? [
          {
            label: bn.receipt.electrician,
            value: (
              <TextLink to={`/electricians/${job.electrician.id}`}>
                {job.electrician.name}
              </TextLink>
            ),
          },
        ]
      : []),
    {
      label: bn.receipt.problem,
      value: job.problemType.nameBn,
    },
    ...(isVisitOnly
      ? [{ label: bn.common.visitFee, amount: job.visitFeeTk }]
      : [
          { label: bn.common.labour, amount: job.approvedLabourTk },
          { label: bn.common.materials, amount: job.approvedMaterialsTk },
          {
            label: bn.common.visitFee,
            value: bn.payment.visitFeeWaived,
            softValue: true,
          },
        ]),
    {
      label: bn.receipt.method,
      value: methodLabel,
    },
  ];

  return (
    <Plate
      title={bn.receipt.title}
      headerRight={
        <Badge
          tone="good"
          icon={<CheckCircle2 size={18} aria-hidden="true" />}
        >
          {bn.receipt.paidBadge}
        </Badge>
      }
    >
      <Bill
        facts
        rows={rows}
        total={{
          label: bn.receipt.amountPaid,
          amount: paidAmount,
          testId: "receipt-amount",
        }}
      />
    </Plate>
  );
}
