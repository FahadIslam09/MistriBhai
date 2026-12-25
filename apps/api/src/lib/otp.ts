import crypto from "node:crypto";
import type { Pool } from "pg";
import { env } from "../config/env.js";

export type VerificationPurpose =
  | "email_verify"
  | "password_reset"
  | "demo_phone_verify";

export function generateNumericCode(length: number): string {
  const max = 10 ** length;
  return String(crypto.randomInt(0, max)).padStart(length, "0");
}

function hashCode(purpose: VerificationPurpose, target: string, code: string): string {
  return crypto
    .createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(`${purpose}:${target.toLowerCase()}:${code}`)
    .digest("hex");
}

function safeHashEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export type IssueCodeResult =
  | { ok: true; code: string; expiresAt: Date }
  | { ok: false; reason: "cooldown"; retryAfterSeconds: number };

export async function issueVerificationCode(
  pool: Pool,
  params: {
    purpose: VerificationPurpose;
    userId: string | null;
    target: string;
    length: number;
    ttlMinutes: number;
    maxAttempts: number;
    resendCooldownSeconds?: number;
  }
): Promise<IssueCodeResult> {
  const normalizedTarget = params.target.trim().toLowerCase();

  if (params.resendCooldownSeconds && params.resendCooldownSeconds > 0) {
    const recentRes = await pool.query<{ seconds_elapsed: number }>(
      `SELECT EXTRACT(EPOCH FROM (NOW() - created_at))::float AS seconds_elapsed
       FROM verification_codes
       WHERE purpose = $1 AND target = $2
       ORDER BY created_at DESC
       LIMIT 1`,
      [params.purpose, normalizedTarget]
    );
    const elapsed = recentRes.rows[0]?.seconds_elapsed;
    if (elapsed !== undefined && elapsed < params.resendCooldownSeconds) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(params.resendCooldownSeconds - elapsed)
      );
      return { ok: false, reason: "cooldown", retryAfterSeconds };
    }
  }

  const code = generateNumericCode(params.length);
  const codeHash = hashCode(params.purpose, normalizedTarget, code);

  // Invalidate previous active codes for this purpose + target
  await pool.query(
    `UPDATE verification_codes
     SET consumed_at = NOW()
     WHERE purpose = $1 AND target = $2 AND consumed_at IS NULL`,
    [params.purpose, normalizedTarget]
  );

  const inserted = await pool.query<{ expires_at: Date }>(
    `INSERT INTO verification_codes (
       purpose, user_id, target, code_hash, attempts, max_attempts, expires_at
     )
     VALUES ($1, $2, $3, $4, 0, $5, NOW() + ($6::text || ' minutes')::interval)
     RETURNING expires_at`,
    [
      params.purpose,
      params.userId,
      normalizedTarget,
      codeHash,
      params.maxAttempts,
      String(params.ttlMinutes),
    ]
  );

  return {
    ok: true,
    code,
    expiresAt: inserted.rows[0]!.expires_at,
  };
}

export type VerifyCodeResult =
  | { ok: true; userId: string | null }
  | { ok: false; reason: "not_found" | "expired" | "too_many_attempts" | "wrong"; attemptsRemaining?: number };

export async function verifyVerificationCode(
  pool: Pool,
  params: {
    purpose: VerificationPurpose;
    target: string;
    code: string;
    userId?: string;
  }
): Promise<VerifyCodeResult> {
  const normalizedTarget = params.target.trim().toLowerCase();

  const rowRes = await pool.query<{
    id: string;
    user_id: string | null;
    code_hash: string;
    attempts: number;
    max_attempts: number;
    is_expired: boolean;
  }>(
    `SELECT id, user_id, code_hash, attempts, max_attempts, (expires_at < NOW()) AS is_expired
     FROM verification_codes
     WHERE purpose = $1
       AND target = $2
       AND consumed_at IS NULL
       AND ($3::text IS NULL OR user_id = $3)
     ORDER BY created_at DESC
     LIMIT 1`,
    [params.purpose, normalizedTarget, params.userId ?? null]
  );

  const record = rowRes.rows[0];
  if (!record) {
    return { ok: false, reason: "not_found" };
  }

  if (record.is_expired) {
    return { ok: false, reason: "expired" };
  }

  if (record.attempts >= record.max_attempts) {
    return { ok: false, reason: "too_many_attempts", attemptsRemaining: 0 };
  }

  const expectedHash = hashCode(params.purpose, normalizedTarget, params.code);
  if (!safeHashEqual(record.code_hash, expectedHash)) {
    const nextAttempts = record.attempts + 1;
    await pool.query(
      `UPDATE verification_codes SET attempts = $2 WHERE id = $1`,
      [record.id, nextAttempts]
    );
    if (nextAttempts >= record.max_attempts) {
      return { ok: false, reason: "too_many_attempts", attemptsRemaining: 0 };
    }
    return {
      ok: false,
      reason: "wrong",
      attemptsRemaining: record.max_attempts - nextAttempts,
    };
  }

  await pool.query(
    `UPDATE verification_codes SET consumed_at = NOW() WHERE id = $1`,
    [record.id]
  );

  return { ok: true, userId: record.user_id };
}
