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

describe("Step 6: Payment bills, receipt, and reviews", () => {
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

  async function completeWorkJob(
    customer: ReturnType<typeof request.agent>,
    electrician: ReturnType<typeof request.agent>,
    labourTk: number,
    materialsTk: number
  ): Promise<string> {
    const jobId = (
      await customer.post("/api/jobs").send({
        problemTypeId: "fan",
        area: "ধানমন্ডি",
        address: "বাড়ি ১০, রোড ৬, ধানমন্ডি",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;

    await electrician.post(`/api/jobs/${jobId}/accept`);
    const sc = (await customer.get(`/api/jobs/${jobId}`)).body.job.startCode as string;
    await electrician.post(`/api/jobs/${jobId}/start-code`).send({ code: sc });

    const quoteRes = await electrician
      .post(`/api/jobs/${jobId}/quotes`)
      .send({ labourTk, materialsTk, note: "কাজ সম্পন্ন" });
    const quoteId = quoteRes.body.job.pendingQuote.id as string;

    const approveRes = await customer.post(`/api/jobs/${jobId}/quotes/${quoteId}/approve`);
    const fc = approveRes.body.job.finishCode as string;
    await electrician.post(`/api/jobs/${jobId}/finish-code`).send({ code: fc });
    await electrician.post(`/api/jobs/${jobId}/confirm-payment`).send({ method: "bkash" });
    return jobId;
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

  it("produces 800 tk bill for 500+300 work job, updates electrician profile rating immediately on review, and blocks duplicate and unauthorized reviews", async () => {
    const customer = await registerVerifiedCustomer("rev1@example.com", "ইমরান হোসেন");
    const otherCustomer = await registerVerifiedCustomer("rev2@example.com", "অন্যজন");
    const electrician = await loginSampleElectrician();

    const jobId = await completeWorkJob(customer, electrician, 500, 300);

    // Verify receipt data
    const jobRes = await customer.get(`/api/jobs/${jobId}`);
    expect(jobRes.status).toBe(200);
    expect(jobRes.body.job.state).toBe("completed");
    expect(jobRes.body.job.outcome).toBe("work_completed");
    expect(jobRes.body.job.approvedLabourTk).toBe(500);
    expect(jobRes.body.job.approvedMaterialsTk).toBe(300);
    expect(jobRes.body.job.finalAmountTk).toBe(800);
    expect(jobRes.body.job.payment.amountTk).toBe(800);
    expect(jobRes.body.job.payment.method).toBe("bkash");
    expect(jobRes.body.job.canReview).toBe(true);

    // Another user cannot submit a review
    const otherRev = await otherCustomer.post(`/api/jobs/${jobId}/review`).send({
      stars: 1,
      comment: "অবৈধ রিভিউ",
    });
    expect(otherRev.status).toBe(403);

    // Customer submits review -> electrician profile average & count update immediately
    const revRes = await customer.post(`/api/jobs/${jobId}/review`).send({
      stars: 5,
      tags: ["on_time", "fair_price"],
      comment: "অসাধারণ কাজ করেছেন!",
    });
    expect(revRes.status).toBe(201);
    expect(revRes.body.job.review.stars).toBe(5);
    expect(revRes.body.job.canReview).toBe(false);

    // Check electrician profile updated from 5 reviews (sum 23, avg 4.6) to 6 reviews (sum 28, avg 4.67)
    const profileRes = await request(app).get(
      `/api/electricians/${SAMPLE_ELECTRICIAN_USER_ID}`
    );
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.electrician.ratingCount).toBe(6);
    expect(profileRes.body.electrician.ratingAverage).toBe(4.67);
    expect(profileRes.body.electrician.reviews[0].comment).toBe("অসাধারণ কাজ করেছেন!");
    expect(profileRes.body.electrician.reviews[0].isSample).toBe(false);

    // Second review on same job is refused
    const secondRev = await customer.post(`/api/jobs/${jobId}/review`).send({
      stars: 4,
      comment: "দ্বিতীয় রিভিউ",
    });
    expect(secondRev.status).toBe(409);
  });

  it("refuses late reviews after the 14-day review period and charges only visit fee on visit-only jobs", async () => {
    const customer = await registerVerifiedCustomer("late@example.com", "দেরি গ্রাহক");
    const electrician = await loginSampleElectrician();

    // Visit-only job
    const visitJobId = (
      await customer.post("/api/jobs").send({
        problemTypeId: "wiring",
        area: "বনানী",
        address: "রোড ৭, বাসা ৩, বনানী",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;

    await electrician.post(`/api/jobs/${visitJobId}/accept`);
    const sc = (await customer.get(`/api/jobs/${visitJobId}`)).body.job.startCode as string;
    await electrician.post(`/api/jobs/${visitJobId}/start-code`).send({ code: sc });
    await customer.post(`/api/jobs/${visitJobId}/end-visit`);

    // Confirm payment twice -> still 1 payment of 150 tk
    await electrician
      .post(`/api/jobs/${visitJobId}/confirm-payment`)
      .send({ method: "cash" });
    await electrician
      .post(`/api/jobs/${visitJobId}/confirm-payment`)
      .send({ method: "nagad" });

    const payCount = await pool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM job_payments WHERE job_id = $1`,
      [visitJobId]
    );
    expect(payCount.rows[0]?.cnt).toBe(1);

    const visitDetail = await customer.get(`/api/jobs/${visitJobId}`);
    expect(visitDetail.body.job.outcome).toBe("visit_only");
    expect(visitDetail.body.job.finalAmountTk).toBe(150);
    expect(visitDetail.body.job.payment.amountTk).toBe(150);

    // Backdate completed_at to 15 days ago -> late review refused!
    await pool.query(
      `UPDATE jobs SET completed_at = NOW() - INTERVAL '15 days' WHERE id = $1`,
      [visitJobId]
    );

    const lateDetail = await customer.get(`/api/jobs/${visitJobId}`);
    expect(lateDetail.body.job.canReview).toBe(false);

    const lateRev = await customer.post(`/api/jobs/${visitJobId}/review`).send({
      stars: 5,
      comment: "অনেক পরে দেওয়া রিভিউ",
    });
    expect(lateRev.status).toBe(409);
  });
});
