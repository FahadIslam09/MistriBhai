import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { runMigrations } from "../db/migrate.js";
import { createPool } from "../db/pool.js";
import {
  ProductionResetRefusedError,
  resetDemoDatabase,
} from "../db/reset-demo.js";
import { SAMPLE_ELECTRICIAN_USER_ID, seedDatabase } from "../db/seed.js";
import type { EmailMessage } from "../lib/email.js";

function extractSixDigitCode(text: string): string {
  const match = text.match(/\b(\d{6})\b/);
  if (!match?.[1]) throw new Error("No 6-digit code");
  return match[1];
}

describe("Step 8: Demo reset safety and clean restoration", () => {
  let pool: Pool;
  let uploadsDir: string;

  beforeAll(async () => {
    pool = createPool(env.TEST_DATABASE_URL);
    uploadsDir = await fs.mkdtemp(path.join(os.tmpdir(), "mistribhai-reset-"));
    await runMigrations(pool);
    await seedDatabase(pool);
  });

  afterAll(async () => {
    await pool.end();
    await fs.rm(uploadsDir, { recursive: true, force: true });
  });

  it("refuses to run when nodeEnv is production", async () => {
    await expect(
      resetDemoDatabase(pool, { nodeEnv: "production", uploadsDir })
    ).rejects.toBeInstanceOf(ProductionResetRefusedError);
  });

  it("clears customers, jobs, and uploaded photos, and restores clean sample data", async () => {
    const sentEmails: EmailMessage[] = [];
    const app = createApp({
      pool,
      uploadsDir,
      emailSender: {
        async send(m) {
          sentEmails.push(m);
        },
      },
      disableRateLimits: true,
    });

    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name: "রিসেট গ্রাহক",
      email: "reset-me@example.com",
      phone: "01712345678",
      password: "Password123!",
    });
    const code = extractSixDigitCode(sentEmails[0]!.text);
    await agent.post("/api/auth/verify-email").send({ code });
    await agent.post("/api/jobs").send({
      problemTypeId: "fan",
      area: "ধানমন্ডি",
      address: "রোড ১, বাসা ২, ধানমন্ডি",
      electricianId: SAMPLE_ELECTRICIAN_USER_ID,
    });

    // Drop a dummy file in uploads/jobs
    await fs.mkdir(path.join(uploadsDir, "jobs"), { recursive: true });
    await fs.writeFile(path.join(uploadsDir, "jobs", "temp.webp"), "dummy");

    await resetDemoDatabase(pool, { nodeEnv: "development", uploadsDir });

    const jobsCnt = (await pool.query<{ cnt: number }>("SELECT COUNT(*)::int AS cnt FROM jobs")).rows[0]?.cnt;
    const usersCnt = (await pool.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM "user"`)).rows[0]?.cnt;
    const reviewsCnt = (await pool.query<{ cnt: number }>("SELECT COUNT(*)::int AS cnt FROM reviews")).rows[0]?.cnt;
    const uploadedFiles = await fs.readdir(path.join(uploadsDir, "jobs"));

    expect(jobsCnt).toBe(0);
    expect(usersCnt).toBe(1);
    expect(reviewsCnt).toBe(5);
    expect(uploadedFiles).toHaveLength(0);
  });
});
