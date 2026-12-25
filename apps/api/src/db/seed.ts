import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { DEFAULT_APP_SETTINGS, PROBLEM_TYPE_IDS } from "@mistribhai/shared";
import { env } from "../config/env.js";
import { apiTextBn } from "../i18n/bn.js";
import { createAuth } from "../lib/auth.js";
import { logger } from "../lib/logger.js";
import { runMigrations } from "./migrate.js";
import { createPool } from "./pool.js";

export const SAMPLE_ELECTRICIAN_USER_ID = "sample-electrician-rahim-uddin";

const SEED_PROBLEM_TYPES = [
  { id: "fan", nameBn: apiTextBn.problems.fan, icon: "fan", minPriceTk: 200, maxPriceTk: 600, sortOrder: 1 },
  { id: "light_switch", nameBn: apiTextBn.problems.light_switch, icon: "lightbulb", minPriceTk: 150, maxPriceTk: 500, sortOrder: 2 },
  { id: "wiring", nameBn: apiTextBn.problems.wiring, icon: "cable", minPriceTk: 500, maxPriceTk: 3000, sortOrder: 3 },
  { id: "short_circuit", nameBn: apiTextBn.problems.short_circuit, icon: "zap", minPriceTk: 300, maxPriceTk: 1500, sortOrder: 4 },
  { id: "no_power", nameBn: apiTextBn.problems.no_power, icon: "power-off", minPriceTk: 300, maxPriceTk: 1500, sortOrder: 5 },
  { id: "other", nameBn: apiTextBn.problems.other, icon: "wrench", minPriceTk: null, maxPriceTk: null, sortOrder: 6 },
] as const;

// Five sample reviews averaging 4.6 (between 4 and 5)
const SEED_SAMPLE_REVIEWS = [
  {
    sampleKey: "sample-rahim-review-1",
    reviewerName: "তানভীর আহমেদ",
    stars: 5,
    tags: ["on_time", "polite", "fair_price"],
    comment: "সময়মতো এসে সিলিং ফ্যানের ক্যাপাসিটর বদলে দিয়েছেন। কাজ খুব পরিষ্কার হয়েছে।",
    daysAgo: 28,
  },
  {
    sampleKey: "sample-rahim-review-2",
    reviewerName: "ফারহানা আক্তার",
    stars: 5,
    tags: ["polite", "fair_price"],
    comment: "কাজের আগে পরিষ্কার করে দাম বুঝিয়ে বলেছেন। ভদ্র ব্যবহার ও যত্ন নিয়ে কাজ করেছেন।",
    daysAgo: 21,
  },
  {
    sampleKey: "sample-rahim-review-3",
    reviewerName: "মাহমুদুল হাসান",
    stars: 4,
    tags: ["on_time", "fair_price"],
    comment: "সুইচবোর্ডের সমস্যা দ্রুত ঠিক করে দিয়েছেন। মোটামুটি ন্যায্য দাম নিয়েছেন।",
    daysAgo: 16,
  },
  {
    sampleKey: "sample-rahim-review-4",
    reviewerName: "নুসরাত জাহান",
    stars: 5,
    tags: ["on_time", "polite"],
    comment: "বাসায় হঠাৎ বিদ্যুৎ চলে গিয়েছিল। এসে মেইন সার্কিট ব্রেকার ঠিক করে দিয়েছেন।",
    daysAgo: 10,
  },
  {
    sampleKey: "sample-rahim-review-5",
    reviewerName: "কামরুল ইসলাম",
    stars: 4,
    tags: ["polite"],
    comment: "কাজের মান ভালো ছিল। ওয়্যারিংয়ের পুরনো তার নিরাপদভাবে ঠিক করেছেন।",
    daysAgo: 5,
  },
] as const;

