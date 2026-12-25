import type { InputHTMLAttributes } from "react";
import { Field } from "./ui";

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  variant?: "default" | "digits" | "money";
}

export function FormField(props: FormFieldProps) {
  return <Field {...props} />;
}
