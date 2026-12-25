import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";

interface BaseTextLinkProps {
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}

type RouterTextLinkProps = BaseTextLinkProps &
  Omit<LinkProps, "children"> & {
    to: LinkProps["to"];
  };

type ButtonTextLinkProps = BaseTextLinkProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
    to?: undefined;
  };

export type TextLinkProps = RouterTextLinkProps | ButtonTextLinkProps;

export function TextLink(props: TextLinkProps) {
  const { icon, className = "", children } = props;
  const classes = `sb-link ${className}`.trim();

  if ("to" in props && props.to !== undefined) {
    const { icon: _i, className: _c, children: _ch, ...rest } = props;
    return (
      <Link className={classes} {...rest}>
        {icon}
        <span>{children}</span>
      </Link>
    );
  }

  const { icon: _i, className: _c, children: _ch, type = "button", ...rest } =
    props;
  return (
    <button type={type} className={classes} {...rest}>
      {icon}
      <span>{children}</span>
    </button>
  );
}
