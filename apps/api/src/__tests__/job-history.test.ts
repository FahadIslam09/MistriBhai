import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { runMigrations } from "../db/migrate.js";
import { createPool } from "../db/pool.js";
import { SAMPLE_ELECTRICIAN_USER_ID, seedDatabase } from "../db/seed.js";
import type { EmailMessage } from "../lib/email.js";

function extractSixDigitCode(text: string): string {
  const match = text.match(/\b(\d{6})\b/);
  if (!match?.[1]) throw new Error("No 6-digit code");
  return match[1];
}

describe("Step 7: Customer job history ordering, filtering, and isolation", () => {
  let pool: Pool;
  let sentEmails: EmailMessage[];
  let app: ReturnType<typeof createApp>;

  async function registerVerifiedCustomer(email: string, name: string) {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name,
      email,
      phone: "01712345678",
      password: "Password123!",
    });
    const code = extractSixDigitCode(sentEmails[sentEmails.length - 1]!.text);
    await agent.post("/api/auth/verify-email").send({ code });
    return agent;
  }

  async function loginSampleElectrician() {
    const agent = request.agent(app);
    await agent.post("/api/auth/login").send({
      email: env.SAMPLE_ELECTRICIAN_EMAIL,
      password: env.SAMPLE_ELECTRICIAN_PASSWORD,
    });
    return agent;
  }

  beforeAll(async () => {
    pool = createPool(env.TEST_DATABASE_URL);
    await runMigrations(pool);
    await seedDatabase(pool);
  });

  beforeEach(async () => {
    sentEmails = [];
    await pool.query("DELETE FROM reviews WHERE is_sample = FALSE");
    await pool.query("DELETE FROM jobs");
    await pool.query(
      `DELETE FROM "user" WHERE "id" <> $1`,
      [SAMPLE_ELECTRICIAN_USER_ID]
    );
    await pool.query("DELETE FROM verification_codes");
    await seedDatabase(pool);

    app = createApp({
      pool,
      emailSender: {
        async send(m) {
          sentEmails.push(m);
        },
      },
      disableRateLimits: true,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  it("shows active job first then past jobs newest-to-oldest, supports completed/cancelled filters (with expired), and isolates per customer", async () => {
    const custA = await registerVerifiedCustomer("histA@example.com", "গ্রাহক এ");
    const custB = await registerVerifiedCustomer("histB@example.com", "গ্রাহক বি");
    const elec = await loginSampleElectrician();

    // Job 1 (custA): completed & unrated -> canReview = true
    const jCompletedId = (
      await custA.post("/api/jobs").send({
        problemTypeId: "fan",
        area: "ধানমন্ডি",
        address: "বাড়ি ১, রোড ১, ধানমন্ডি",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;
    await elec.post(`/api/jobs/${jCompletedId}/accept`);
    const sc = (await custA.get(`/api/jobs/${jCompletedId}`)).body.job.startCode as string;
    await elec.post(`/api/jobs/${jCompletedId}/start-code`).send({ code: sc });
    const q = (
      await elec
        .post(`/api/jobs/${jCompletedId}/quotes`)
        .send({ labourTk: 500, materialsTk: 300 })
    ).body.job.pendingQuote.id as string;
    const fc = (
      await custA.post(`/api/jobs/${jCompletedId}/quotes/${q}/approve`)
    ).body.job.finishCode as string;
    await elec.post(`/api/jobs/${jCompletedId}/finish-code`).send({ code: fc });
    await elec
      .post(`/api/jobs/${jCompletedId}/confirm-payment`)
      .send({ method: "cash" });

    // Job 2 (custA): cancelled
    const jCancelledId = (
      await custA.post("/api/jobs").send({
        problemTypeId: "wiring",
        area: "ধানমন্ডি",
        address: "বাড়ি ১, রোড ১, ধানমন্ডি",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;
    await custA.post(`/api/jobs/${jCancelledId}/cancel`).send({});

    // Job 3 (custA): expired (declined)
    const jExpiredId = (
      await custA.post("/api/jobs").send({
        problemTypeId: "no_power",
        area: "ধানমন্ডি",
        address: "বাড়ি ১, রোড ১, ধানমন্ডি",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;
    await elec.post(`/api/jobs/${jExpiredId}/decline`);

    // Job 4 (custA): currently active (searching)
    const jActiveId = (
      await custA.post("/api/jobs").send({
        problemTypeId: "light_switch",
        area: "ধানমন্ডি",
        address: "বাড়ি ১, রোড ১, ধানমন্ডি",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;

    // Job for custB (must NEVER appear in custA's history)
    const jCustBId = (
      await custB.post("/api/jobs").send({
        problemTypeId: "fan",
        area: "উত্তরা",
        address: "বাড়ি ৯৯, সেক্টর ৪, উত্তরা",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;

    // Make created_at timestamps strictly ordered so ordering test is deterministic
    await pool.query(`UPDATE jobs SET created_at = NOW() - INTERVAL '4 hours' WHERE id = $1`, [jCompletedId]);
    await pool.query(`UPDATE jobs SET created_at = NOW() - INTERVAL '3 hours' WHERE id = $1`, [jCancelledId]);
    await pool.query(`UPDATE jobs SET created_at = NOW() - INTERVAL '2 hours' WHERE id = $1`, [jExpiredId]);
    await pool.query(`UPDATE jobs SET created_at = NOW() - INTERVAL '5 hours' WHERE id = $1`, [jActiveId]);

    // Filter = all: active job MUST be first even though its created_at is oldest; then expired, cancelled, completed (newest to oldest)
    const allRes = await custA.get("/api/jobs");
    expect(allRes.status).toBe(200);
    const allIds = allRes.body.jobs.map((j: { id: string }) => j.id);
    expect(allIds).toEqual([jActiveId, jExpiredId, jCancelledId, jCompletedId]);
    expect(allIds).not.toContain(jCustBId);

    const completedItem = allRes.body.jobs.find((j: { id: string }) => j.id === jCompletedId);
    expect(completedItem.canReview).toBe(true);
    expect(completedItem.finalAmountTk).toBe(800);
    expect(completedItem.electricianName).toBe("রহিম উদ্দিন");

    // Filter = completed
    const compRes = await custA.get("/api/jobs?filter=completed");
    expect(compRes.status).toBe(200);
    expect(compRes.body.jobs.map((j: { id: string }) => j.id)).toEqual([jCompletedId]);

    // Filter = cancelled (includes BOTH cancelled and expired!)
    const cancRes = await custA.get("/api/jobs?filter=cancelled");
    expect(cancRes.status).toBe(200);
    expect(cancRes.body.jobs.map((j: { id: string }) => j.id)).toEqual([
      jExpiredId,
      jCancelledId,
    ]);

    // Customer B sees ONLY their own job
    const custBRes = await custB.get("/api/jobs");
    expect(custBRes.status).toBe(200);
    expect(custBRes.body.jobs.map((j: { id: string }) => j.id)).toEqual([jCustBId]);
  });
});
