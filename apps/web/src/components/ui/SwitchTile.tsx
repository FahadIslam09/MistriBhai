import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Price } from "./Price";

interface SwitchTileBaseProps {
  icon: ReactNode;
  name: string;
  minPriceTk?: number | null;
  maxPriceTk?: number | null;
  note?: string;
  on?: boolean;
  className?: string;
}

interface SwitchTileButtonProps extends SwitchTileBaseProps {
  to?: undefined;
  onClick: () => void;
}

interface SwitchTileLinkProps extends SwitchTileBaseProps {
  to: string;
  onClick?: undefined;
}

export type SwitchTileProps = SwitchTileButtonProps | SwitchTileLinkProps;

export function SwitchTile(props: SwitchTileProps) {
  const {
    icon,
    name,
    minPriceTk,
    maxPriceTk,
    note,
    on = false,
    className = "",
  } = props;

  const hasRange =
    minPriceTk !== null &&
    minPriceTk !== undefined &&
    maxPriceTk !== null &&
    maxPriceTk !== undefined;

  const inner = (
    <>
      <span className="sb-switch-top">
        {icon}
        <span className="sb-lamp" aria-hidden="true" />
      </span>
      <span>
        <span className="sb-switch-name">{name}</span>
        {hasRange ? (
          <Price min={minPriceTk} max={maxPriceTk} />
        ) : (
          note && <span className="sb-switch-note">{note}</span>
        )}
      </span>
    </>
  );

  if (props.to !== undefined) {
    return (
      <Link
        to={props.to}
        className={`sb-switch sb-switch-hover ${on ? "sb-on" : ""} ${className}`.trim()}
      >
        {inner}
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={props.onClick}
      className={`sb-switch ${on ? "sb-on" : ""} ${className}`.trim()}
    >
      {inner}
    </button>
  );
}

export function SwitchTileSkeleton() {
  return <div className="sb-skeleton" aria-hidden="true" />;
}
