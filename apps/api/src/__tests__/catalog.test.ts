import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { runMigrations } from "../db/migrate.js";
import { createPool } from "../db/pool.js";
import { seedDatabase } from "../db/seed.js";

describe("Step 3: Catalog and active-job summary endpoints", () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = createPool(env.TEST_DATABASE_URL);
    await runMigrations(pool);
    await seedDatabase(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("returns all 6 active problem types and visit fee from the database", async () => {
    const app = createApp({ pool, disableRateLimits: true });
    const res = await request(app).get("/api/catalog");

    expect(res.status).toBe(200);
    expect(res.body.problemTypes).toHaveLength(6);
    expect(res.body.problemTypes[0]).toMatchObject({
      id: "fan",
      nameBn: "ফ্যানের সমস্যা",
      minPriceTk: 200,
      maxPriceTk: 600,
    });
    expect(res.body.settings.visitFeeTk).toBe(150);
  });

  it("returns null activeJob for unauthenticated visitors", async () => {
    const app = createApp({ pool, disableRateLimits: true });
    const res = await request(app).get("/api/jobs/active");

    expect(res.status).toBe(200);
    expect(res.body.activeJob).toBeNull();
  });
});
