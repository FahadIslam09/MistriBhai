import { fromNodeHeaders } from "better-auth/node";
import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import {
  bdPhoneSchema,
  digitsCodeSchema,
  emailSchema,
  passwordSchema,
  personNameSchema,
  toBanglaDigits,
} from "@mistribhai/shared";
import { apiTextBn } from "../i18n/bn.js";
import type { AppAuth } from "../lib/auth.js";
import type { EmailSender } from "../lib/email.js";
import { logger } from "../lib/logger.js";
import { issueVerificationCode, verifyVerificationCode } from "../lib/otp.js";
import { getAppSettings } from "../lib/settings.js";
import { formatZodError } from "../lib/validation-helpers.js";
import { getUserProfileById, requireAuth } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rate-limit.js";

function forwardSetCookies(headers: Headers | undefined, res: Response) {
  if (!headers) return;
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] })
    .getSetCookie;
  if (typeof getSetCookie === "function") {
    const cookies = getSetCookie.call(headers);
    for (const cookie of cookies) {
      res.append("Set-Cookie", cookie);
    }
    return;
  }
  const single = headers.get("set-cookie");
  if (single) {
    res.append("Set-Cookie", single);
  }
}

const registerBodySchema = z.object({
  name: personNameSchema,
  email: emailSchema,
  phone: bdPhoneSchema,
  password: passwordSchema,
});

const loginBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "পাসওয়ার্ড লিখুন"),
});

const verifyEmailBodySchema = z.object({
  email: emailSchema.optional(),
  code: digitsCodeSchema(6),
});

const resendEmailBodySchema = z.object({
  email: emailSchema.optional(),
});

const correctEmailBodySchema = z.object({
  email: emailSchema,
});

const forgotPasswordBodySchema = z.object({
  email: emailSchema,
});

const resetPasswordBodySchema = z.object({
  email: emailSchema,
  code: digitsCodeSchema(6),
  newPassword: passwordSchema,
});