export async function seedDatabase(pool: Pool): Promise<void> {
  await runMigrations(pool);

  // 1. Seed A8 configurable settings
  for (const [key, value] of Object.entries(DEFAULT_APP_SETTINGS)) {
    await pool.query(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO NOTHING`,
      [key, JSON.stringify(value)]
    );
  }

  // 2. Seed problem types
  for (const pt of SEED_PROBLEM_TYPES) {
    await pool.query(
      `INSERT INTO problem_types (id, name_bn, icon, min_price_tk, max_price_tk, sort_order, is_active, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, NOW())
       ON CONFLICT (id) DO UPDATE SET
         name_bn = EXCLUDED.name_bn,
         icon = EXCLUDED.icon,
         min_price_tk = EXCLUDED.min_price_tk,
         max_price_tk = EXCLUDED.max_price_tk,
         sort_order = EXCLUDED.sort_order,
         updated_at = NOW()`,
      [pt.id, pt.nameBn, pt.icon, pt.minPriceTk, pt.maxPriceTk, pt.sortOrder]
    );
  }

  // 3. Seed sample electrician user + Better Auth credential account
  const auth = createAuth(pool);
  const authContext = await auth.$context;
  const passwordHash = await authContext.password.hash(env.SAMPLE_ELECTRICIAN_PASSWORD);
  const sampleEmail = env.SAMPLE_ELECTRICIAN_EMAIL.toLowerCase();

  // Check if user already exists by fixed ID or sample email
  const existingUser = await pool.query<{ id: string }>(
    `SELECT "id" FROM "user" WHERE "id" = $1 OR "email" = $2 LIMIT 1`,
    [SAMPLE_ELECTRICIAN_USER_ID, sampleEmail]
  );

  const electricianUserId = existingUser.rows[0]?.id ?? SAMPLE_ELECTRICIAN_USER_ID;

  if (!existingUser.rows[0]) {
    await pool.query(
      `INSERT INTO "user" ("id", "name", "email", "emailVerified", "phone", "phoneDemoVerified", "role", "status", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, TRUE, $4, FALSE, 'electrician', 'active', NOW(), NOW())`,
      [electricianUserId, "রহিম উদ্দিন", sampleEmail, "01XXXXXXXXX"]
    );
  } else {
    await pool.query(
      `UPDATE "user"
       SET "name" = $2,
           "email" = $3,
           "emailVerified" = TRUE,
           "phone" = $4,
           "role" = 'electrician',
           "status" = 'active',
           "updatedAt" = NOW()
       WHERE "id" = $1`,
      [electricianUserId, "রহিম উদ্দিন", sampleEmail, "01XXXXXXXXX"]
    );
  }

  // Upsert Better Auth credential account so login works seamlessly
  const existingAccount = await pool.query<{ id: string }>(
    `SELECT "id" FROM "account" WHERE "userId" = $1 AND "providerId" = 'credential' LIMIT 1`,
    [electricianUserId]
  );

  if (!existingAccount.rows[0]) {
    await pool.query(
      `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
       VALUES ($1, $2, 'credential', $3, $4, NOW(), NOW())`,
      [crypto.randomUUID(), electricianUserId, electricianUserId, passwordHash]
    );
  } else {
    await pool.query(
      `UPDATE "account"
       SET "password" = $2, "updatedAt" = NOW()
       WHERE "id" = $1`,
      [existingAccount.rows[0].id, passwordHash]
    );
  }

  // 4. Upsert sample electrician profile
  await pool.query(
    `INSERT INTO electrician_profiles (
       user_id, approval_status, photo_url, skills, years_experience,
       payment_number, is_sample, is_online, updated_at
     )
     VALUES ($1, 'approved', '/images/rahim-uddin.svg', $2, 8, '01XXXXXXXXX', TRUE, TRUE, NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       approval_status = 'approved',
       photo_url = EXCLUDED.photo_url,
       skills = EXCLUDED.skills,
       years_experience = EXCLUDED.years_experience,
       payment_number = '01XXXXXXXXX',
       is_sample = TRUE,
       is_online = TRUE,
       updated_at = NOW()`,
    [electricianUserId, [...PROBLEM_TYPE_IDS]]
  );

  // 5. Upsert 5 sample reviews (idempotent via sample_key)
  for (const rev of SEED_SAMPLE_REVIEWS) {
    await pool.query(
      `INSERT INTO reviews (
         job_id, electrician_id, customer_id, reviewer_name,
         stars, tags, comment, is_sample, sample_key, created_at
       )
       VALUES (NULL, $1, NULL, $2, $3, $4, $5, TRUE, $6, NOW() - ($7::text || ' days')::interval)
       ON CONFLICT (sample_key) DO UPDATE SET
         reviewer_name = EXCLUDED.reviewer_name,
         stars = EXCLUDED.stars,
         tags = EXCLUDED.tags,
         comment = EXCLUDED.comment`,
      [
        electricianUserId,
        rev.reviewerName,
        rev.stars,
        [...rev.tags],
        rev.comment,
        rev.sampleKey,
        String(rev.daysAgo),
      ]
    );
  }

  // 6. Recompute electrician's exact rating_sum and rating_count from reviews table
  await pool.query(
    `UPDATE electrician_profiles ep
     SET rating_sum = COALESCE(r.sum_stars, 0),
         rating_count = COALESCE(r.cnt, 0),
         updated_at = NOW()
     FROM (
       SELECT electrician_id, SUM(stars)::int AS sum_stars, COUNT(*)::int AS cnt
       FROM reviews
       WHERE electrician_id = $1
       GROUP BY electrician_id
     ) r
     WHERE ep.user_id = r.electrician_id`,
    [electricianUserId]
  );

  logger.info("Sample data seeded successfully", {
    electricianUserId,
    problemTypes: SEED_PROBLEM_TYPES.length,
    sampleReviews: SEED_SAMPLE_REVIEWS.length,
  });
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const pool = createPool();
  seedDatabase(pool)
    .then(() => {
      console.log("Sample data loaded successfully.");
      return pool.end();
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      return pool.end().finally(() => process.exit(1));
    });
}
