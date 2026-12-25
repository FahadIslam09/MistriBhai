import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Camera,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  ALLOWED_IMAGE_MIMES,
  MAX_UPLOAD_BYTES,
  formatTaka,
  toBanglaDigits,
  type ProblemTypeDto,
} from "@mistribhai/shared";
import { ProblemIcon } from "../components/ProblemIcon";
import { RequestProgress } from "../components/RequestProgress";
import { useRequestDraft } from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

export function RequestProblemPage() {
  const { draft, photoPreviewUrl, updateDraft, setPhoto } = useRequestDraft();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [problemTypes, setProblemTypes] = useState<ProblemTypeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [problemError, setProblemError] = useState("");
  const [descriptionError, setDescriptionError] = useState("");
  const [photoError, setPhotoError] = useState("");

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await apiFetch<{ problemTypes: ProblemTypeDto[] }>("/api/catalog");
      setProblemTypes(data.problemTypes);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : bn.common.networkError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Pre-select problem if opened from Home problem icon (?problem=fan)
  useEffect(() => {
    const fromQuery = searchParams.get("problem");
    if (fromQuery && problemTypes.some((p) => p.id === fromQuery)) {
      if (draft.problemTypeId !== fromQuery) {
        updateDraft({ problemTypeId: fromQuery });
      }
    }
  }, [searchParams, problemTypes, draft.problemTypeId, updateDraft]);

  const showSafetyAlert =
    draft.hasHazard || draft.problemTypeId === "short_circuit";
  const isOther = draft.problemTypeId === "other";

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    setPhotoError("");
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_MIMES.includes(file.type as (typeof ALLOWED_IMAGE_MIMES)[number])) {
      setPhotoError(bn.request.problem.photoWrongType);
      e.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setPhotoError(bn.request.problem.photoTooLarge);
      e.target.value = "";
      return;
    }
    setPhoto(file);
  }

  function handleNext(e: FormEvent) {
    e.preventDefault();
    let ok = true;
    setProblemError("");
    setDescriptionError("");

    if (!draft.problemTypeId) {
      setProblemError(bn.request.problem.selectProblemError);
      ok = false;
    }
    if (draft.problemTypeId === "other" && !draft.description.trim()) {
      setDescriptionError(bn.request.problem.descriptionRequiredError);
      ok = false;
    }
    if (!ok) return;

    navigate("/request/location");
  }

  return (
    <div className="mx-auto max-w-2xl">
      <RequestProgress currentStep={1} />

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-8">
        <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
          {bn.request.problem.title}
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)] sm:text-base">
          {bn.request.problem.subtitle}
        </p>

        {loading && (
          <div className="mt-6 flex items-center gap-2 text-base text-[var(--ink-muted)]">
            <RefreshCw className="h-5 w-5 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{bn.common.loading}</span>
          </div>
        )}

        {!loading && loadError && (
          <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-[var(--danger-tint)] p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-[var(--danger)]">
              <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </p>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{bn.common.retry}</span>
            </button>
          </div>
        )}

        {!loading && !loadError && (
          <form onSubmit={handleNext} className="mt-6 space-y-6" noValidate>
            {/* Problem options */}
            <fieldset>
              <legend className="sr-only">{bn.request.problem.title}</legend>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {problemTypes.map((pt) => {
                  const selected = draft.problemTypeId === pt.id;
                  const priceText =
                    pt.minPriceTk !== null && pt.maxPriceTk !== null
                      ? `${formatTaka(pt.minPriceTk)}–${formatTaka(pt.maxPriceTk)}`
                      : bn.common.decidedAfterInspection;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        updateDraft({ problemTypeId: pt.id });
                        setProblemError("");
                      }}
                      className={`flex flex-col items-start rounded-xl border-2 p-3.5 text-left transition-colors ${
                        selected
                          ? "border-[var(--brand-primary)] bg-[var(--brand-tint)]"
                          : "border-[var(--border-subtle)] bg-white hover:border-slate-400"
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                          selected
                            ? "bg-[var(--brand-primary)] text-white"
                            : "bg-[var(--bg-subtle)] text-[var(--brand-primary)]"
                        }`}
                      >
                        <ProblemIcon icon={pt.icon} className="h-5 w-5" />
                      </span>
                      <span className="mt-2.5 text-base font-bold text-[var(--ink-primary)]">
                        {pt.nameBn}
                      </span>
                      <span className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {priceText}
                      </span>
                    </button>
                  );
                })}
              </div>
              {problemError && (
                <p
                  role="alert"
                  className="mt-2 flex items-center gap-1.5 text-sm font-medium text-[var(--danger)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{problemError}</span>
                </p>
              )}
            </fieldset>

            {/* Safety question */}
            <fieldset className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <legend className="text-sm font-bold text-[var(--ink-primary)] sm:text-base">
                {bn.request.problem.hazardQuestion}
              </legend>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={draft.hasHazard === true}
                  onClick={() => updateDraft({ hasHazard: true })}
                  className={`min-h-[44px] rounded-lg border-2 px-4 py-2 text-sm font-bold ${
                    draft.hasHazard
                      ? "border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)]"
                      : "border-[var(--border-subtle)] bg-white text-[var(--ink-primary)]"
                  }`}
                >
                  {bn.common.yes}
                </button>
                <button
                  type="button"
                  aria-pressed={draft.hasHazard === false}
                  onClick={() => updateDraft({ hasHazard: false })}
                  className={`min-h-[44px] rounded-lg border-2 px-4 py-2 text-sm font-bold ${
                    !draft.hasHazard
                      ? "border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-primary)]"
                      : "border-[var(--border-subtle)] bg-white text-[var(--ink-primary)]"
                  }`}
                >
                  {bn.common.no}
                </button>
              </div>
            </fieldset>

            {/* Safety message if hazard = yes OR short circuit */}
            {showSafetyAlert && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border-2 border-red-300 bg-[var(--danger-tint)] p-4 text-sm font-bold text-[var(--danger)] sm:text-base"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{bn.messages.safety}</span>
              </div>
            )}

            {/* Description */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="problem-description"
                  className="text-sm font-semibold text-[var(--ink-primary)]"
                >
                  {bn.request.problem.descriptionLabel}{" "}
                  <span className="font-normal text-[var(--ink-muted)]">
                    ({isOther ? bn.common.required : bn.common.optional})
                  </span>
                </label>
                <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {toBanglaDigits(draft.description.length)}/{toBanglaDigits(500)}
                </span>
              </div>
              <textarea
                id="problem-description"
                rows={3}
                maxLength={500}
                required={isOther}
                placeholder={bn.request.problem.descriptionPlaceholder}
                value={draft.description}
                onChange={(e) => {
                  updateDraft({ description: e.target.value });
                  if (descriptionError) setDescriptionError("");
                }}
                className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-base text-[var(--ink-primary)] placeholder:text-slate-400 ${
                  descriptionError
                    ? "border-[var(--danger)]"
                    : "border-[var(--border-subtle)] focus:border-[var(--brand-primary)]"
                }`}
              />
              {descriptionError && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-sm font-medium text-[var(--danger)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{descriptionError}</span>
                </p>
              )}
            </div>

            {/* Optional photo */}
            <div className="space-y-2">
              <label
                htmlFor="problem-photo"
                className="block text-sm font-semibold text-[var(--ink-primary)]"
              >
                {bn.request.problem.photoLabel}
              </label>
              <p className="text-xs text-[var(--ink-muted)]">
                {bn.request.problem.photoHint}
              </p>

              <input
                ref={fileInputRef}
                id="problem-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="sr-only"
              />

              {photoPreviewUrl ? (
                <div className="relative inline-block overflow-hidden rounded-xl border border-[var(--border-subtle)]">
                  <img
                    src={photoPreviewUrl}
                    alt={bn.request.problem.photoLabel}
                    className="max-h-48 w-auto object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhoto(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="mt-2 flex min-h-[40px] w-full items-center justify-center gap-1.5 border-t border-[var(--border-subtle)] bg-white px-3 py-1.5 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>{bn.common.remove}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg border border-dashed border-[var(--brand-primary)] bg-[var(--brand-tint)]/40 px-4 py-2 text-sm font-semibold text-[var(--brand-primary)] hover:bg-[var(--brand-tint)]"
                >
                  <Camera className="h-5 w-5" aria-hidden="true" />
                  <span>{bn.request.problem.photoPickButton}</span>
                </button>
              )}

              {photoError && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-sm font-medium text-[var(--danger)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{photoError}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-lg font-bold text-white hover:bg-[var(--brand-primary-hover)]"
            >
              <span>{bn.request.problem.nextButton}</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
