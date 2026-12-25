import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { AlertCircle } from "lucide-react";
import { bn } from "../i18n/bn";

const DEFAULT_CENTER: [number, number] = [90.4125, 23.8103]; // Dhaka
const MAP_STYLE_URL =
  import.meta.env.VITE_MAP_STYLE_URL ||
  "https://tiles.openfreemap.org/styles/liberty";

interface LocationMapPickerProps {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
}

export function LocationMapPicker({
  lat,
  lng,
  onChange,
}: LocationMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const [mapFailed, setMapFailed] = useState(false);

  onChangeRef.current = onChange;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: MAP_STYLE_URL,
        center:
          lat !== null && lng !== null ? [lng, lat] : DEFAULT_CENTER,
        zoom: lat !== null && lng !== null ? 15 : 12,
        attributionControl: false,
      });
    } catch {
      setMapFailed(true);
      return;
    }

    mapRef.current = map;

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "top-right"
    );

    map.on("error", () => {
      setMapFailed(true);
    });

    const placeMarker = (nextLng: number, nextLat: number) => {
      if (!markerRef.current) {
        const marker = new maplibregl.Marker({
          color: "#0B5D4B",
          draggable: true,
        })
          .setLngLat([nextLng, nextLat])
          .addTo(map);
        marker.on("dragend", () => {
          const pos = marker.getLngLat();
          onChangeRef.current(
            Number(pos.lat.toFixed(6)),
            Number(pos.lng.toFixed(6))
          );
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setLngLat([nextLng, nextLat]);
      }
    };

    if (lat !== null && lng !== null) {
      placeMarker(lng, lat);
    }

    map.on("click", (ev) => {
      const nextLat = Number(ev.lngLat.lat.toFixed(6));
      const nextLng = Number(ev.lngLat.lng.toFixed(6));
      placeMarker(nextLng, nextLat);
      onChangeRef.current(nextLat, nextLng);
    });

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sync external lat/lng changes (e.g. from "Add my location" button or Remove Pin)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (lat === null || lng === null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    if (!markerRef.current) {
      const marker = new maplibregl.Marker({
        color: "#0B5D4B",
        draggable: true,
      })
        .setLngLat([lng, lat])
        .addTo(map);
      marker.on("dragend", () => {
        const pos = marker.getLngLat();
        onChangeRef.current(
          Number(pos.lat.toFixed(6)),
          Number(pos.lng.toFixed(6))
        );
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLngLat([lng, lat]);
    }

    map.flyTo({ center: [lng, lat], zoom: 15, essential: true });
  }, [lat, lng]);

  if (mapFailed) {
    return (
      <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-[var(--amber-tint)] p-3.5 text-sm text-[var(--amber-ink)]">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{bn.request.location.mapLoadFailed}</span>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-label={bn.request.location.mapTitle}
      className="h-64 w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
    />
  );
}
