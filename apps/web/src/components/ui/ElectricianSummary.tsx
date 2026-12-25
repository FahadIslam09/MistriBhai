import { ShieldCheck } from "lucide-react";
import { toBanglaDigits } from "@mistribhai/shared";
import { bn } from "../../i18n/bn";
import { Badge } from "./Badge";
import { StarRatingSummary } from "./Stars";

interface ElectricianSummaryProps {
  name: string;
  photoUrl: string;
  isVerified?: boolean;
  isSample?: boolean;
  ratingAverage?: number | null;
  ratingCount?: number;
  yearsExperience?: number;
  avatarSize?: "md" | "lg";
  showMetaRow?: boolean;
}

export function ElectricianSummary({
  name,
  photoUrl,
  isVerified = true,
  isSample = false,
  ratingAverage = null,
  ratingCount,
  yearsExperience,
  avatarSize = "md",
  showMetaRow = false,
}: ElectricianSummaryProps) {
  return (
    <div className="sb-stack">
      <div className="sb-person">
        <img
          src={photoUrl}
          alt={name}
          className={`sb-avatar ${avatarSize === "lg" ? "sb-avatar-big" : ""}`.trim()}
        />
        <div>
          <p className="sb-name">{name}</p>
          <div className="sb-wrap" style={{ gap: "4px 12px" }}>
            {isVerified && (
              <span className="sb-verified">
                <ShieldCheck size={19} aria-hidden="true" />
                <span>{bn.common.verified}</span>
              </span>
            )}
            {isSample && <Badge tone="warn">{bn.common.sampleData}</Badge>}
          </div>
        </div>
      </div>

      {showMetaRow && (ratingCount !== undefined || yearsExperience !== undefined) && (
        <div className="sb-wrap" style={{ gap: "4px 16px" }}>
          {ratingCount !== undefined && (
            <StarRatingSummary average={ratingAverage} count={ratingCount} />
          )}
          {yearsExperience !== undefined && (
            <span>
              {bn.request.electrician.experience(toBanglaDigits(yearsExperience))}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
