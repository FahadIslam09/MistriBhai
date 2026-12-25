import crypto from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { runMigrations } from "../db/migrate.js";
import { createPool } from "../db/pool.js";
import { SAMPLE_ELECTRICIAN_USER_ID, seedDatabase } from "../db/seed.js";
import { createAuth } from "../lib/auth.js";
import { expireOverdueJobs } from "../lib/deadline-sweeper.js";
import type { EmailMessage } from "../lib/email.js";

function extractSixDigitCode(text: string): string {
  const match = text.match(/\b(\d{6})\b/);
  if (!match?.[1]) throw new Error("No 6-digit code in email");
  return match[1];
}

describe("Step 5: Job state machine, race safety, expiration, privacy, and codes", () => {
  let pool: Pool;
  let sentEmails: EmailMessage[];
  let failNextEmail = false;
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
    const res = await agent.post("/api/auth/login").send({
      email: env.SAMPLE_ELECTRICIAN_EMAIL,
      password: env.SAMPLE_ELECTRICIAN_PASSWORD,
    });
    expect(res.status).toBe(200);
    return agent;
  }

  async function createSecondApprovedElectrician(email: string, password: string) {
    const userId = `test-elec-${crypto.randomUUID()}`;
    const auth = createAuth(pool);
    const hash = await (await auth.$context).password.hash(password);
    await pool.query(
      `INSERT INTO "user" ("id", "name", "email", "emailVerified", "phone", "role", "status")
       VALUES ($1, 'করিম মিয়া', $2, TRUE, '01XXXXXXXXX', 'electrician', 'active')`,
      [userId, email]
    );
    await pool.query(
      `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password")
       VALUES ($1, $2, 'credential', $2, $3)`,
      [crypto.randomUUID(), userId, hash]
    );
    await pool.query(
      `INSERT INTO electrician_profiles (user_id, approval_status, skills, years_experience, payment_number, is_sample)
       VALUES ($1, 'approved', ARRAY['fan','wiring','other'], 5, '01XXXXXXXXX', TRUE)`,
      [userId]
    );
    const agent = request.agent(app);
    const loginRes = await agent.post("/api/auth/login").send({ email, password });
    expect(loginRes.status).toBe(200);
    return { userId, agent };
  }

  beforeAll(async () => {
    pool = createPool(env.TEST_DATABASE_URL);
    await runMigrations(pool);
    await seedDatabase(pool);
  });

  beforeEach(async () => {
    sentEmails = [];
    failNextEmail = false;
    await pool.query("DELETE FROM jobs");
    await pool.query(
      `DELETE FROM "user" WHERE "id" <> $1`,
      [SAMPLE_ELECTRICIAN_USER_ID]
    );
    await pool.query("DELETE FROM verification_codes");

    app = createApp({
      pool,
      emailSender: {
        async send(message) {
          if (failNextEmail) {
            failNextEmail = false;
            throw new Error("Simulated SMTP failure");
          }
          sentEmails.push(message);
        },
      },
      disableRateLimits: true,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  it("runs the full lifecycle (with quote reject, 500+300 quote, extra quote, finish code, payment) and enforces privacy & forbidden transitions", async () => {
    const customer = await registerVerifiedCustomer("cust1@example.com", "সাকিব আহমেদ");
    const otherCustomer = await registerVerifiedCustomer("cust2@example.com", "অন্য গ্রাহক");
    const electrician = await loginSampleElectrician();

    // 1. Customer creates job -> searching
    const createRes = await customer.post("/api/jobs").send({
      problemTypeId: "fan",
      description: "ফ্যান ধীরে ঘুরছে",
      area: "মিরপুর ১০",
      address: "বাসা ৩৪, রোড ৮, ব্লক বি, মিরপুর ১০",
      landmark: "শাহ আলী প্লাজার পেছনে",
      electricianId: SAMPLE_ELECTRICIAN_USER_ID,
    });
    expect(createRes.status).toBe(201);
    const jobId = createRes.body.id as string;

    // Privacy check BEFORE acceptance: electrician workspace shows area, NOT exact address or customer phone
    const wsBefore = await electrician.get("/api/electrician/workspace");
    expect(wsBefore.status).toBe(200);
    expect(wsBefore.body.incomingOffers).toHaveLength(1);
    const offerView = wsBefore.body.incomingOffers[0];
    expect(offerView.area).toBe("মিরপুর ১০");
    expect(offerView.address).toBeNull();
    expect(offerView.landmark).toBeNull();
    expect(offerView.customer.phone).toBeNull();
    expect(offerView.startCode).toBeUndefined();
    expect(offerView.finishCode).toBeUndefined();

    // Forbidden: another customer cannot view or cancel this job
    expect((await otherCustomer.get(`/api/jobs/${jobId}`)).status).toBe(403);
    expect((await otherCustomer.post(`/api/jobs/${jobId}/cancel`).send({})).status).toBe(403);

    // Forbidden: cannot send quote while still searching
    const quoteWhileSearching = await electrician
      .post(`/api/jobs/${jobId}/quotes`)
      .send({ labourTk: 500, materialsTk: 300 });
    expect(quoteWhileSearching.status).toBe(403);

    // 2. Accept job even when email sending fails!
    failNextEmail = true;
    const acceptRes = await electrician.post(`/api/jobs/${jobId}/accept`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.job.state).toBe("accepted");
    // Contact info IS visible now during accepted state
    expect(acceptRes.body.job.address).toBe("বাসা ৩৪, রোড ৮, ব্লক বি, মিরপুর ১০");
    expect(acceptRes.body.job.customer.phone).toBe("01712345678");
    // Codes NEVER sent to electrician
    expect(acceptRes.body.job.startCode).toBeUndefined();
    expect(acceptRes.body.job.finishCode).toBeUndefined();

    // Customer gets startCode & electrician phone
    const custAccepted = await customer.get(`/api/jobs/${jobId}`);
    expect(custAccepted.status).toBe(200);
    const startCode = custAccepted.body.job.startCode as string;
    expect(startCode).toMatch(/^\d{4}$/);
    expect(custAccepted.body.job.electrician.phone).toBe("01XXXXXXXXX");

    // Verify electrician response NEVER contains startCode string anywhere
    const elecViewAccepted = await electrician.get(`/api/jobs/${jobId}`);
    expect(elecViewAccepted.body.job.startCode).toBeUndefined();
    expect(JSON.stringify(elecViewAccepted.body)).not.toContain(`"startCode"`);

    // Forbidden: cannot send quote while accepted (not arrived yet)
    expect(
      (
        await electrician
          .post(`/api/jobs/${jobId}/quotes`)
          .send({ labourTk: 500, materialsTk: 300 })
      ).status
    ).toBe(409);

    // 3. Electrician enters start code -> arrived
    const arriveRes = await electrician
      .post(`/api/jobs/${jobId}/start-code`)
      .send({ code: startCode });
    expect(arriveRes.status).toBe(200);
    expect(arriveRes.body.job.state).toBe("arrived");

    // Forbidden: customer can no longer cancel once arrived
    expect((await customer.post(`/api/jobs/${jobId}/cancel`).send({})).status).toBe(409);

    // 4. Electrician sends initial quote -> customer rejects -> electrician sends 500 + 300 quote
    const firstQuote = await electrician
      .post(`/api/jobs/${jobId}/quotes`)
      .send({ labourTk: 900, materialsTk: 200, note: "প্রথম হিসাব" });
    expect(firstQuote.status).toBe(201);
    const firstQuoteId = firstQuote.body.job.pendingQuote.id as string;

    // Forbidden: cannot send a second pending quote while one is waiting
    expect(
      (
        await electrician
          .post(`/api/jobs/${jobId}/quotes`)
          .send({ labourTk: 400, materialsTk: 100 })
      ).status
    ).toBe(409);

    // Other customer cannot reject or approve
    expect(
      (await otherCustomer.post(`/api/jobs/${jobId}/quotes/${firstQuoteId}/reject`)).status
    ).toBe(403);

    const rejectRes = await customer.post(`/api/jobs/${jobId}/quotes/${firstQuoteId}/reject`);
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.job.state).toBe("arrived");
    expect(rejectRes.body.job.pendingQuote).toBeNull();

    // Electrician sends 500 + 300 = 800 quote (with Bangla digits!)
    const secondQuote = await electrician
      .post(`/api/jobs/${jobId}/quotes`)
      .send({ labourTk: "৫০০", materialsTk: "৩০০", note: "ক্যাপাসিটর বদলানো" });
    expect(secondQuote.status).toBe(201);
    const secondQuoteId = secondQuote.body.job.pendingQuote.id as string;

    // Forbidden: electrician cannot approve own quote
    expect(
      (await electrician.post(`/api/jobs/${jobId}/quotes/${secondQuoteId}/approve`)).status
    ).toBe(403);

    // 5. Customer approves quote -> in_progress & finish code created
    const approveRes = await customer.post(`/api/jobs/${jobId}/quotes/${secondQuoteId}/approve`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.job.state).toBe("in_progress");
    const finishCode = approveRes.body.job.finishCode as string;
    expect(finishCode).toMatch(/^\d{4}$/);

    // Electrician does NOT receive finishCode
    const elecInProgress = await electrician.get(`/api/jobs/${jobId}`);
    expect(elecInProgress.body.job.finishCode).toBeUndefined();

    // 6. Extra quote during in_progress blocks finish-code until decided
    const extraQuote = await electrician
      .post(`/api/jobs/${jobId}/quotes`)
      .send({ labourTk: 0, materialsTk: 100, note: "অতিরিক্ত তার" });
    expect(extraQuote.status).toBe(201);
    const extraQuoteId = extraQuote.body.job.pendingQuote.id as string;

    // Finish code refused while extra quote pending
    const blockedFinish = await electrician
      .post(`/api/jobs/${jobId}/finish-code`)
      .send({ code: finishCode });
    expect(blockedFinish.status).toBe(409);

    // Customer rejects extra quote (bill stays 800)
    await customer.post(`/api/jobs/${jobId}/quotes/${extraQuoteId}/reject`);

    // 7. Electrician enters finish code -> awaiting_payment with 800 tk (visit fee waived!)
    const finishRes = await electrician
      .post(`/api/jobs/${jobId}/finish-code`)
      .send({ code: finishCode });
    expect(finishRes.status).toBe(200);
    expect(finishRes.body.job.state).toBe("awaiting_payment");
    expect(finishRes.body.job.outcome).toBe("work_completed");
    expect(finishRes.body.job.finalAmountTk).toBe(800);

    // Forbidden: customer cannot confirm payment
    expect(
      (await customer.post(`/api/jobs/${jobId}/confirm-payment`).send({ method: "cash" })).status
    ).toBe(403);

    // 8. Electrician confirms payment -> completed (idempotent if called twice)
    const pay1 = await electrician
      .post(`/api/jobs/${jobId}/confirm-payment`)
      .send({ method: "cash" });
    expect(pay1.status).toBe(200);
    expect(pay1.body.job.state).toBe("completed");
    expect(pay1.body.job.payment.amountTk).toBe(800);
    expect(pay1.body.job.payment.method).toBe("cash");

    const pay2 = await electrician
      .post(`/api/jobs/${jobId}/confirm-payment`)
      .send({ method: "bkash" });
    expect(pay2.status).toBe(200);
    const payCount = await pool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM job_payments WHERE job_id = $1`,
      [jobId]
    );
    expect(payCount.rows[0]?.cnt).toBe(1);

    // Privacy check AFTER completion: electrician no longer sees customer phone or exact address
    const elecAfterComplete = await electrician.get(`/api/jobs/${jobId}`);
    expect(elecAfterComplete.body.job.address).toBeNull();
    expect(elecAfterComplete.body.job.customer.phone).toBeNull();
  });

  it("allows only ONE winner when two electricians accept at the exact same moment", async () => {
    const customer = await registerVerifiedCustomer("race@example.com", "রেস গ্রাহক");
    const elec1 = await loginSampleElectrician();
    const elec2 = await createSecondApprovedElectrician("elec2@example.com", "Electrician2!");

    const createRes = await customer.post("/api/jobs").send({
      problemTypeId: "fan",
      area: "উত্তরা",
      address: "বাড়ি ৫, রোড ২, সেক্টর ৭, উত্তরা",
      electricianId: SAMPLE_ELECTRICIAN_USER_ID,
    });
    const jobId = createRes.body.id as string;

    // Offer the same job to the second electrician as well
    await pool.query(
      `INSERT INTO job_offers (job_id, electrician_id, status) VALUES ($1, $2, 'pending')`,
      [jobId, elec2.userId]
    );

    // Fire two accepts simultaneously
    const [res1, res2] = await Promise.all([
      elec1.post(`/api/jobs/${jobId}/accept`),
      elec2.agent.post(`/api/jobs/${jobId}/accept`),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 409]);
  });

  it("expires unanswered searching requests via DB deadline even after a simulated server restart", async () => {
    const customer = await registerVerifiedCustomer("expire@example.com", "মেয়াদ গ্রাহক");
    const electrician = await loginSampleElectrician();

    const createRes = await customer.post("/api/jobs").send({
      problemTypeId: "light_switch",
      area: "বনানী",
      address: "রোড ১১, বাসা ২২, বনানী",
      electricianId: SAMPLE_ELECTRICIAN_USER_ID,
    });
    const jobId = createRes.body.id as string;

    // Simulate deadline passing across a restart (DB stores deadline)
    await pool.query(
      `UPDATE jobs SET search_deadline_at = NOW() - INTERVAL '10 seconds' WHERE id = $1`,
      [jobId]
    );

    const expiredIds = await expireOverdueJobs(pool);
    expect(expiredIds).toContain(jobId);

    const checkRes = await customer.get(`/api/jobs/${jobId}`);
    expect(checkRes.body.job.state).toBe("expired");

    // Late accept is refused
    const lateAccept = await electrician.post(`/api/jobs/${jobId}/accept`);
    expect(lateAccept.status).toBe(409);
  });

  it("locks a 4-digit code after 5 wrong attempts until customer generates a new code", async () => {
    const customer = await registerVerifiedCustomer("codes@example.com", "কোড গ্রাহক");
    const electrician = await loginSampleElectrician();

    const createRes = await customer.post("/api/jobs").send({
      problemTypeId: "fan",
      area: "মোহাম্মদপুর",
      address: "তাজমহল রোড, বাসা ৯, মোহাম্মদপুর",
      electricianId: SAMPLE_ELECTRICIAN_USER_ID,
    });
    const jobId = createRes.body.id as string;

    await electrician.post(`/api/jobs/${jobId}/accept`);
    const jobBefore = await customer.get(`/api/jobs/${jobId}`);
    const realCode = jobBefore.body.job.startCode as string;
    const wrongCode = realCode === "0000" ? "1111" : "0000";

    // 4 wrong attempts -> 400
    for (let i = 0; i < 4; i++) {
      const r = await electrician.post(`/api/jobs/${jobId}/start-code`).send({ code: wrongCode });
      expect(r.status).toBe(400);
      expect(r.body.code).toBe("CODE_WRONG");
    }

    // 5th wrong attempt -> 429 CODE_LOCKED
    const fifth = await electrician.post(`/api/jobs/${jobId}/start-code`).send({ code: wrongCode });
    expect(fifth.status).toBe(429);
    expect(fifth.body.code).toBe("CODE_LOCKED");

    // Even the original valid code is now refused!
    const validAfterLock = await electrician
      .post(`/api/jobs/${jobId}/start-code`)
      .send({ code: realCode });
    expect(validAfterLock.status).toBe(429);
    expect(validAfterLock.body.code).toBe("CODE_LOCKED");

    // Customer sees startCodeLocked = true and taps "নতুন কোড"
    const custLocked = await customer.get(`/api/jobs/${jobId}`);
    expect(custLocked.body.job.startCodeLocked).toBe(true);

    const regenRes = await customer.post(`/api/jobs/${jobId}/regenerate-code`);
    expect(regenRes.status).toBe(200);
    expect(regenRes.body.job.startCodeLocked).toBe(false);
    const freshCode = regenRes.body.job.startCode as string;
    expect(freshCode).toMatch(/^\d{4}$/);

    // Electrician succeeds with the newly generated code
    const unlockArrive = await electrician
      .post(`/api/jobs/${jobId}/start-code`)
      .send({ code: freshCode });
    expect(unlockArrive.status).toBe(200);
    expect(unlockArrive.body.job.state).toBe("arrived");
  });

  it("supports end-visit (visit-only fee), decline (-> expired), and customer cancel from searching & accepted", async () => {
    const customer = await registerVerifiedCustomer("visit@example.com", "ভিজিট গ্রাহক");
    const electrician = await loginSampleElectrician();

    // Case A: Decline -> expired
    const j1 = (
      await customer.post("/api/jobs").send({
        problemTypeId: "wiring",
        area: "গুলশান",
        address: "রোড ৪, বাসা ১, গুলশান ১",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;

    const declineRes = await electrician.post(`/api/jobs/${j1}/decline`);
    expect(declineRes.status).toBe(200);
    expect(declineRes.body.job.state).toBe("expired");

    // Case B: Customer cancels from accepted
    const j2 = (
      await customer.post("/api/jobs").send({
        problemTypeId: "wiring",
        area: "গুলশান",
        address: "রোড ৪, বাসা ১, গুলশান ১",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;

    await electrician.post(`/api/jobs/${j2}/accept`);
    const cancelRes = await customer
      .post(`/api/jobs/${j2}/cancel`)
      .send({ reason: "পরিকল্পনা বদলেছে" });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.job.state).toBe("cancelled");

    // Case C: Visit-only job rejects waiting quote and charges visitFeeTk (150)
    const j3 = (
      await customer.post("/api/jobs").send({
        problemTypeId: "wiring",
        area: "গুলশান",
        address: "রোড ৪, বাসা ১, গুলশান ১",
        electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      })
    ).body.id as string;

    await electrician.post(`/api/jobs/${j3}/accept`);
    const sc = (await customer.get(`/api/jobs/${j3}`)).body.job.startCode as string;
    await electrician.post(`/api/jobs/${j3}/start-code`).send({ code: sc });
    await electrician
      .post(`/api/jobs/${j3}/quotes`)
      .send({ labourTk: 1200, materialsTk: 500 });

    const endVisitRes = await customer.post(`/api/jobs/${j3}/end-visit`);
    expect(endVisitRes.status).toBe(200);
    expect(endVisitRes.body.job.state).toBe("awaiting_payment");
    expect(endVisitRes.body.job.outcome).toBe("visit_only");
    expect(endVisitRes.body.job.finalAmountTk).toBe(150);
    expect(endVisitRes.body.job.pendingQuote).toBeNull();
  });
});
