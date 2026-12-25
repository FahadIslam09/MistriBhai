import type { ReactNode } from "react";
import { Price } from "./Price";

export interface BillRowItem {
  label: string;
  amount?: number;
  value?: ReactNode;
  softValue?: boolean;
  priceVariant?: "list" | "bill";
}

interface BillProps {
  rows: BillRowItem[];
  total?: {
    label: string;
    amount: number;
    testId?: string;
  };
  facts?: boolean;
  className?: string;
}

export function Bill({ rows, total, facts = false, className = "" }: BillProps) {
  return (
    <dl className={`${facts ? "sb-facts" : ""} ${className}`.trim()}>
      {rows.map((row) => (
        <div key={row.label} className="sb-bill-row">
          <dt>{row.label}</dt>
          <dd className={row.softValue ? "sb-soft" : undefined}>
            {row.amount !== undefined ? (
              <Price
                amount={row.amount}
                variant={row.priceVariant ?? (facts ? "list" : "bill")}
              />
            ) : (
              row.value
            )}
          </dd>
        </div>
      ))}

      {total && (
        <div className="sb-bill-row sb-bill-row-total">
          <dt>{total.label}</dt>
          <dd>
            <Price
              amount={total.amount}
              variant="total"
              data-testid={total.testId}
            />
          </dd>
        </div>
      )}
    </dl>
  );
}
