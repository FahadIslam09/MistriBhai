import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { createPool } from "../db/pool.js";
import { parseNominatimAddress } from "../routes/location.js";

describe("Location reverse geocoding", () => {
  const pool = createPool();
  const app = createApp({ pool, disableRateLimits: true });

  beforeAll(async () => {
    await pool.query("SELECT 1");
  });

  afterAll(async () => {
    await pool.end();
  });

  it("extracts area, deduplicated address, and POI landmark from Nominatim payloads", () => {
    const mirpur = parseNominatimAddress({
      name: "S R Electronics",
      display_name:
        "S R Electronics, 9, বেগম রোকেয়া সরণী, ফলপট্টি, পূর্ব মনিপুর, কাজীপাড়া, ঢাকা, 1216, বাংলাদেশ",
      address: {
        shop: "S R Electronics",
        house_number: "9",
        road: "বেগম রোকেয়া সরণী",
        neighbourhood: "ফলপট্টি",
        quarter: "পূর্ব মনিপুর",
        suburb: "কাজীপাড়া",
        city: "ঢাকা",
        postcode: "1216",
      },
    });

    expect(mirpur.area).toBe("কাজীপাড়া");
    expect(mirpur.address).toBe(
      "9, বেগম রোকেয়া সরণী, ফলপট্টি, পূর্ব মনিপুর, কাজীপাড়া, ঢাকা, 1216"
    );
    expect(mirpur.landmark).toBe("S R Electronics");

    const dhanmondi = parseNominatimAddress({
      name: "",
      display_name: "ধানমন্ডি আবাসিক এলাকা, লালমাটিয়া, ঢাকা মহানগর, 1205, বাংলাদেশ",
      address: {
        residential: "ধানমন্ডি আবাসিক এলাকা",
        suburb: "লালমাটিয়া",
        county: "ঢাকা মহানগর",
        postcode: "1205",
      },
    });

    expect(dhanmondi.area).toBe("ধানমন্ডি আবাসিক এলাকা");
    expect(dhanmondi.address).toBe(
      "ধানমন্ডি আবাসিক এলাকা, লালমাটিয়া, ঢাকা মহানগর, 1205"
    );
    expect(dhanmondi.landmark).toBe("");
  });

  it("rejects missing or out-of-range coordinates with 400", async () => {
    const res1 = await request(app).get("/api/location/reverse?lat=abc&lng=90.4");
    expect(res1.status).toBe(400);

    const res2 = await request(app).get("/api/location/reverse?lat=95&lng=90.4");
    expect(res2.status).toBe(400);
  });
});
