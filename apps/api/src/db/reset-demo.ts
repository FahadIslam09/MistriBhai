import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { DEFAULT_UPLOADS_DIR } from "../lib/upload.js";
import { createPool } from "./pool.js";
import { SAMPLE_ELECTRICIAN_USER_ID, seedDatabase } from "./seed.js";

export class ProductionResetRefusedError extends Error {
  constructor() {
    super("Refusing to reset demo data when NODE_ENV is 'production'.");
    this.name = "ProductionResetRefusedError";
  }
}

export async function resetDemoDatabase(
  pool: Pool,
  options?: { nodeEnv?: string; uploadsDir?: string }
): Promise<void> {
  const effectiveEnv = options?.nodeEnv ?? env.NODE_ENV;
  if (effectiveEnv === "production") {
    throw new ProductionResetRefusedError();
  }

  // Clear operational data while leaving schema intact
  await pool.query("DELETE FROM jobs");
  await pool.query("DELETE FROM reviews WHERE is_sample = FALSE");
  await pool.query("DELETE FROM verification_codes");
  await pool.query(`DELETE FROM "session"`);
  await pool.query(`DELETE FROM "user" WHERE "id" <> $1`, [
    SAMPLE_ELECTRICIAN_USER_ID,
  ]);
  await pool.query("ALTER SEQUENCE jobs_number_seq RESTART WITH 1001");

  // Clean uploaded demo job photos
  const uploadsRoot = options?.uploadsDir ?? DEFAULT_UPLOADS_DIR;
  const jobsUploadsDir = path.join(uploadsRoot, "jobs");
  try {
    const entries = await fs.readdir(jobsUploadsDir);
    await Promise.all(
      entries.map((entry) =>
        fs.rm(path.join(jobsUploadsDir, entry), { force: true })
      )
    );
  } catch {
    // Directory may not exist yet — safe to ignore
  }

  // Re-seed settings, problem types, Rahim Uddin, and 5 sample reviews
  await seedDatabase(pool);
  logger.info("Demo state reset cleanly");
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  if (process.env.NODE_ENV === "production") {
    console.error("ERROR: demo:reset cannot be run in production.");
    process.exit(1);
  }
  const pool = createPool();
  resetDemoDatabase(pool, { nodeEnv: process.env.NODE_ENV || env.NODE_ENV })
    .then(() => {
      console.log("Demo database reset to a clean state.");
      return pool.end();
    })
    .catch((err) => {
      console.error("Demo reset failed:", err instanceof Error ? err.message : err);
      return pool.end().finally(() => process.exit(1));
    });
}
