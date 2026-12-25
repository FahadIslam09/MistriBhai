import { useState, type InputHTMLAttributes } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { bn } from "../i18n/bn";

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

export function FormField({
  id,
  label,
  hint,
  error,
  type = "text",
  className = "",
  ...rest
}: FormFieldProps) {
  const [showPw, setShowPw] = useState(false);
  const isPassword = type === "password";
  const effectiveType = isPassword ? (showPw ? "text" : "password") : type;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-[var(--ink-primary)]"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type={effectiveType}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${id}-error` : hint ? `${id}-hint` : undefined
          }
          className={`w-full min-h-[48px] rounded-lg border bg-white px-3.5 py-2.5 text-base text-[var(--ink-primary)] placeholder:text-slate-400 ${
            error
              ? "border-[var(--danger)]"
              : "border-[var(--border-subtle)] focus:border-[var(--brand-primary)]"
          } ${isPassword ? "pr-20" : ""} ${className}`}
          {...rest}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
          >
            {showPw ? (
              <>
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                <span>{bn.common.hidePassword}</span>
              </>
            ) : (
              <>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>{bn.common.showPassword}</span>
              </>
            )}
          </button>
        )}
      </div>

      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-[var(--ink-muted)]">
          {hint}
        </p>
      )}

      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="flex items-start gap-1.5 text-sm font-medium text-[var(--danger)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
