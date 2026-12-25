import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from "react";
import { Link, type LinkProps } from "react-router-dom";
import { RefreshCw } from "lucide-react";

export type ButtonVariant =
  | "main"
  | "outline"
  | "quiet"
  | "danger"
  | "danger-main";

interface BaseButtonProps {
  variant?: ButtonVariant;
  busy?: boolean;
  busyText?: string;
  icon?: ReactNode;
  trailingIcon?: ReactNode;
  className?: string;
  children?: ReactNode;
}

type AsButtonProps = BaseButtonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
    to?: undefined;
    href?: undefined;
  };

type AsRouterLinkProps = BaseButtonProps &
  Omit<LinkProps, "children"> & {
    to: LinkProps["to"];
    href?: undefined;
    disabled?: boolean;
  };

type AsAnchorProps = BaseButtonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children"> & {
    href: string;
    to?: undefined;
    disabled?: boolean;
  };

export type ButtonProps = AsButtonProps | AsRouterLinkProps | AsAnchorProps;

export function Button(props: ButtonProps) {
  const {
    variant = "main",
    busy = false,
    busyText,
    icon,
    trailingIcon,
    className = "",
    children,
  } = props;

  const variantClass = `sb-btn sb-btn-${variant} ${busy ? "sb-busy" : ""} ${className}`.trim();

  const content = (
    <>
      {busy ? (
        <RefreshCw className="sb-spin" size={22} aria-hidden="true" />
      ) : (
        icon
      )}
      <span>{busy && busyText ? busyText : children}</span>
      {!busy && trailingIcon}
    </>
  );

  if ("to" in props && props.to !== undefined) {
    const {
      variant: _v,
      busy: _b,
      busyText: _bt,
      icon: _i,
      trailingIcon: _ti,
      className: _c,
      children: _ch,
      disabled: _d,
      ...linkRest
    } = props;
    return (
      <Link className={variantClass} {...linkRest}>
        {content}
      </Link>
    );
  }

  if ("href" in props && props.href !== undefined) {
    const {
      variant: _v,
      busy: _b,
      busyText: _bt,
      icon: _i,
      trailingIcon: _ti,
      className: _c,
      children: _ch,
      disabled: _d,
      ...anchorRest
    } = props;
    return (
      <a className={variantClass} {...anchorRest}>
        {content}
      </a>
    );
  }

  const {
    variant: _v,
    busy: _b,
    busyText: _bt,
    icon: _i,
    trailingIcon: _ti,
    className: _c,
    children: _ch,
    disabled,
    type = "button",
    ...btnRest
  } = props;

  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={variantClass}
      {...btnRest}
    >
      {content}
    </button>
  );
}
