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
  ArrowLeft,
  ArrowRight,
  Trash2,
} from "lucide-react";
import {
  ALLOWED_IMAGE_MIMES,
  MAX_UPLOAD_BYTES,
  type ProblemTypeDto,
} from "@mistribhai/shared";
import { ProblemIcon } from "../components/ProblemIcon";
import { RequestProgress } from "../components/RequestProgress";
import {
  Button,
  ErrorPlate,
  Field,
  Notice,
  PhotoPickerButton,
  Plate,
  SmallSwitch,
  SwitchTile,
  SwitchTileSkeleton,
} from "../components/ui";
import { useRequestDraft } from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

export function RequestProblemPage() {
  const { draft, photoPreviewUrl, updateDraft, setPhoto } = useRequestDraft();
  const [searchParams, setSearchParams] = useSearchParams();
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

  useEffect(() => {
    const fromQuery = searchParams.get("problem");
    if (fromQuery && problemTypes.some((p) => p.id === fromQuery)) {
      updateDraft({ problemTypeId: fromQuery });
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("problem");
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams, problemTypes, updateDraft]);

  const showSafetyAlert =
    draft.hasHazard || draft.problemTypeId === "short_circuit";
  const isOther = draft.problemTypeId === "other";

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    setPhotoError("");
    const file = e.target.files?.[0];
    if (!file) return;

    if (
      !ALLOWED_IMAGE_MIMES.includes(
        file.type as (typeof ALLOWED_IMAGE_MIMES)[number]
      )
    ) {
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
    <div className="sb-container-medium sb-stack-plates">
      <RequestProgress currentStep={1} />

      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">{bn.request.problem.title}</h1>
        <p className="sb-soft">{bn.request.problem.subtitle}</p>
      </header>

      {loadError ? (
        <ErrorPlate message={loadError} onRetry={() => void loadCatalog()} />
      ) : (
        <form onSubmit={handleNext} className="sb-stack-plates" noValidate>
          {/* 6 problem switches: 2 cols on phone, 3 cols from 640px */}
          <Plate compact>
            <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
              <legend className="sr-only">{bn.request.problem.title}</legend>
              {loading ? (
                <div className="sb-switches sb-switches-three">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <SwitchTileSkeleton key={idx} />
                  ))}
                </div>
              ) : (
                <div className="sb-switches sb-switches-three">
                  {problemTypes.map((pt) => (
                    <SwitchTile
                      key={pt.id}
                      icon={<ProblemIcon icon={pt.icon} className="h-7 w-7" />}
                      name={pt.nameBn}
                      on={draft.problemTypeId === pt.id}
                      onClick={() => {
                        updateDraft({ problemTypeId: pt.id });
                        setProblemError("");
                        if (pt.id !== "other") {
                          setDescriptionError("");
                        }
                      }}
                    />
                  ))}
                </div>
              )}

              {problemError && (
                <p role="alert" className="sb-error" style={{ marginTop: 10 }}>
                  <AlertCircle size={20} aria-hidden="true" />
                  <span>{problemError}</span>
                </p>
              )}
            </fieldset>
          </Plate>

          {/* Hazard question + safety notice + description + photo */}
          <Plate className="sb-stack">
            <fieldset
              className="sb-stack"
              style={{ border: 0, margin: 0, padding: 0 }}
            >
              <legend className="sb-label">
                {bn.request.problem.hazardQuestion}
              </legend>
              <div className="sb-pair">
                <SmallSwitch
                  on={draft.hasHazard}
                  warn
                  onClick={() => updateDraft({ hasHazard: true })}
                >
                  {bn.common.yes}
                </SmallSwitch>
                <SmallSwitch
                  on={!draft.hasHazard}
                  onClick={() => updateDraft({ hasHazard: false })}
                >
                  {bn.common.no}
                </SmallSwitch>
              </div>
            </fieldset>

            {showSafetyAlert && (
              <Notice
                tone="bad"
                icon={<AlertTriangle size={22} aria-hidden="true" />}
              >
                {bn.messages.safety}
              </Notice>
            )}

            <Field
              id="problem-description"
              label={`${bn.request.problem.descriptionLabel} (${
                isOther ? bn.common.required : bn.common.optional
              })`}
              multiline
              showCount
              maxLength={500}
              required={isOther}
              placeholder={bn.request.problem.descriptionPlaceholder}
              value={draft.description}
              onChange={(e) => {
                updateDraft({ description: e.target.value });
                if (descriptionError) setDescriptionError("");
              }}
              error={descriptionError}
            />

            <div className="sb-field">
              <span className="sb-label">{bn.request.problem.photoLabel}</span>
              <input
                ref={fileInputRef}
                id="problem-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="sr-only"
              />

              {photoPreviewUrl ? (
                <div className="sb-photo-preview">
                  <img
                    src={photoPreviewUrl}
                    alt={bn.request.problem.photoLabel}
                  />
                  <Button
                    variant="quiet"
                    icon={<Trash2 size={20} aria-hidden="true" />}
                    onClick={() => {
                      setPhoto(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                  >
                    {bn.common.remove}
                  </Button>
                </div>
              ) : (
                <PhotoPickerButton
                  label={bn.request.problem.photoPickButton}
                  onClick={() => fileInputRef.current?.click()}
                />
              )}

              <p className="sb-hint">{bn.request.problem.photoHint}</p>

              {photoError && (
                <p role="alert" className="sb-error">
                  <AlertCircle size={20} aria-hidden="true" />
                  <span>{photoError}</span>
                </p>
              )}
            </div>
          </Plate>

          <div className="sb-step-actions">
            <Button
              type="submit"
              variant="main"
              trailingIcon={<ArrowRight size={22} aria-hidden="true" />}
            >
              {bn.request.problem.nextButton}
            </Button>
            <Button
              variant="quiet"
              to="/"
              icon={<ArrowLeft size={20} aria-hidden="true" />}
            >
              {bn.common.back}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
