import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  MapPinOff,
  RefreshCw,
} from "lucide-react";
import { FormField } from "../components/FormField";
import { LocationMapPicker } from "../components/LocationMapPicker";
import { RequestProgress } from "../components/RequestProgress";
import {
  getRedirectIfEarlierStepUnfinished,
  useRequestDraft,
} from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";

export function RequestLocationPage() {
  const { draft, updateDraft } = useRequestDraft();
  const navigate = useNavigate();

  const [locating, setLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState("");
  const [areaError, setAreaError] = useState("");
  const [addressError, setAddressError] = useState("");

  const redirectPath = getRedirectIfEarlierStepUnfinished(draft, 2);
  if (redirectPath) {
    return <Navigate to={redirectPath} replace />;
  }

  function handleAddMyLocation() {
    setGpsMessage("");
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsMessage(bn.request.location.gpsUnavailable);
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        // Step 4: Only place pin on map — NEVER auto-fill text address from GPS
        updateDraft({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        });
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsMessage(bn.request.location.gpsDenied);
        } else if (err.code === err.TIMEOUT) {
          setGpsMessage(bn.request.location.gpsTimeout);
        } else {
          setGpsMessage(bn.request.location.gpsUnavailable);
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  }

  function handleNext(e: FormEvent) {
    e.preventDefault();
    let ok = true;
    setAreaError("");
    setAddressError("");

    if (draft.area.trim().length < 2) {
      setAreaError(bn.request.location.areaRequiredError);
      ok = false;
    }
    if (draft.address.trim().length < 5) {
      setAddressError(bn.request.location.addressRequiredError);
      ok = false;
    }
    if (!ok) return;

    navigate("/request/electrician");
  }

  return (
    <div className="mx-auto max-w-2xl">
      <RequestProgress currentStep={2} />

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-8">
        <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
          {bn.request.location.title}
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)] sm:text-base">
          {bn.request.location.subtitle}
        </p>

        <form onSubmit={handleNext} className="mt-6 space-y-5" noValidate>
          <FormField
            id="location-area"
            label={`${bn.request.location.areaLabel} (${bn.common.required})`}
            placeholder={bn.request.location.areaPlaceholder}
            maxLength={120}
            required
            value={draft.area}
            onChange={(e) => {
              updateDraft({ area: e.target.value });
              if (areaError) setAreaError("");
            }}
            error={areaError}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="location-address"
              className="block text-sm font-semibold text-[var(--ink-primary)]"
            >
              {bn.request.location.addressLabel} ({bn.common.required})
            </label>
            <textarea
              id="location-address"
              rows={3}
              maxLength={300}
              required
              placeholder={bn.request.location.addressPlaceholder}
              value={draft.address}
              onChange={(e) => {
                updateDraft({ address: e.target.value });
                if (addressError) setAddressError("");
              }}
              className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-base text-[var(--ink-primary)] placeholder:text-slate-400 ${
                addressError
                  ? "border-[var(--danger)]"
                  : "border-[var(--border-subtle)] focus:border-[var(--brand-primary)]"
              }`}
            />
            {addressError && (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-sm font-medium text-[var(--danger)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{addressError}</span>
              </p>
            )}
          </div>

          <FormField
            id="location-landmark"
            label={`${bn.request.location.landmarkLabel} (${bn.common.optional})`}
            placeholder={bn.request.location.landmarkPlaceholder}
            maxLength={200}
            value={draft.landmark}
            onChange={(e) => updateDraft({ landmark: e.target.value })}
          />

          {/* Optional map pin */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div>
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                {bn.request.location.mapTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)] sm:text-sm">
                {bn.request.location.mapSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={locating}
                onClick={handleAddMyLocation}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--brand-primary)] bg-white px-4 py-2 text-sm font-semibold text-[var(--brand-primary)] hover:bg-[var(--brand-tint)] disabled:opacity-60"
              >
                {locating ? (
                  <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Crosshair className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {locating
                    ? bn.request.location.locating
                    : bn.request.location.addMyLocation}
                </span>
              </button>

              {draft.lat !== null && draft.lng !== null && (
                <button
                  type="button"
                  onClick={() => updateDraft({ lat: null, lng: null })}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
                >
                  <MapPinOff className="h-4 w-4" aria-hidden="true" />
                  <span>{bn.request.location.removePin}</span>
                </button>
              )}
            </div>

            {gpsMessage && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-lg border border-amber-300 bg-[var(--amber-tint)] p-3 text-sm text-[var(--amber-ink)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{gpsMessage}</span>
              </div>
            )}

            {draft.lat !== null && draft.lng !== null && (
              <p className="flex items-start gap-1.5 text-xs font-medium text-[var(--brand-primary)] sm:text-sm">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{bn.request.location.pinAdded}</span>
              </p>
            )}

            <LocationMapPicker
              lat={draft.lat}
              lng={draft.lng}
              onChange={(lat, lng) => {
                setGpsMessage("");
                updateDraft({ lat, lng });
              }}
            />
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between">
            <Link
              to="/request/problem"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-5 py-2.5 text-base font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{bn.common.back}</span>
            </Link>

            <button
              type="submit"
              className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-lg font-bold text-white hover:bg-[var(--brand-primary-hover)] sm:flex-initial"
            >
              <span>{bn.request.location.nextButton}</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
