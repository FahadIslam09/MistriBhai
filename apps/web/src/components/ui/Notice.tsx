import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

export type NoticeTone = "good" | "warn" | "bad";

interface NoticeProps {
  tone?: NoticeTone;
  icon?: ReactNode;
  role?: "alert" | "status";
  className?: string;
  children: ReactNode;
}

export function Notice({
  tone = "good",
  icon,
  role,
  className = "",
  children,
}: NoticeProps) {
  const toneClass =
    tone === "warn"
      ? "sb-notice-warn"
      : tone === "bad"
        ? "sb-notice-bad"
        : "";

  const defaultIcon =
    tone === "bad" ? (
      <AlertTriangle size={22} aria-hidden="true" />
    ) : tone === "warn" ? (
      <Info size={22} aria-hidden="true" />
    ) : (
      <CheckCircle2 size={22} aria-hidden="true" />
    );

  const computedRole =
    role ?? (tone === "bad" ? "alert" : tone === "good" ? "status" : undefined);

  return (
    <div
      role={computedRole}
      className={`sb-notice ${toneClass} ${className}`.trim()}
    >
      {icon ?? defaultIcon}
      <span>{children}</span>
    </div>
  );
}
