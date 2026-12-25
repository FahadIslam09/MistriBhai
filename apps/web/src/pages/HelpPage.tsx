import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Search, ShieldAlert } from "lucide-react";
import { formatTaka } from "@mistribhai/shared";
import {
  Button,
  ErrorPlate,
  LoadingPlate,
  Notice,
  Plate,
} from "../components/ui";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

interface CatalogResponse {
  settings: {
    visitFeeTk: number;
  };
}

export function HelpPage() {
  const [visitFeeTk, setVisitFeeTk] = useState<number>(150);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<CatalogResponse>("/api/catalog");
      setVisitFeeTk(data.settings.visitFeeTk);
    } catch (err) {
      setError(err instanceof Error ? err.message : bn.common.networkError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  return (
    <div className="sb-container-medium sb-stack-plates">
      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">{bn.help.title}</h1>
        <p className="sb-soft">{bn.help.subtitle}</p>
      </header>

      {/* Safety message first (red) */}
      <Notice
        tone="bad"
        icon={<AlertTriangle size={22} aria-hidden="true" />}
      >
        {bn.messages.safety}
      </Notice>

      {/* Electrical safety tips plate */}
      <Plate
        title={bn.help.safetyTitle}
        titleId="safety-heading"
        aria-labelledby="safety-heading"
      >
        <ul className="sb-bullet-list">
          {bn.help.safetyTips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </Plate>

      {/* How it works plate */}
      <Plate title={bn.help.howItWorksTitle}>
        <ol className="sb-stack" style={{ gap: 14 }}>
          {bn.help.howItWorksItems.map((item, idx) => (
            <li key={item} className="sb-home-step">
              <span
                className="sb-home-step-num"
                style={{ fontSize: 24, minWidth: 22 }}
                aria-hidden="true"
              >
                {["১", "২", "৩", "৪"][idx]}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </Plate>

      {/* Pricing & visit fee plate */}
      {loading ? (
        <LoadingPlate />
      ) : error ? (
        <ErrorPlate message={error} onRetry={() => void loadCatalog()} />
      ) : (
        <Plate title={bn.help.pricingTitle} className="sb-stack">
          <p>{bn.help.visitFeeExplain(formatTaka(visitFeeTk))}</p>
          <p className="sb-soft">{bn.help.visitOnlyExplain}</p>
        </Plate>
      )}

      {/* Start and finish codes plate */}
      <Plate title={bn.help.codesTitle} className="sb-stack">
        <p>{bn.help.startCodeExplain}</p>
        <p>{bn.help.finishCodeExplain}</p>
      </Plate>

      {/* "Verified" explanation as a warning message */}
      <Notice
        tone="warn"
        icon={<ShieldAlert size={22} aria-hidden="true" />}
      >
        <span>
          <strong>{bn.help.verifiedTitle}:</strong> {bn.help.verifiedExplain}
        </span>
      </Notice>

      {/* Main button last */}
      <Button
        variant="main"
        to="/request/problem"
        icon={<Search size={23} aria-hidden="true" />}
      >
        {bn.help.ctaButton}
      </Button>
    </div>
  );
}
