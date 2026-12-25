import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import type { HealthResponse } from "@mistribhai/shared";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

export function HomePage() {
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string>("");

  const checkHealth = useCallback(async () => {
    setStatus("loading");
    setErrorMsg("");
    try {
      const data = await apiFetch<HealthResponse>("/api/health");
      if (data.ok && data.database === "connected") {
        setStatus("ok");
      } else {
        setStatus("error");
        setErrorMsg(bn.setupStatus.apiFailed);
      }
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : bn.setupStatus.apiFailed);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <h1 className="text-2xl font-bold leading-snug text-[var(--ink-primary)] sm:text-3xl">
          {bn.setupStatus.heading}
        </h1>
        <p className="mt-3 text-base text-[var(--ink-muted)]">
          {bn.setupStatus.subtitle}
        </p>

        <div className="mt-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          <p className="text-sm font-medium text-[var(--ink-muted)]">
            {bn.setupStatus.apiStatusLabel}
          </p>

          {status === "loading" && (
            <div className="mt-2 flex items-center gap-2 text-base font-medium text-[var(--ink-primary)]">
              <RefreshCw className="h-5 w-5 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
              <span>{bn.setupStatus.apiChecking}</span>
            </div>
          )}

          {status === "ok" && (
            <div className="mt-2 flex items-center gap-2 text-base font-semibold text-[var(--brand-primary)]">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{bn.setupStatus.apiConnected}</span>
            </div>
          )}

          {status === "error" && (
            <div className="mt-2 space-y-3">
              <div className="flex items-start gap-2 text-base font-medium text-[var(--danger)]">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{errorMsg || bn.setupStatus.apiFailed}</span>
              </div>
              <button
                type="button"
                onClick={() => void checkHealth()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>{bn.common.retry}</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
