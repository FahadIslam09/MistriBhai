interface CountdownProps {
  value: string;
  className?: string;
}

export function Countdown({ value, className = "" }: CountdownProps) {
  return <p className={`sb-countdown ${className}`.trim()}>{value}</p>;
}
