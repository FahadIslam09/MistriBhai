import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import {
  BD_PHONE_REGEX,
  bdPhoneSchema,
  digitsCodeSchema,
  passwordSchema,
  personNameSchema,
} from "@mistribhai/shared";
import { apiTextBn } from "../i18n/bn.js";
import type { AppAuth } from "../lib/auth.js";
import { issueVerificationCode, verifyVerificationCode } from "../lib/otp.js";
import { deliverPhoneVerificationCode } from "../lib/phone-delivery.js";
import { getAppSettings } from "../lib/settings.js";
import { formatZodError } from "../lib/validation-helpers.js";
import { getUserProfileById, requireVerifiedUser } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rate-limit.js";

const updateProfileSchema = z.object({
  name: personNameSchema,
  phone: bdPhoneSchema,
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "বর্তমান পাসওয়ার্ড লিখুন"),
  newPassword: passwordSchema,
});

const verifyDemoPhoneSchema = z.object({
  code: digitsCodeSchema(6),
});

export function createProfileRouter(deps: {
  pool: Pool;
  auth: AppAuth;
  disableRateLimits?: boolean;
}): Router {
  const { pool, auth, disableRateLimits } = deps;
  const router = Router();

  const sensitiveLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    disabled: disableRateLimits,
  });

  router.use(requireVerifiedUser);

  // PATCH /api/profile — update name & phone (changing phone clears phoneDemoVerified)
  router.patch("/", async (req: Request, res: Response) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const user = req.user!;
    const { name, phone } = parsed.data;
    const phoneChanged = phone !== user.phone;

    await pool.query(
      `UPDATE "user"
       SET "name" = $2,
           "phone" = $3,
           "phoneDemoVerified" = CASE WHEN $4 THEN FALSE ELSE "phoneDemoVerified" END,
           "updatedAt" = NOW()
       WHERE "id" = $1`,
      [user.id, name, phone, phoneChanged]
    );

    if (phoneChanged) {
      await pool.query(
        `UPDATE verification_codes
         SET consumed_at = NOW()
         WHERE purpose = 'demo_phone_verify' AND user_id = $1 AND consumed_at IS NULL`,
        [user.id]
      );
    }

    const updated = await getUserProfileById(pool, user.id);
    res.json({
      user: updated,
      message: apiTextBn.auth.profileUpdated,
    });
  });

  // POST /api/profile/change-password
  router.post("/change-password", sensitiveLimit, async (req: Request, res: Response) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const user = req.user!;
    const accountRes = await pool.query<{ id: string; password: string | null }>(
      `SELECT "id", "password" FROM "account" WHERE "userId" = $1 AND "providerId" = 'credential' LIMIT 1`,
      [user.id]
    );
    const account = accountRes.rows[0];
    if (!account?.password) {
      res.status(400).json({ error: apiTextBn.auth.wrongCurrentPassword });
      return;
    }

    const authContext = await auth.$context;
    const valid = await authContext.password.verify({
      hash: account.password,
      password: parsed.data.currentPassword,
    });

    if (!valid) {
      res.status(400).json({
        error: apiTextBn.auth.wrongCurrentPassword,
        fieldErrors: { currentPassword: apiTextBn.auth.wrongCurrentPassword },
      });
      return;
    }

    const nextHash = await authContext.password.hash(parsed.data.newPassword);
    await pool.query(
      `UPDATE "account" SET "password" = $2, "updatedAt" = NOW() WHERE "id" = $1`,
      [account.id, nextHash]
    );

    res.json({ ok: true, message: apiTextBn.auth.passwordChanged });
  });

  // POST /api/profile/demo-phone/request
  // Creates a real 6-digit code on server (5 min TTL, 5 attempts). Never logs in or resets password.
  router.post("/demo-phone/request", sensitiveLimit, async (req: Request, res: Response) => {
    const user = req.user!;
    if (!BD_PHONE_REGEX.test(user.phone)) {
      res.status(400).json({ error: apiTextBn.auth.demoPhoneInvalidPhone });
      return;
    }

    const settings = await getAppSettings(pool);
    const issued = await issueVerificationCode(pool, {
      purpose: "demo_phone_verify",
      userId: user.id,
      target: user.phone,
      length: settings.demoPhoneCodeLength,
      ttlMinutes: settings.demoPhoneCodeTtlMinutes,
      maxAttempts: settings.demoPhoneCodeMaxAttempts,
    });

    if (!issued.ok) {
      res.status(429).json({ error: apiTextBn.common.rateLimited });
      return;
    }

    const delivery = await deliverPhoneVerificationCode({
      phone: user.phone,
      code: issued.code,
    });

    res.json({
      mode: delivery.mode,
      displayCode: delivery.displayCode,
      expiresAt: issued.expiresAt.toISOString(),
      message: `${apiTextBn.auth.demoPhoneCodePrefix} ${delivery.displayCode}`,
    });
  });

  // POST /api/profile/demo-phone/verify
  router.post("/demo-phone/verify", sensitiveLimit, async (req: Request, res: Response) => {
    const parsed = verifyDemoPhoneSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const user = req.user!;
    const check = await verifyVerificationCode(pool, {
      purpose: "demo_phone_verify",
      target: user.phone,
      code: parsed.data.code,
      userId: user.id,
    });

    if (!check.ok) {
      if (check.reason === "expired") {
        res.status(400).json({ error: apiTextBn.auth.codeExpired, code: "CODE_EXPIRED" });
        return;
      }
      if (check.reason === "too_many_attempts") {
        res.status(429).json({
          error: apiTextBn.auth.codeTooManyAttempts,
          code: "CODE_TOO_MANY_ATTEMPTS",
        });
        return;
      }
      res.status(400).json({ error: apiTextBn.auth.codeInvalid, code: "CODE_INVALID" });
      return;
    }

    await pool.query(
      `UPDATE "user" SET "phoneDemoVerified" = TRUE, "updatedAt" = NOW() WHERE "id" = $1`,
      [user.id]
    );

    const updated = await getUserProfileById(pool, user.id);
    res.json({
      user: updated,
      message: apiTextBn.auth.demoPhoneVerified,
    });
  });

  return router;
}
