import type { ButtonHTMLAttributes, ReactNode } from "react";

interface SmallSwitchProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  on?: boolean;
  warn?: boolean;
  roleType?: "toggle" | "tab";
  children: ReactNode;
}

export function SmallSwitch({
  on = false,
  warn = false,
  roleType = "toggle",
  className = "",
  children,
  ...rest
}: SmallSwitchProps) {
  const classes = [
    "sb-choice",
    on ? "sb-on" : "",
    on && warn ? "sb-warn" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      role={roleType === "tab" ? "tab" : undefined}
      aria-pressed={roleType === "toggle" ? on : undefined}
      aria-selected={roleType === "tab" ? on : undefined}
      className={classes}
      {...rest}
    >
      <span className="sb-lamp" aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}
