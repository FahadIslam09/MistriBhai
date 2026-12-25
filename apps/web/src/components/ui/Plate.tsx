import type { HTMLAttributes, ReactNode } from "react";

interface PlateProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "dl" | "nav";
  current?: boolean;
  compact?: boolean;
  title?: string;
  titleId?: string;
  screws?: boolean;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function Plate({
  as = "section",
  current = false,
  compact = false,
  title,
  titleId,
  screws = false,
  headerRight,
  className = "",
  children,
  ...rest
}: PlateProps) {
  const Tag = as;
  const classes = [
    "sb-plate",
    current ? "sb-plate-current" : "",
    compact ? "sb-plate-compact" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Tag className={classes} {...rest}>
      {title && (
        <div className="sb-plate-title">
          {screws && <span className="sb-screw" aria-hidden="true" />}
          <h2 id={titleId} className="sb-t-section">
            {title}
          </h2>
          {screws ? (
            <span className="sb-screw" aria-hidden="true" />
          ) : (
            headerRight ?? null
          )}
        </div>
      )}
      {children}
    </Tag>
  );
}
