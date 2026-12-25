import { Router, type Request, type Response } from "express";
import { apiTextBn } from "../i18n/bn.js";
import { logger } from "../lib/logger.js";
import { createRateLimiter } from "../middleware/rate-limit.js";

export interface NominatimReverseResponse {
  name?: string;
  display_name?: string;
  address?: Record<string, string | undefined>;
}

export interface ParsedLocationDetails {
  area: string;
  address: string;
  landmark: string;
}

function pickFirst(
  obj: Record<string, string | undefined>,
  keys: readonly string[]
): string {
  for (const key of keys) {
    const val = obj[key]?.trim();
    if (val) return val;
  }
  return "";
}

export function parseNominatimAddress(
  data: NominatimReverseResponse
): ParsedLocationDetails {
  const addr = data.address ?? {};

  const area = pickFirst(addr, [
    "residential",
    "suburb",
    "quarter",
    "neighbourhood",
    "city_district",
    "town",
    "village",
    "city",
    "county",
    "state_district",
  ]).slice(0, 120);

  const cityPart = pickFirst(addr, ["city", "town", "village", "county"]);
  const rawAddressParts = [
    addr.house_number,
    addr.road,
    addr.residential,
    addr.neighbourhood,
    addr.quarter,
    addr.suburb,
    addr.city_district,
    cityPart,
    addr.postcode,
  ];

  const dedupedParts: string[] = [];
  const seen = new Set<string>();
  for (const part of rawAddressParts) {
    const trimmed = part?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    dedupedParts.push(trimmed);
  }

  const address = (
    dedupedParts.length > 0
      ? dedupedParts.join(", ")
      : data.display_name?.trim() ?? ""
  ).slice(0, 300);

  const poiLandmark = pickFirst(addr, [
    "amenity",
    "building",
    "shop",
    "office",
    "tourism",
    "leisure",
    "public_building",
  ]);
  const fallbackName = data.name?.trim() ?? "";
  const landmarkCandidate =
    poiLandmark ||
    (fallbackName && fallbackName.toLowerCase() !== area.toLowerCase()
      ? fallbackName
      : "");
  const landmark = landmarkCandidate.slice(0, 200);

  return { area, address, landmark };
}

export function createLocationRouter(deps: {
  disableRateLimits?: boolean;
}): Router {
  const router = Router();

  const reverseLimit = createRateLimiter({
    windowMs: 60 * 1000,
    limit: 30,
    disabled: deps.disableRateLimits,
  });

  // GET /api/location/reverse?lat=...&lng=...
  router.get("/reverse", reverseLimit, async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: apiTextBn.common.validationError });
      return;
    }

    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", lat.toFixed(6));
    url.searchParams.set("lon", lng.toFixed(6));
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "bn,en");

    try {
      const upstream = await fetch(url, {
        headers: {
          "User-Agent": "MistriBhai/1.0 (local-dev)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(6000),
      });

      if (!upstream.ok) {
        logger.warn("Reverse geocode upstream failed", {
          status: upstream.status,
        });
        res.status(502).json({ error: apiTextBn.common.serverError });
        return;
      }

      const data = (await upstream.json()) as NominatimReverseResponse;
      const parsed = parseNominatimAddress(data);
      res.json(parsed);
    } catch (err) {
      logger.warn("Reverse geocode error", {
        message: err instanceof Error ? err.message : "Unknown error",
      });
      res.status(502).json({ error: apiTextBn.common.serverError });
    }
  });

  return router;
}
