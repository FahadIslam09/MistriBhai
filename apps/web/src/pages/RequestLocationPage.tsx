import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Crosshair,
  MapPinOff,
} from "lucide-react";
import { LocationMapPicker } from "../components/LocationMapPicker";
import { RequestProgress } from "../components/RequestProgress";
import { Button, Field, Notice, Plate } from "../components/ui";
import {
  getRedirectIfEarlierStepUnfinished,
  useRequestDraft,
} from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

interface ReverseLocationResponse {
  area: string;
  address: string;
  landmark: string;
}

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
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));

        // Save coordinates immediately so the map pin updates right away
        updateDraft({ lat, lng });

        try {
          const details = await apiFetch<ReverseLocationResponse>(
            `/api/location/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
          );

          const patch: {
            area?: string;
            address?: string;
            landmark?: string;
          } = {};

          const detectedArea = details.area?.trim().slice(0, 120) ?? "";
          const detectedAddress = details.address?.trim().slice(0, 300) ?? "";
          const detectedLandmark = details.landmark?.trim().slice(0, 200) ?? "";

          if (detectedArea) {
            patch.area = detectedArea;
            setAreaError("");
          }
          if (detectedAddress) {
            patch.address = detectedAddress;
            setAddressError("");
          }
          if (detectedLandmark) {
            patch.landmark = detectedLandmark;
          }

          if (Object.keys(patch).length > 0) {
            updateDraft(patch);
          } else {
            setGpsMessage(bn.request.location.reverseGeocodeFailed);
          }
        } catch {
          setGpsMessage(bn.request.location.reverseGeocodeFailed);
        } finally {
          setLocating(false);
        }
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
    <div className="sb-container-medium sb-stack-plates">
      <RequestProgress currentStep={2} />

      <header className="sb-stack" style={{ gap: 6 }}>
        <h1 className="sb-t-page">{bn.request.location.title}</h1>
        <p className="sb-soft">{bn.request.location.subtitle}</p>
      </header>

      <form onSubmit={handleNext} className="sb-stack-plates" noValidate>
        {/* Three address fields plate */}
        <Plate className="sb-stack">
          <Field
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

          <Field
            id="location-address"
            label={`${bn.request.location.addressLabel} (${bn.common.required})`}
            multiline
            rows={3}
            maxLength={300}
            required
            placeholder={bn.request.location.addressPlaceholder}
            value={draft.address}
            onChange={(e) => {
              updateDraft({ address: e.target.value });
              if (addressError) setAddressError("");
            }}
            error={addressError}
          />

          <Field
            id="location-landmark"
            label={`${bn.request.location.landmarkLabel} (${bn.common.optional})`}
            placeholder={bn.request.location.landmarkPlaceholder}
            maxLength={200}
            value={draft.landmark}
            onChange={(e) => updateDraft({ landmark: e.target.value })}
          />
        </Plate>

        {/* Optional map plate */}
        <Plate title={bn.request.location.mapTitle} className="sb-stack">
          <p className="sb-small sb-soft">{bn.request.location.mapSubtitle}</p>

          <Button
            variant="outline"
            busy={locating}
            busyText={bn.request.location.locating}
            onClick={handleAddMyLocation}
            icon={<Crosshair size={21} aria-hidden="true" />}
          >
            {bn.request.location.addMyLocation}
          </Button>

          {draft.lat !== null && draft.lng !== null && (
            <>
              <Notice tone="good">{bn.request.location.pinAdded}</Notice>
              <Button
                variant="quiet"
                onClick={() => updateDraft({ lat: null, lng: null })}
                icon={<MapPinOff size={20} aria-hidden="true" />}
              >
                {bn.request.location.removePin}
              </Button>
            </>
          )}

          {gpsMessage && <Notice tone="warn">{gpsMessage}</Notice>}

          <LocationMapPicker
            lat={draft.lat}
            lng={draft.lng}
            onChange={(lat, lng) => {
              setGpsMessage("");
              updateDraft({ lat, lng });
            }}
          />
        </Plate>

        {/* Main button first on phones; Back quiet button beside it on >= 640px */}
        <div className="sb-step-actions">
          <Button
            type="submit"
            variant="main"
            trailingIcon={<ArrowRight size={22} aria-hidden="true" />}
          >
            {bn.request.location.nextButton}
          </Button>
          <Button
            variant="quiet"
            to="/request/problem"
            icon={<ArrowLeft size={20} aria-hidden="true" />}
          >
            {bn.common.back}
          </Button>
        </div>
      </form>
    </div>
  );
}
