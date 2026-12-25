import { Cable, Fan, Lightbulb, PowerOff, Wrench, Zap } from "lucide-react";

interface ProblemIconProps {
  icon: string;
  className?: string;
}

export function ProblemIcon({ icon, className = "h-6 w-6" }: ProblemIconProps) {
  switch (icon) {
    case "fan":
      return <Fan className={className} aria-hidden="true" />;
    case "lightbulb":
      return <Lightbulb className={className} aria-hidden="true" />;
    case "cable":
      return <Cable className={className} aria-hidden="true" />;
    case "zap":
      return <Zap className={className} aria-hidden="true" />;
    case "power-off":
      return <PowerOff className={className} aria-hidden="true" />;
    default:
      return <Wrench className={className} aria-hidden="true" />;
  }
}
