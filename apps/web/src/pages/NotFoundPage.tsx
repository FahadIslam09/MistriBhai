import { Link } from "react-router-dom";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { bn } from "../i18n/bn";

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md py-10 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--brand-primary)]">
        <FileQuestion className="h-7 w-7" aria-hidden="true" />
      </div>
      <p className="mt-4 text-3xl font-bold text-[var(--brand-primary)]">
        {bn.notFound.code}
      </p>
      <h1 className="mt-2 text-xl font-bold text-[var(--ink-primary)]">
        {bn.notFound.title}
      </h1>
      <p className="mt-2 text-base text-[var(--ink-muted)]">
        {bn.notFound.description}
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-6 py-3 text-base font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        <span>{bn.notFound.backHome}</span>
      </Link>
    </div>
  );
}