export function createAuthRouter(deps: {
  pool: Pool;
  auth: AppAuth;
  emailSender: EmailSender;
  disableRateLimits?: boolean;
}): Router {
  const { pool, auth, emailSender, disableRateLimits } = deps;
  const router = Router();

  const authRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    disabled: disableRateLimits,
  });

  const codeRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 25,
    disabled: disableRateLimits,
  });

  // GET /api/auth/me
  router.get("/me", (req: Request, res: Response) => {
    res.json({ user: req.user ?? null });
  });

  // POST /api/auth/register — always creates a customer account
  router.post("/register", authRateLimit, async (req: Request, res: Response) => {
    const parsed = registerBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const { name, email, phone, password } = parsed.data;

    const existing = await pool.query<{ id: string }>(
      `SELECT "id" FROM "user" WHERE LOWER("email") = $1 LIMIT 1`,
      [email]
    );
    if (existing.rows[0]) {
      res.status(409).json({
        error: apiTextBn.auth.emailAlreadyUsed,
        fieldErrors: { email: apiTextBn.auth.emailAlreadyUsed },
      });
      return;
    }

    let createdUserId: string;
    try {
      const signUpRes = await auth.api.signUpEmail({
        body: {
          name,
          email,
          password,
          phone,
        },
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true,
      });

      forwardSetCookies(signUpRes.headers, res);
      createdUserId = signUpRes.response.user.id;
    } catch (err) {
      logger.warn("Registration failed via Better Auth", {
        message: err instanceof Error ? err.message : "unknown",
      });
      res.status(400).json({ error: apiTextBn.common.validationError });
      return;
    }

    // Server enforces role = 'customer', status = 'active', unverified email & phone
    await pool.query(
      `UPDATE "user"
       SET "role" = 'customer',
           "status" = 'active',
           "emailVerified" = FALSE,
           "phone" = $2,
           "phoneDemoVerified" = FALSE,
           "updatedAt" = NOW()
       WHERE "id" = $1`,
      [createdUserId, phone]
    );

    const settings = await getAppSettings(pool);
    const issued = await issueVerificationCode(pool, {
      purpose: "email_verify",
      userId: createdUserId,
      target: email,
      length: settings.emailCodeLength,
      ttlMinutes: settings.emailCodeTtlMinutes,
      maxAttempts: settings.emailCodeMaxAttempts,
    });

    if (issued.ok) {
      try {
        await emailSender.send({
          to: email,
          subject: apiTextBn.emails.verifySubject,
          text: apiTextBn.emails.verifyBody(name, issued.code),
        });
      } catch (err) {
        logger.error("Failed to send verification email", {
          message: err instanceof Error ? err.message : "unknown",
        });
      }
    }

    const profile = await getUserProfileById(pool, createdUserId);
    res.status(201).json({
      user: profile,
      requiresEmailVerification: true,
      resendCooldownSeconds: settings.emailCodeResendSeconds,
    });
  });

  // POST /api/auth/login — identical error for wrong email and wrong password
  router.post("/login", authRateLimit, async (req: Request, res: Response) => {
    const parsed = loginBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const { email, password } = parsed.data;

    try {
      const signInRes = await auth.api.signInEmail({
        body: { email, password },
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true,
      });

      const profile = await getUserProfileById(pool, signInRes.response.user.id);
      if (!profile) {
        res.status(401).json({ error: apiTextBn.auth.invalidCredentials });
        return;
      }

      if (profile.status === "suspended") {
        // Revoke created session immediately
        await pool.query(`DELETE FROM "session" WHERE "userId" = $1`, [profile.id]);
        res.status(403).json({ error: apiTextBn.common.accountSuspended });
        return;
      }

      forwardSetCookies(signInRes.headers, res);
      res.json({
        user: profile,
        requiresEmailVerification: !profile.emailVerified,
      });
    } catch {
      res.status(401).json({ error: apiTextBn.auth.invalidCredentials });
    }
  });

  // POST /api/auth/logout
  router.post("/logout", async (req: Request, res: Response) => {
    try {
      const signOutRes = await auth.api.signOut({
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true,
      });
      forwardSetCookies(signOutRes.headers, res);
    } catch {
      // Idempotent logout
    }
    res.json({ ok: true });
  });

  // POST /api/auth/verify-email
  router.post("/verify-email", codeRateLimit, async (req: Request, res: Response) => {
    const parsed = verifyEmailBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const targetEmail = parsed.data.email ?? req.user?.email?.toLowerCase();
    if (!targetEmail) {
      res.status(400).json({ error: apiTextBn.common.validationError });
      return;
    }

    const userRes = await pool.query<{ id: string; emailVerified: boolean }>(
      `SELECT "id", "emailVerified" FROM "user" WHERE LOWER("email") = $1 LIMIT 1`,
      [targetEmail]
    );
    const userRow = userRes.rows[0];
    if (!userRow) {
      res.status(400).json({ error: apiTextBn.auth.codeInvalid });
      return;
    }
    if (userRow.emailVerified) {
      const profile = await getUserProfileById(pool, userRow.id);
      res.json({ user: profile, alreadyVerified: true });
      return;
    }

    const check = await verifyVerificationCode(pool, {
      purpose: "email_verify",
      target: targetEmail,
      code: parsed.data.code,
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
      `UPDATE "user" SET "emailVerified" = TRUE, "updatedAt" = NOW() WHERE "id" = $1`,
      [userRow.id]
    );

    const profile = await getUserProfileById(pool, userRow.id);
    res.json({ user: profile });
  });

  // POST /api/auth/resend-email-code
  router.post("/resend-email-code", codeRateLimit, async (req: Request, res: Response) => {
    const parsed = resendEmailBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const targetEmail = parsed.data.email ?? req.user?.email?.toLowerCase();
    if (!targetEmail) {
      res.status(400).json({ error: apiTextBn.common.validationError });
      return;
    }

    const userRes = await pool.query<{ id: string; name: string; emailVerified: boolean }>(
      `SELECT "id", "name", "emailVerified" FROM "user" WHERE LOWER("email") = $1 LIMIT 1`,
      [targetEmail]
    );
    const userRow = userRes.rows[0];
    if (!userRow) {
      res.status(400).json({ error: apiTextBn.common.notFound });
      return;
    }
    if (userRow.emailVerified) {
      res.status(400).json({ error: apiTextBn.auth.alreadyVerified });
      return;
    }

    const settings = await getAppSettings(pool);
    const issued = await issueVerificationCode(pool, {
      purpose: "email_verify",
      userId: userRow.id,
      target: targetEmail,
      length: settings.emailCodeLength,
      ttlMinutes: settings.emailCodeTtlMinutes,
      maxAttempts: settings.emailCodeMaxAttempts,
      resendCooldownSeconds: settings.emailCodeResendSeconds,
    });

    if (!issued.ok) {
      res.status(429).json({
        error: apiTextBn.auth.codeResendWait(toBanglaDigits(issued.retryAfterSeconds)),
        retryAfterSeconds: issued.retryAfterSeconds,
      });
      return;
    }

    try {
      await emailSender.send({
        to: targetEmail,
        subject: apiTextBn.emails.verifySubject,
        text: apiTextBn.emails.verifyBody(userRow.name, issued.code),
      });
    } catch (err) {
      logger.error("Failed to resend verification email", {
        message: err instanceof Error ? err.message : "unknown",
      });
    }

    res.json({
      ok: true,
      resendCooldownSeconds: settings.emailCodeResendSeconds,
    });
  });

  // POST /api/auth/correct-email — unverified logged-in user can fix typo in email
  router.post(
    "/correct-email",
    requireAuth,
    codeRateLimit,
    async (req: Request, res: Response) => {
      const user = req.user!;
      if (user.emailVerified) {
        res.status(400).json({ error: apiTextBn.auth.alreadyVerified });
        return;
      }

      const parsed = correctEmailBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error));
        return;
      }

      const newEmail = parsed.data.email;
      const existing = await pool.query<{ id: string }>(
        `SELECT "id" FROM "user" WHERE LOWER("email") = $1 AND "id" <> $2 LIMIT 1`,
        [newEmail, user.id]
      );
      if (existing.rows[0]) {
        res.status(409).json({
          error: apiTextBn.auth.emailAlreadyUsed,
          fieldErrors: { email: apiTextBn.auth.emailAlreadyUsed },
        });
        return;
      }

      const oldEmail = user.email.toLowerCase();
      await pool.query(
        `UPDATE "user" SET "email" = $2, "updatedAt" = NOW() WHERE "id" = $1`,
        [user.id, newEmail]
      );
      await pool.query(
        `UPDATE verification_codes
         SET consumed_at = NOW()
         WHERE purpose = 'email_verify' AND target = $1 AND consumed_at IS NULL`,
        [oldEmail]
      );

      const settings = await getAppSettings(pool);
      const issued = await issueVerificationCode(pool, {
        purpose: "email_verify",
        userId: user.id,
        target: newEmail,
        length: settings.emailCodeLength,
        ttlMinutes: settings.emailCodeTtlMinutes,
        maxAttempts: settings.emailCodeMaxAttempts,
      });

      if (issued.ok) {
        try {
          await emailSender.send({
            to: newEmail,
            subject: apiTextBn.emails.verifySubject,
            text: apiTextBn.emails.verifyBody(user.name, issued.code),
          });
        } catch (err) {
          logger.error("Failed to send verification email after correction", {
            message: err instanceof Error ? err.message : "unknown",
          });
        }
      }

      const updated = await getUserProfileById(pool, user.id);
      res.json({
        user: updated,
        message: apiTextBn.auth.emailUpdatedAndSent,
        resendCooldownSeconds: settings.emailCodeResendSeconds,
      });
    }
  );

  // POST /api/auth/forgot-password — NEVER reveals whether email is registered
  router.post("/forgot-password", codeRateLimit, async (req: Request, res: Response) => {
    const parsed = forgotPasswordBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const targetEmail = parsed.data.email;
    const userRes = await pool.query<{ id: string; name: string; status: string }>(
      `SELECT "id", "name", "status" FROM "user" WHERE LOWER("email") = $1 LIMIT 1`,
      [targetEmail]
    );
    const userRow = userRes.rows[0];

    if (userRow && userRow.status === "active") {
      const settings = await getAppSettings(pool);
      const issued = await issueVerificationCode(pool, {
        purpose: "password_reset",
        userId: userRow.id,
        target: targetEmail,
        length: settings.emailCodeLength,
        ttlMinutes: settings.emailCodeTtlMinutes,
        maxAttempts: settings.emailCodeMaxAttempts,
        resendCooldownSeconds: settings.emailCodeResendSeconds,
      });

      if (issued.ok) {
        try {
          await emailSender.send({
            to: targetEmail,
            subject: apiTextBn.emails.resetSubject,
            text: apiTextBn.emails.resetBody(userRow.name, issued.code),
          });
        } catch (err) {
          logger.error("Failed to send password reset email", {
            message: err instanceof Error ? err.message : "unknown",
          });
        }
      }
    }

    // Identical response regardless of whether email exists or is in cooldown
    res.json({
      ok: true,
      message: apiTextBn.auth.forgotPasswordSent,
    });
  });

  // POST /api/auth/reset-password
  router.post("/reset-password", codeRateLimit, async (req: Request, res: Response) => {
    const parsed = resetPasswordBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const { email, code, newPassword } = parsed.data;
    const check = await verifyVerificationCode(pool, {
      purpose: "password_reset",
      target: email,
      code,
    });

    if (!check.ok || !check.userId) {
      if (!check.ok && check.reason === "expired") {
        res.status(400).json({ error: apiTextBn.auth.codeExpired, code: "CODE_EXPIRED" });
        return;
      }
      if (!check.ok && check.reason === "too_many_attempts") {
        res.status(429).json({
          error: apiTextBn.auth.codeTooManyAttempts,
          code: "CODE_TOO_MANY_ATTEMPTS",
        });
        return;
      }
      res.status(400).json({ error: apiTextBn.auth.codeInvalid, code: "CODE_INVALID" });
      return;
    }

    const authContext = await auth.$context;
    const newHash = await authContext.password.hash(newPassword);

    await pool.query(
      `UPDATE "account"
       SET "password" = $2, "updatedAt" = NOW()
       WHERE "userId" = $1 AND "providerId" = 'credential'`,
      [check.userId, newHash]
    );

    // Revoke existing sessions on password reset
    await pool.query(`DELETE FROM "session" WHERE "userId" = $1`, [check.userId]);

    res.json({
      ok: true,
      message: apiTextBn.auth.passwordResetSuccess,
    });
  });

  return router;
}
