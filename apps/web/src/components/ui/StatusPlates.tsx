import type { ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { bn } from "../../i18n/bn";
import { Button } from "./Button";
import { Plate } from "./Plate";

export function LoadingPlate({
  label = bn.common.loading,
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <Plate as="div" role="status" className={`sb-wrap sb-soft ${className}`.trim()}>
      <RefreshCw size={22} className="sb-spin" aria-hidden="true" />
      <span>{label}</span>
    </Plate>
  );
}

export function ErrorPlate({
  message,
  onRetry,
  action,
  className = "",
}: {
  message: string;
  onRetry?: () => void;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <Plate as="div" role="alert" className={`sb-stack ${className}`.trim()}>
      <p className="sb-error">
        <AlertCircle size={22} aria-hidden="true" />
        <span>{message}</span>
      </p>
      {onRetry && (
        <Button
          variant="quiet"
          onClick={onRetry}
          icon={<RefreshCw size={20} aria-hidden="true" />}
        >
          {bn.common.retry}
        </Button>
      )}
      {action}
    </Plate>
  );
}

export function EmptyPlate({
  icon,
  title,
  description,
  action,
  className = "",
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <Plate
      as="section"
      className={`sb-stack ${className}`.trim()}
      style={{ textAlign: "center", alignItems: "center" }}
    >
      <span style={{ color: "var(--green)" }} aria-hidden="true">
        {icon}
      </span>
      <h2 className="sb-t-section">{title}</h2>
      {description && <p className="sb-soft">{description}</p>}
      {action}
    </Plate>
  );
}
