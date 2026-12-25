import type { ZodError } from "zod";
import { apiTextBn } from "../i18n/bn.js";

export function formatZodError(error: ZodError): {
  error: string;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  const firstMessage =
    error.issues[0]?.message || apiTextBn.common.validationError;
  return {
    error: firstMessage,
    fieldErrors,
  };
}
