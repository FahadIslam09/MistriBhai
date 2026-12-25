import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { runMigrations } from "../db/migrate.js";
import { createPool } from "../db/pool.js";
import { SAMPLE_ELECTRICIAN_USER_ID, seedDatabase } from "../db/seed.js";

describe("Step 1: Health check, migrations, and idempotent sample seed", () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = createPool(env.TEST_DATABASE_URL);
    await runMigrations(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("GET /api/health confirms API and PostgreSQL connection", async () => {
    const app = createApp({ pool });
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.database).toBe("connected");
    expect(res.body.service).toBe("mistribhai-api");
  });

  it("loads sample data cleanly and is idempotent when run twice", async () => {
    await seedDatabase(pool);
    await seedDatabase(pool);

    const problemTypesRes = await pool.query("SELECT id, name_bn, min_price_tk, max_price_tk FROM problem_types ORDER BY sort_order");
    expect(problemTypesRes.rows).toHaveLength(6);
    expect(problemTypesRes.rows[0]?.id).toBe("fan");

    const settingsRes = await pool.query<{ key: string; value: unknown }>(
      "SELECT key, value FROM app_settings WHERE key = 'visitFeeTk'"
    );
    expect(settingsRes.rows[0]?.value).toBe(150);

    const elecUsersRes = await pool.query<{ id: string; name: string; role: string; phone: string }>(
      `SELECT "id", "name", "role", "phone" FROM "user" WHERE "id" = $1`,
      [SAMPLE_ELECTRICIAN_USER_ID]
    );
    expect(elecUsersRes.rows).toHaveLength(1);
    expect(elecUsersRes.rows[0]?.name).toBe("রহিম উদ্দিন");
    expect(elecUsersRes.rows[0]?.role).toBe("electrician");

    const profileRes = await pool.query<{
      approval_status: string;
      years_experience: number;
      payment_number: string;
      rating_sum: number;
      rating_count: number;
      is_sample: boolean;
      skills: string[];
    }>(
      `SELECT approval_status, years_experience, payment_number, rating_sum, rating_count, is_sample, skills
       FROM electrician_profiles WHERE user_id = $1`,
      [SAMPLE_ELECTRICIAN_USER_ID]
    );
    expect(profileRes.rows).toHaveLength(1);
    const profile = profileRes.rows[0]!;
    expect(profile.approval_status).toBe("approved");
    expect(profile.years_experience).toBe(8);
    expect(profile.payment_number).toBe("01XXXXXXXXX");
    expect(profile.is_sample).toBe(true);
    expect(profile.skills).toHaveLength(6);

    const sampleReviewsRes = await pool.query<{ stars: number; is_sample: boolean; job_id: string | null }>(
      `SELECT stars, is_sample, job_id FROM reviews WHERE electrician_id = $1 AND is_sample = TRUE`,
      [SAMPLE_ELECTRICIAN_USER_ID]
    );
    expect(sampleReviewsRes.rows).toHaveLength(5);
    expect(sampleReviewsRes.rows.every((r) => r.is_sample && r.job_id === null)).toBe(true);

    const avg =
      sampleReviewsRes.rows.reduce((sum, r) => sum + r.stars, 0) /
      sampleReviewsRes.rows.length;
    expect(avg).toBeGreaterThanOrEqual(4);
    expect(avg).toBeLessThanOrEqual(5);
  });
});
