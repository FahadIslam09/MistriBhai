import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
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
  if (!match?.[1]) throw new Error("No 6-digit code in email");
  return match[1];
}

describe("Step 4: Electricians, service request creation, and secure photo upload", () => {
  let pool: Pool;
  let uploadsDir: string;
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
    const lastEmail = sentEmails[sentEmails.length - 1]!;
    const code = extractSixDigitCode(lastEmail.text);
    await agent.post("/api/auth/verify-email").send({ code });
    return agent;
  }

  beforeAll(async () => {
    pool = createPool(env.TEST_DATABASE_URL);
    uploadsDir = await fs.mkdtemp(path.join(os.tmpdir(), "mistribhai-uploads-"));
    await runMigrations(pool);
    await seedDatabase(pool);
  });

  beforeEach(async () => {
    sentEmails = [];
    await pool.query("DELETE FROM jobs");
    await pool.query(
      `DELETE FROM "user" WHERE "id" <> $1`,
      [SAMPLE_ELECTRICIAN_USER_ID]
    );
    await pool.query("DELETE FROM verification_codes");

    app = createApp({
      pool,
      uploadsDir,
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
    await fs.rm(uploadsDir, { recursive: true, force: true });
  });

  it("lists sample electrician and profile without leaking private contact info", async () => {
    const listRes = await request(app).get("/api/electricians?problemTypeId=fan");
    expect(listRes.status).toBe(200);
    expect(listRes.body.electricians).toHaveLength(1);
    const elec = listRes.body.electricians[0];
    expect(elec.name).toBe("রহিম উদ্দিন");
    expect(elec.isSample).toBe(true);
    expect(elec.yearsExperience).toBe(8);
    expect(elec.visitFeeTk).toBe(150);
    expect(elec.phone).toBeUndefined();
    expect(elec.paymentNumber).toBeUndefined();

    const profRes = await request(app).get(
      `/api/electricians/${SAMPLE_ELECTRICIAN_USER_ID}`
    );
    expect(profRes.status).toBe(200);
    expect(profRes.body.electrician.reviews).toHaveLength(5);
    expect(profRes.body.electrician.reviews.every((r: { isSample: boolean }) => r.isSample)).toBe(true);
    expect(profRes.body.electrician.phone).toBeUndefined();
    expect(profRes.body.electrician.paymentNumber).toBeUndefined();
  });

  it("creates a job with a validated, re-encoded photo, enforces idempotency and active job limit, and restricts photo access", async () => {
    const customer1 = await registerVerifiedCustomer("c1@example.com", "কাস্টমার এক");
    const customer2 = await registerVerifiedCustomer("c2@example.com", "কাস্টমার দুই");

    // "other" problem requires description
    const missingDesc = await customer1.post("/api/jobs").send({
      problemTypeId: "other",
      area: "ধানমন্ডি",
      address: "বাড়ি ১২, রোড ৫, ধানমন্ডি",
      electricianId: SAMPLE_ELECTRICIAN_USER_ID,
    });
    expect(missingDesc.status).toBe(400);

    // Reject fake image masquerading as .jpg
    const fakeImgRes = await customer1
      .post("/api/jobs")
      .field("problemTypeId", "fan")
      .field("area", "ধানমন্ডি")
      .field("address", "বাড়ি ১২, রোড ৫, ধানমন্ডি")
      .field("electricianId", SAMPLE_ELECTRICIAN_USER_ID)
      .attach("photo", Buffer.from("not-a-real-image-script"), "fake.jpg");
    expect(fakeImgRes.status).toBe(400);

    // Create a valid PNG image in memory
    const realPng = await sharp({
      create: {
        width: 120,
        height: 80,
        channels: 3,
        background: { r: 11, g: 93, b: 75 },
      },
    })
      .png()
      .toBuffer();

    const idemKey = "req-idem-key-001";
    const createdRes = await customer1
      .post("/api/jobs")
      .field("problemTypeId", "fan")
      .field("hasHazard", "false")
      .field("description", "ফ্যান ঘুরছে না")
      .field("area", "ধানমন্ডি")
      .field("address", "বাড়ি ১২, রোড ৫, ধানমন্ডি")
      .field("landmark", "সাতমসজিদ রোডের পাশে")
      .field("lat", "23.7461")
      .field("lng", "90.3742")
      .field("electricianId", SAMPLE_ELECTRICIAN_USER_ID)
      .field("idempotencyKey", idemKey)
      .attach("photo", realPng, "fan.png");

    expect(createdRes.status).toBe(201);
    const jobId = createdRes.body.id as string;
    expect(createdRes.body.state).toBe("searching");

    // Repeating with the same idempotencyKey returns the exact same job (no duplicate)
    const duplicateSameKey = await customer1.post("/api/jobs").send({
      problemTypeId: "fan",
      area: "ধানমন্ডি",
      address: "বাড়ি ১২, রোড ৫, ধানমন্ডি",
      electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      idempotencyKey: idemKey,
    });
    expect(duplicateSameKey.status).toBe(200);
    expect(duplicateSameKey.body.id).toBe(jobId);

    // Attempting a second active job with a new key is refused
    const secondActive = await customer1.post("/api/jobs").send({
      problemTypeId: "wiring",
      area: "ধানমন্ডি",
      address: "বাড়ি ১২, রোড ৫, ধানমন্ডি",
      electricianId: SAMPLE_ELECTRICIAN_USER_ID,
      idempotencyKey: "req-idem-key-002",
    });
    expect(secondActive.status).toBe(409);
    expect(secondActive.body.activeJobId).toBe(jobId);

    // Photo access checks: customer1 OK, offered electrician OK, customer2 403, anonymous 401
    const anonPhoto = await request(app).get(`/api/jobs/${jobId}/photo`);
    expect(anonPhoto.status).toBe(401);

    const c2Photo = await customer2.get(`/api/jobs/${jobId}/photo`);
    expect(c2Photo.status).toBe(403);

    const c1Photo = await customer1.get(`/api/jobs/${jobId}/photo`);
    expect(c1Photo.status).toBe(200);
    expect(c1Photo.headers["content-type"]).toContain("image/webp");

    const elecAgent = request.agent(app);
    await elecAgent.post("/api/auth/login").send({
      email: env.SAMPLE_ELECTRICIAN_EMAIL,
      password: env.SAMPLE_ELECTRICIAN_PASSWORD,
    });
    const elecPhoto = await elecAgent.get(`/api/jobs/${jobId}/photo`);
    expect(elecPhoto.status).toBe(200);
  });
});
