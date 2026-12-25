import {
  useState,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { toBanglaDigits } from "@mistribhai/shared";
import { bn } from "../../i18n/bn";

interface FieldBaseProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  className?: string;
}

type TextFieldProps = FieldBaseProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
    multiline?: false;
    variant?: "default" | "digits" | "money";
    rows?: undefined;
    showCount?: undefined;
  };

type TextareaFieldProps = FieldBaseProps &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & {
    multiline: true;
    variant?: undefined;
    type?: undefined;
    showCount?: boolean;
  };

export type FieldProps = TextFieldProps | TextareaFieldProps;

export function Field(props: FieldProps) {
  const [showPw, setShowPw] = useState(false);
  const { id, label, hint, error, className = "" } = props;

  const describedBy = error
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined;

  if (props.multiline) {
    const {
      id: _id,
      label: _label,
      hint: _hint,
      error: _error,
      className: _cls,
      multiline: _m,
      showCount = false,
      maxLength,
      value,
      rows = 3,
      ...textareaRest
    } = props;

    const currentLen = typeof value === "string" ? value.length : 0;

    return (
      <div className={`sb-field ${error ? "sb-bad" : ""} ${className}`.trim()}>
        <div className="sb-between">
          <label htmlFor={id}>{label}</label>
          {showCount && maxLength !== undefined && (
            <span className="sb-small sb-soft">
              {toBanglaDigits(currentLen)}/{toBanglaDigits(maxLength)}
            </span>
          )}
        </div>

        <div className="sb-control">
          <textarea
            id={id}
            rows={rows}
            maxLength={maxLength}
            value={value}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            {...textareaRest}
          />
        </div>

        {hint && !error && (
          <p id={`${id}-hint`} className="sb-hint">
            {hint}
          </p>
        )}

        {error && (
          <p id={`${id}-error`} role="alert" className="sb-error">
            <AlertCircle size={20} aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
    );
  }

  const {
    id: _id,
    label: _label,
    hint: _hint,
    error: _error,
    className: _cls,
    multiline: _m,
    variant = "default",
    type = "text",
    ...inputRest
  } = props;

  const isPassword = type === "password";
  const effectiveType = isPassword ? (showPw ? "text" : "password") : type;

  const inputClass = [
    isPassword ? "sb-input-password" : "",
    variant === "digits" ? "sb-digits" : "",
    variant === "money" ? "sb-money" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`sb-field ${error ? "sb-bad" : ""} ${className}`.trim()}>
      <label htmlFor={id}>{label}</label>

      <div className="sb-control">
        {variant === "money" && (
          <span className="sb-tk-prefix" aria-hidden="true">
            ৳
          </span>
        )}

        <input
          id={id}
          type={effectiveType}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={inputClass || undefined}
          {...inputRest}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPw((prev) => !prev)}
            className="sb-reveal"
          >
            {showPw ? (
              <>
                <EyeOff size={20} aria-hidden="true" />
                <span>{bn.common.hidePassword}</span>
              </>
            ) : (
              <>
                <Eye size={20} aria-hidden="true" />
                <span>{bn.common.showPassword}</span>
              </>
            )}
          </button>
        )}
      </div>

      {hint && !error && (
        <p id={`${id}-hint`} className="sb-hint">
          {hint}
        </p>
      )}

      {error && (
        <p id={`${id}-error`} role="alert" className="sb-error">
          <AlertCircle size={20} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
