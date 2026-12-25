import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response } from "express";
import multer from "multer";
import type { Pool } from "pg";
import { z } from "zod";
import {
  digitsCodeSchema,
  paymentConfirmSchema,
  quoteInputSchema,
  reviewInputSchema,
  toBanglaDigits,
  type JobHistoryItemDto,
  type JobOutcome,
  type JobState,
} from "@mistribhai/shared";
import { env } from "../config/env.js";
import { withTransaction } from "../db/pool.js";
import { apiTextBn } from "../i18n/bn.js";
import { expireOverdueJobs } from "../lib/deadline-sweeper.js";
import type { EmailSender } from "../lib/email.js";
import { getJobDetailForViewer, type JobViewerRole } from "../lib/job-service.js";
import { logger } from "../lib/logger.js";
import { generateNumericCode } from "../lib/otp.js";
import type { RealtimeHub } from "../lib/realtime.js";
import { getAppSettings } from "../lib/settings.js";
import {
  DEFAULT_UPLOADS_DIR,
  InvalidImageError,
  photoUploadMiddleware,
  processAndSaveJobPhoto,
} from "../lib/upload.js";
import { formatZodError } from "../lib/validation-helpers.js";
import { requireAuth, requireRole, requireVerifiedUser } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rate-limit.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(val: unknown): val is string {
  return typeof val === "string" && UUID_REGEX.test(val);
}

function safeCodeEqual(a: string | null, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

const createJobBodySchema = z
  .object({
    problemTypeId: z.string().trim().min(1, "সমস্যার ধরন নির্বাচন করুন"),
    hasHazard: z
      .union([z.boolean(), z.string()])
      .transform((v) => v === true || v === "true" || v === "1")
      .optional()
      .default(false),
    description: z
      .string()
      .trim()
      .max(500, "বিবরণ সর্বোচ্চ ৫০০ অক্ষরের হতে পারে")
      .optional()
      .default(""),
    area: z
      .string()
      .trim()
      .min(2, "এলাকার নাম লিখুন")
      .max(120, "এলাকার নাম সর্বোচ্চ ১২০ অক্ষরের হতে পারে"),
    address: z
      .string()
      .trim()
      .min(5, "সম্পূর্ণ ঠিকানা লিখুন")
      .max(300, "ঠিকানা সর্বোচ্চ ৩০০ অক্ষরের হতে পারে"),
    landmark: z
      .string()
      .trim()
      .max(200, "পরিচিত স্থান সর্বোচ্চ ২০০ অক্ষরের হতে পারে")
      .optional()
      .default(""),
    lat: z
      .union([z.number(), z.string(), z.null(), z.undefined()])
      .transform((v) => {
        if (v === null || v === undefined || v === "") return null;
        const n = Number(v);
        return Number.isFinite(n) ? n : Number.NaN;
      })
      .refine((v) => v === null || (v >= -90 && v <= 90), "অবৈধ লোকেশন"),
    lng: z
      .union([z.number(), z.string(), z.null(), z.undefined()])
      .transform((v) => {
        if (v === null || v === undefined || v === "") return null;
        const n = Number(v);
        return Number.isFinite(n) ? n : Number.NaN;
      })
      .refine((v) => v === null || (v >= -180 && v <= 180), "অবৈধ লোকেশন"),
    electricianId: z.string().trim().min(1, "ইলেকট্রিশিয়ান নির্বাচন করুন"),
    idempotencyKey: z.string().trim().max(100).optional(),
  })
  .refine(
    (data) => data.problemTypeId !== "other" || data.description.length > 0,
    {
      message: "অন্যান্য সমস্যার ক্ষেত্রে বিবরণ লেখা বাধ্যতামূলক",
      path: ["description"],
    }
  )
  .refine((data) => (data.lat === null) === (data.lng === null), {
    message: "লোকেশন পিন সঠিক নয়",
    path: ["lat"],
  });

const cancelJobBodySchema = z.object({
  reason: z.string().trim().max(300).optional().default(""),
});

const fourDigitCodeBodySchema = z.object({
  code: digitsCodeSchema(4),
});

export function createJobsRouter(deps: {
  pool: Pool;
  realtime: RealtimeHub;
  emailSender: EmailSender;
  uploadsDir?: string;
  disableRateLimits?: boolean;
}): Router {
  const {
    pool,
    realtime,
    emailSender,
    uploadsDir = DEFAULT_UPLOADS_DIR,
    disableRateLimits,
  } = deps;
  const router = Router();

  const createJobLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    disabled: disableRateLimits,
  });

  const codeEntryLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    disabled: disableRateLimits,
  });

  // GET /api/jobs — Customer's own job history (active first, then newest to oldest)
  // Supports ?filter=all|completed|cancelled (cancelled includes expired)
  router.get(
    "/",
    requireVerifiedUser,
    requireRole("customer"),
    async (req: Request, res: Response) => {
      await expireOverdueJobs(pool, realtime);

      const customer = req.user!;
      const rawFilter =
        typeof req.query.filter === "string" ? req.query.filter.trim() : "all";
      const filter =
        rawFilter === "completed" || rawFilter === "cancelled"
          ? rawFilter
          : "all";

      const settings = await getAppSettings(pool);

      let stateCondition = "";
      if (filter === "completed") {
        stateCondition = `AND j.state = 'completed'`;
      } else if (filter === "cancelled") {
        stateCondition = `AND j.state IN ('cancelled', 'expired')`;
      }

      const rowsRes = await pool.query<{
        id: string;
        job_number: number;
        state: JobState;
        outcome: JobOutcome | null;
        is_active: boolean;
        created_at: Date;
        completed_at: Date | null;
        problem_type_id: string;
        problem_name_bn: string;
        problem_icon: string;
        has_hazard: boolean;
        description: string;
        area: string;
        address: string;
        landmark: string;
        lat: number | null;
        lng: number | null;
        electrician_id: string | null;
        electrician_name: string | null;
        final_amount_tk: number | null;
        approved_total_tk: number;
        visit_fee_tk: number;
        has_review: boolean;
        within_review_period: boolean;
      }>(
        `SELECT
           j.id,
           j.job_number,
           j.state,
           j.outcome,
           (j.state IN ('searching', 'accepted', 'arrived', 'in_progress', 'awaiting_payment')) AS is_active,
           j.created_at,
           j.completed_at,
           pt.id AS problem_type_id,
           pt.name_bn AS problem_name_bn,
           pt.icon AS problem_icon,
           j.has_hazard,
           j.description,
           j.area,
           j.address,
           j.landmark,
           j.lat,
           j.lng,
           COALESCE(j.electrician_id, first_offer.electrician_id) AS electrician_id,
           COALESCE(eu."name", offer_u."name") AS electrician_name,
           j.final_amount_tk,
           COALESCE(q.approved_total, 0)::int AS approved_total_tk,
           j.visit_fee_tk,
           (r.id IS NOT NULL) AS has_review,
           (j.completed_at IS NOT NULL AND NOW() <= j.completed_at + ($2::text || ' days')::interval) AS within_review_period
         FROM jobs j
         JOIN problem_types pt ON pt.id = j.problem_type_id
         LEFT JOIN "user" eu ON eu."id" = j.electrician_id
         LEFT JOIN LATERAL (
           SELECT jo.electrician_id
           FROM job_offers jo
           WHERE jo.job_id = j.id
           ORDER BY jo.sent_at ASC
           LIMIT 1
         ) first_offer ON TRUE
         LEFT JOIN "user" offer_u ON offer_u."id" = first_offer.electrician_id
         LEFT JOIN LATERAL (
           SELECT SUM(jq.labour_tk + jq.materials_tk) AS approved_total
           FROM job_quotes jq
           WHERE jq.job_id = j.id AND jq.status = 'approved'
         ) q ON TRUE
         LEFT JOIN reviews r ON r.job_id = j.id
         WHERE j.customer_id = $1
           ${stateCondition}
         ORDER BY
           CASE WHEN j.state IN ('searching', 'accepted', 'arrived', 'in_progress', 'awaiting_payment') THEN 0 ELSE 1 END ASC,
           j.created_at DESC`,
        [customer.id, String(settings.reviewPeriodDays)]
      );

      const jobs: JobHistoryItemDto[] = rowsRes.rows.map((row) => ({
        id: row.id,
        jobNumber: row.job_number,
        state: row.state,
        outcome: row.outcome,
        isActive: row.is_active,
        createdAt: row.created_at.toISOString(),
        completedAt: row.completed_at ? row.completed_at.toISOString() : null,
        problemTypeId: row.problem_type_id,
        problemNameBn: row.problem_name_bn,
        problemIcon: row.problem_icon,
        hasHazard: row.has_hazard,
        description: row.description,
        area: row.area,
        address: row.address,
        landmark: row.landmark,
        lat: row.lat,
        lng: row.lng,
        electricianId: row.electrician_id,
        electricianName: row.electrician_name,
        finalAmountTk: row.final_amount_tk,
        approvedTotalTk: row.approved_total_tk,
        visitFeeTk: row.visit_fee_tk,
        hasReview: row.has_review,
        canReview:
          row.state === "completed" &&
          !row.has_review &&
          row.within_review_period,
      }));

      res.json({ jobs });
    }
  );

  // POST /api/jobs — Customer submits a new service request
  router.post(
    "/",
    requireVerifiedUser,
    requireRole("customer"),
    createJobLimit,
    (req, res, next) => {
      photoUploadMiddleware.single("photo")(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          if (err.code === "LIMIT_FILE_SIZE") {
            res.status(400).json({ error: "ছবির আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারে।" });
            return;
          }
          res.status(400).json({ error: "ছবি আপলোড করা যায়নি।" });
          return;
        }
        if (err) {
          res.status(400).json({ error: "ছবি আপলোড করা যায়নি।" });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      await expireOverdueJobs(pool, realtime);

      const parsed = createJobBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error));
        return;
      }

      const customer = req.user!;
      const data = parsed.data;
      const idempotencyKey =
        data.idempotencyKey ||
        (typeof req.headers["x-idempotency-key"] === "string"
          ? req.headers["x-idempotency-key"].trim().slice(0, 100)
          : undefined);

      // Idempotency check (A4.5)
      if (idempotencyKey) {
        const existingIdem = await pool.query<{
          id: string;
          job_number: number;
          state: string;
        }>(
          `SELECT id, job_number, state
           FROM jobs
           WHERE customer_id = $1 AND idempotency_key = $2
           LIMIT 1`,
          [customer.id, idempotencyKey]
        );
        if (existingIdem.rows[0]) {
          res.status(200).json({
            id: existingIdem.rows[0].id,
            jobNumber: existingIdem.rows[0].job_number,
            state: existingIdem.rows[0].state,
          });
          return;
        }
      }

      // Check active job before processing file
      const activeRes = await pool.query<{ id: string }>(
        `SELECT id FROM jobs
         WHERE customer_id = $1
           AND state IN ('searching', 'accepted', 'arrived', 'in_progress')
         LIMIT 1`,
        [customer.id]
      );
      if (activeRes.rows[0]) {
        res.status(409).json({
          error: apiTextBn.jobs.activeJobExists,
          code: "ACTIVE_JOB_EXISTS",
          activeJobId: activeRes.rows[0].id,
        });
        return;
      }

      // Validate problem type exists and is active
      const ptRes = await pool.query<{ id: string }>(
        `SELECT id FROM problem_types WHERE id = $1 AND is_active = TRUE LIMIT 1`,
        [data.problemTypeId]
      );
      if (!ptRes.rows[0]) {
        res.status(400).json({
          error: "সঠিক সমস্যার ধরন নির্বাচন করুন।",
          fieldErrors: { problemTypeId: "সঠিক সমস্যার ধরন নির্বাচন করুন।" },
        });
        return;
      }

      // Validate chosen electrician is approved, active, and has the skill
      const elecRes = await pool.query<{ user_id: string }>(
        `SELECT ep.user_id
         FROM electrician_profiles ep
         JOIN "user" u ON u."id" = ep.user_id
         WHERE ep.user_id = $1
           AND ep.approval_status = 'approved'
           AND u."status" = 'active'
           AND u."role" = 'electrician'
           AND $2 = ANY(ep.skills)
         LIMIT 1`,
        [data.electricianId, data.problemTypeId]
      );
      if (!elecRes.rows[0]) {
        res.status(400).json({
          error: "নির্বাচিত ইলেকট্রিশিয়ান বর্তমানে উপলব্ধ নন।",
        });
        return;
      }

      // Process optional photo (validate real type, re-encode, strip EXIF/GPS)
      let photoPath: string | null = null;
      if (req.file) {
        try {
          photoPath = await processAndSaveJobPhoto(req.file.buffer, uploadsDir);
        } catch (err) {
          const message =
            err instanceof InvalidImageError
              ? err.message
              : "ছবিটি প্রক্রিয়া করা যায়নি।";
          res.status(400).json({ error: message, fieldErrors: { photo: message } });
          return;
        }
      }

      const settings = await getAppSettings(pool);

      try {
        const created = await withTransaction(pool, async (client) => {
          const jobRes = await client.query<{
            id: string;
            job_number: number;
            state: string;
          }>(
            `INSERT INTO jobs (
               customer_id, problem_type_id, has_hazard, description, photo_path,
               area, address, landmark, lat, lng, state,
               search_deadline_at, visit_fee_tk, commission_rate, idempotency_key
             )
             VALUES (
               $1, $2, $3, $4, $5,
               $6, $7, $8, $9, $10, 'searching',
               NOW() + ($11::text || ' minutes')::interval, $12, $13, $14
             )
             RETURNING id, job_number, state`,
            [
              customer.id,
              data.problemTypeId,
              data.hasHazard,
              data.description,
              photoPath,
              data.area,
              data.address,
              data.landmark,
              data.lat,
              data.lng,
              String(settings.phase1WaitMinutes),
              settings.visitFeeTk,
              settings.commissionRate,
              idempotencyKey ?? null,
            ]
          );

          const job = jobRes.rows[0]!;

          await client.query(
            `INSERT INTO job_offers (job_id, electrician_id, status)
             VALUES ($1, $2, 'pending')`,
            [job.id, data.electricianId]
          );

          await client.query(
            `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
             VALUES ($1, $2, 'customer', 'job_requested', $3::jsonb)`,
            [
              job.id,
              customer.id,
              JSON.stringify({
                problemTypeId: data.problemTypeId,
                area: data.area,
                visitFeeTk: settings.visitFeeTk,
              }),
            ]
          );

          return job;
        });

        realtime.emitJobChanged(created.id, [customer.id, data.electricianId]);
        realtime.emitElectricianOffersChanged(data.electricianId);

        res.status(201).json({
          id: created.id,
          jobNumber: created.job_number,
          state: created.state,
        });
      } catch (err: unknown) {
        const pgErr = err as { code?: string; constraint?: string };
        if (pgErr?.code === "23505") {
          if (pgErr.constraint === "uq_jobs_customer_idempotency" && idempotencyKey) {
            const existing = await pool.query<{
              id: string;
              job_number: number;
              state: string;
            }>(
              `SELECT id, job_number, state FROM jobs WHERE customer_id = $1 AND idempotency_key = $2 LIMIT 1`,
              [customer.id, idempotencyKey]
            );
            if (existing.rows[0]) {
              res.status(200).json({
                id: existing.rows[0].id,
                jobNumber: existing.rows[0].job_number,
                state: existing.rows[0].state,
              });
              return;
            }
          }
          if (pgErr.constraint === "uq_jobs_one_active_per_customer") {
            const active = await pool.query<{ id: string }>(
              `SELECT id FROM jobs WHERE customer_id = $1 AND state IN ('searching','accepted','arrived','in_progress') LIMIT 1`,
              [customer.id]
            );
            res.status(409).json({
              error: apiTextBn.jobs.activeJobExists,
              code: "ACTIVE_JOB_EXISTS",
              activeJobId: active.rows[0]?.id ?? null,
            });
            return;
          }
        }
        throw err;
      }
    }
  );

  // GET /api/jobs/:id — Role-filtered, strictly authorized job detail
  router.get("/:id", requireAuth, async (req: Request, res: Response) => {
    const jobId = req.params.id;
    if (!isUuid(jobId)) {
      res.status(404).json({ error: apiTextBn.common.notFound });
      return;
    }

    await expireOverdueJobs(pool, realtime);

    const user = req.user!;
    const accessRes = await pool.query<{
      customer_id: string;
      electrician_id: string | null;
      has_offer: boolean;
    }>(
      `SELECT j.customer_id, j.electrician_id,
              EXISTS (
                SELECT 1 FROM job_offers jo
                WHERE jo.job_id = j.id AND jo.electrician_id = $2
              ) AS has_offer
       FROM jobs j
       WHERE j.id = $1
       LIMIT 1`,
      [jobId, user.id]
    );

    const access = accessRes.rows[0];
    if (!access) {
      res.status(404).json({ error: apiTextBn.common.notFound });
      return;
    }

    let viewerRole: JobViewerRole | null = null;
    if (user.role === "admin") {
      viewerRole = "admin";
    } else if (access.customer_id === user.id) {
      viewerRole = "customer";
    } else if (access.electrician_id === user.id || access.has_offer) {
      viewerRole = "electrician";
    }

    if (!viewerRole) {
      res.status(403).json({ error: apiTextBn.common.forbidden });
      return;
    }

    const job = await getJobDetailForViewer(pool, jobId, viewerRole);
    if (!job) {
      res.status(404).json({ error: apiTextBn.common.notFound });
      return;
    }

    res.json({ job });
  });

  // GET /api/jobs/:id/photo — Strictly authorized to job participants and admin (A7)
  router.get("/:id/photo", requireAuth, async (req: Request, res: Response) => {
    const jobId = req.params.id;
    if (!isUuid(jobId)) {
      res.status(404).json({ error: apiTextBn.common.notFound });
      return;
    }
    const user = req.user!;

    const jobRes = await pool.query<{
      customer_id: string;
      electrician_id: string | null;
      photo_path: string | null;
      has_offer: boolean;
    }>(
      `SELECT j.customer_id, j.electrician_id, j.photo_path,
              EXISTS (
                SELECT 1 FROM job_offers jo
                WHERE jo.job_id = j.id AND jo.electrician_id = $2
              ) AS has_offer
       FROM jobs j
       WHERE j.id = $1
       LIMIT 1`,
      [jobId, user.id]
    );

    const job = jobRes.rows[0];
    if (!job) {
      res.status(404).json({ error: apiTextBn.common.notFound });
      return;
    }

    const allowed =
      user.role === "admin" ||
      job.customer_id === user.id ||
      job.electrician_id === user.id ||
      job.has_offer;

    if (!allowed) {
      res.status(403).json({ error: apiTextBn.common.forbidden });
      return;
    }

    if (!job.photo_path) {
      res.status(404).json({ error: apiTextBn.common.notFound });
      return;
    }

    const resolvedUploads = path.resolve(uploadsDir);
    const fullPath = path.resolve(resolvedUploads, job.photo_path);
    if (!fullPath.startsWith(resolvedUploads) || !fs.existsSync(fullPath)) {
      res.status(404).json({ error: apiTextBn.common.notFound });
      return;
    }

    res.setHeader("Cache-Control", "private, max-age=3600");
    res.type("image/webp");
    res.sendFile(fullPath);
  });

  // POST /api/jobs/:id/accept — Offered electrician accepts (searching -> accepted), atomic race-safe
  router.post(
    "/:id/accept",
    requireVerifiedUser,
    requireRole("electrician"),
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }

      const electrician = req.user!;
      const settings = await getAppSettings(pool);

      let outcome:
        | { ok: true; customerId: string; customerEmail: string; customerName: string; otherOfferedIds: string[] }
        | { ok: false; status: number; error: string };

      try {
        outcome = await withTransaction(pool, async (client) => {
          const jobRes = await client.query<{
            id: string;
            customer_id: string;
            state: JobState;
            deadline_passed: boolean;
            customer_email: string;
            customer_name: string;
          }>(
            `SELECT j.id, j.customer_id, j.state,
                    (j.search_deadline_at <= NOW()) AS deadline_passed,
                    u."email" AS customer_email, u."name" AS customer_name
             FROM jobs j
             JOIN "user" u ON u."id" = j.customer_id
             WHERE j.id = $1
             FOR UPDATE OF j`,
            [jobId]
          );

          const job = jobRes.rows[0];
          if (!job) {
            return { ok: false, status: 404, error: apiTextBn.common.notFound };
          }

          // Verify electrician has a pending offer for this job
          const offerRes = await client.query<{ id: string; status: string }>(
            `SELECT id, status FROM job_offers
             WHERE job_id = $1 AND electrician_id = $2
             FOR UPDATE`,
            [jobId, electrician.id]
          );
          const offer = offerRes.rows[0];
          if (!offer) {
            return { ok: false, status: 403, error: apiTextBn.common.forbidden };
          }

          if (job.state !== "searching" || offer.status !== "pending") {
            return { ok: false, status: 409, error: apiTextBn.jobs.offerNotAvailable };
          }

          if (job.deadline_passed) {
            await client.query(
              `UPDATE jobs SET state = 'expired', expired_at = NOW(), updated_at = NOW() WHERE id = $1`,
              [jobId]
            );
            await client.query(
              `UPDATE job_offers SET status = 'expired', responded_at = NOW() WHERE job_id = $1 AND status = 'pending'`,
              [jobId]
            );
            await client.query(
              `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
               VALUES ($1, NULL, 'system', 'job_expired', '{"reason":"deadline_passed"}'::jsonb)`,
              [jobId]
            );
            return { ok: false, status: 409, error: apiTextBn.jobs.offerNotAvailable };
          }

          // Check electrician approval & no other active job
          const elecProfile = await client.query<{ approval_status: string }>(
            `SELECT approval_status FROM electrician_profiles WHERE user_id = $1`,
            [electrician.id]
          );
          if (elecProfile.rows[0]?.approval_status !== "approved") {
            return { ok: false, status: 403, error: apiTextBn.common.forbidden };
          }

          const busyCheck = await client.query<{ id: string }>(
            `SELECT id FROM jobs
             WHERE electrician_id = $1
               AND state IN ('accepted', 'arrived', 'in_progress')
             LIMIT 1`,
            [electrician.id]
          );
          if (busyCheck.rows[0]) {
            return { ok: false, status: 409, error: apiTextBn.jobs.electricianBusy };
          }

          const startCode = generateNumericCode(settings.jobCodeLength);

          await client.query(
            `UPDATE jobs
             SET state = 'accepted',
                 electrician_id = $2,
                 start_code = $3,
                 start_code_attempts = 0,
                 accepted_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1`,
            [jobId, electrician.id, startCode]
          );

          await client.query(
            `UPDATE job_offers
             SET status = 'accepted', responded_at = NOW()
             WHERE id = $1`,
            [offer.id]
          );

          const takenRes = await client.query<{ electrician_id: string }>(
            `UPDATE job_offers
             SET status = 'taken', responded_at = NOW()
             WHERE job_id = $1 AND electrician_id <> $2 AND status = 'pending'
             RETURNING electrician_id`,
            [jobId, electrician.id]
          );

          await client.query(
            `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
             VALUES ($1, $2, 'electrician', 'job_accepted', '{}'::jsonb)`,
            [jobId, electrician.id]
          );

          return {
            ok: true,
            customerId: job.customer_id,
            customerEmail: job.customer_email,
            customerName: job.customer_name,
            otherOfferedIds: takenRes.rows.map((r) => r.electrician_id),
          };
        });
      } catch (err: unknown) {
        const pgErr = err as { code?: string; constraint?: string };
        if (
          pgErr?.code === "23505" &&
          pgErr.constraint === "uq_jobs_one_active_per_electrician"
        ) {
          res.status(409).json({ error: apiTextBn.jobs.electricianBusy });
          return;
        }
        throw err;
      }

      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      realtime.emitJobChanged(jobId, [
        outcome.customerId,
        electrician.id,
        ...outcome.otherOfferedIds,
      ]);
      realtime.emitElectricianOffersChanged(electrician.id);
      for (const otherId of outcome.otherOfferedIds) {
        realtime.emitElectricianOffersChanged(otherId);
      }

      // Step 5: Email customer a link to the job page; if email fails, job MUST stay accepted!
      const jobUrl = `${env.WEB_URL}/jobs/${jobId}`;
      try {
        await emailSender.send({
          to: outcome.customerEmail,
          subject: apiTextBn.emails.jobAcceptedSubject,
          text: apiTextBn.emails.jobAcceptedBody(
            outcome.customerName,
            electrician.name,
            jobUrl
          ),
        });
      } catch (err) {
        logger.warn("Job accepted email failed (job remains accepted)", {
          jobId,
          message: err instanceof Error ? err.message : "unknown",
        });
      }

      const job = await getJobDetailForViewer(pool, jobId, "electrician");
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/decline — Offered electrician declines (searching -> expired for single-electrician offer)
  router.post(
    "/:id/decline",
    requireVerifiedUser,
    requireRole("electrician"),
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }
      const electrician = req.user!;

      const result = await withTransaction(pool, async (client) => {
        const jobRes = await client.query<{
          id: string;
          customer_id: string;
          state: JobState;
        }>(
          `SELECT id, customer_id, state FROM jobs WHERE id = $1 FOR UPDATE`,
          [jobId]
        );
        const job = jobRes.rows[0];
        if (!job) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }

        const offerRes = await client.query<{ id: string; status: string }>(
          `SELECT id, status FROM job_offers
           WHERE job_id = $1 AND electrician_id = $2
           FOR UPDATE`,
          [jobId, electrician.id]
        );
        const offer = offerRes.rows[0];
        if (!offer) {
          return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
        }
        if (job.state !== "searching" || offer.status !== "pending") {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
        }

        await client.query(
          `UPDATE job_offers SET status = 'declined', responded_at = NOW() WHERE id = $1`,
          [offer.id]
        );

        await client.query(
          `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
           VALUES ($1, $2, 'electrician', 'offer_declined', '{}'::jsonb)`,
          [jobId, electrician.id]
        );

        const remainingPending = await client.query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM job_offers WHERE job_id = $1 AND status = 'pending'`,
          [jobId]
        );

        if ((remainingPending.rows[0]?.cnt ?? 0) === 0) {
          await client.query(
            `UPDATE jobs SET state = 'expired', expired_at = NOW(), updated_at = NOW() WHERE id = $1`,
            [jobId]
          );
          await client.query(
            `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
             VALUES ($1, NULL, 'system', 'job_expired', '{"reason":"declined"}'::jsonb)`,
            [jobId]
          );
        }

        return { ok: true as const, customerId: job.customer_id };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      realtime.emitJobChanged(jobId, [result.customerId, electrician.id]);
      realtime.emitElectricianOffersChanged(electrician.id);

      const job = await getJobDetailForViewer(pool, jobId, "electrician");
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/cancel — Customer cancels from searching or accepted
  router.post(
    "/:id/cancel",
    requireVerifiedUser,
    requireRole("customer"),
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }

      const parsed = cancelJobBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error));
        return;
      }

      const customer = req.user!;

      const result = await withTransaction(pool, async (client) => {
        const jobRes = await client.query<{
          id: string;
          customer_id: string;
          electrician_id: string | null;
          state: JobState;
        }>(
          `SELECT id, customer_id, electrician_id, state FROM jobs WHERE id = $1 FOR UPDATE`,
          [jobId]
        );
        const job = jobRes.rows[0];
        if (!job) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }
        if (job.customer_id !== customer.id) {
          return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
        }
        if (job.state !== "searching" && job.state !== "accepted") {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
        }

        await client.query(
          `UPDATE jobs
           SET state = 'cancelled',
               cancel_reason = $2,
               cancelled_at = NOW(),
               updated_at = NOW()
           WHERE id = $1`,
          [jobId, parsed.data.reason || null]
        );

        const offeredRes = await client.query<{ electrician_id: string }>(
          `UPDATE job_offers
           SET status = 'expired', responded_at = NOW()
           WHERE job_id = $1 AND status = 'pending'
           RETURNING electrician_id`,
          [jobId]
        );

        await client.query(
          `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
           VALUES ($1, $2, 'customer', 'job_cancelled', $3::jsonb)`,
          [jobId, customer.id, JSON.stringify({ reason: parsed.data.reason || "" })]
        );

        const notifyIds = new Set<string>(offeredRes.rows.map((r) => r.electrician_id));
        if (job.electrician_id) notifyIds.add(job.electrician_id);

        return { ok: true as const, electricianIds: [...notifyIds] };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      realtime.emitJobChanged(jobId, [customer.id, ...result.electricianIds]);
      for (const eid of result.electricianIds) {
        realtime.emitElectricianOffersChanged(eid);
      }

      const job = await getJobDetailForViewer(pool, jobId, "customer");
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/start-code — Job's electrician enters 4-digit start code (accepted -> arrived)
  router.post(
    "/:id/start-code",
    requireVerifiedUser,
    requireRole("electrician"),
    codeEntryLimit,
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }

      const parsed = fourDigitCodeBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error));
        return;
      }

      const electrician = req.user!;
      const settings = await getAppSettings(pool);

      const result = await withTransaction(pool, async (client) => {
        const jobRes = await client.query<{
          id: string;
          customer_id: string;
          electrician_id: string | null;
          state: JobState;
          start_code: string | null;
          start_code_attempts: number;
        }>(
          `SELECT id, customer_id, electrician_id, state, start_code, start_code_attempts
           FROM jobs WHERE id = $1 FOR UPDATE`,
          [jobId]
        );
        const job = jobRes.rows[0];
        if (!job) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }
        if (job.electrician_id !== electrician.id) {
          return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
        }
        if (job.state !== "accepted") {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
        }
        if (job.start_code_attempts >= settings.jobCodeMaxAttempts) {
          return {
            ok: false as const,
            status: 429,
            code: "CODE_LOCKED",
            error: apiTextBn.jobs.codeLocked,
            customerId: job.customer_id,
          };
        }

        if (!safeCodeEqual(job.start_code, parsed.data.code)) {
          const nextAttempts = job.start_code_attempts + 1;
          await client.query(
            `UPDATE jobs SET start_code_attempts = $2, updated_at = NOW() WHERE id = $1`,
            [jobId, nextAttempts]
          );
          if (nextAttempts >= settings.jobCodeMaxAttempts) {
            return {
              ok: false as const,
              status: 429,
              code: "CODE_LOCKED",
              error: apiTextBn.jobs.codeLocked,
              customerId: job.customer_id,
              lockedNow: true,
            };
          }
          const remaining = settings.jobCodeMaxAttempts - nextAttempts;
          return {
            ok: false as const,
            status: 400,
            code: "CODE_WRONG",
            error: apiTextBn.jobs.codeWrong(toBanglaDigits(remaining)),
          };
        }

        await client.query(
          `UPDATE jobs
           SET state = 'arrived', arrived_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [jobId]
        );

        await client.query(
          `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
           VALUES ($1, $2, 'electrician', 'job_arrived', '{}'::jsonb)`,
          [jobId, electrician.id]
        );

        return { ok: true as const, customerId: job.customer_id };
      });

      if (!result.ok) {
        if ("lockedNow" in result && result.lockedNow && result.customerId) {
          realtime.emitJobChanged(jobId, [result.customerId, electrician.id]);
        }
        res.status(result.status).json({
          error: result.error,
          ...("code" in result && result.code ? { code: result.code } : {}),
        });
        return;
      }

      realtime.emitJobChanged(jobId, [result.customerId, electrician.id]);
      const job = await getJobDetailForViewer(pool, jobId, "electrician");
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/regenerate-code — Customer generates a fresh start or finish code ("নতুন কোড")
  router.post(
    "/:id/regenerate-code",
    requireVerifiedUser,
    requireRole("customer"),
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }

      const customer = req.user!;
      const settings = await getAppSettings(pool);

      const result = await withTransaction(pool, async (client) => {
        const jobRes = await client.query<{
          id: string;
          customer_id: string;
          electrician_id: string | null;
          state: JobState;
        }>(
          `SELECT id, customer_id, electrician_id, state FROM jobs WHERE id = $1 FOR UPDATE`,
          [jobId]
        );
        const job = jobRes.rows[0];
        if (!job) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }
        if (job.customer_id !== customer.id) {
          return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
        }

        const newCode = generateNumericCode(settings.jobCodeLength);
        if (job.state === "accepted") {
          await client.query(
            `UPDATE jobs
             SET start_code = $2, start_code_attempts = 0, updated_at = NOW()
             WHERE id = $1`,
            [jobId, newCode]
          );
          await client.query(
            `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
             VALUES ($1, $2, 'customer', 'start_code_regenerated', '{}'::jsonb)`,
            [jobId, customer.id]
          );
          return { ok: true as const, electricianId: job.electrician_id };
        }

        if (job.state === "in_progress") {
          await client.query(
            `UPDATE jobs
             SET finish_code = $2, finish_code_attempts = 0, updated_at = NOW()
             WHERE id = $1`,
            [jobId, newCode]
          );
          await client.query(
            `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
             VALUES ($1, $2, 'customer', 'finish_code_regenerated', '{}'::jsonb)`,
            [jobId, customer.id]
          );
          return { ok: true as const, electricianId: job.electrician_id };
        }

        return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      realtime.emitJobChanged(
        jobId,
        result.electricianId ? [customer.id, result.electricianId] : [customer.id]
      );
      const job = await getJobDetailForViewer(pool, jobId, "customer");
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/quotes — Job's electrician sends quote (arrived or in_progress)
  router.post(
    "/:id/quotes",
    requireVerifiedUser,
    requireRole("electrician"),
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }

      const parsed = quoteInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error));
        return;
      }

      const electrician = req.user!;
      const { labourTk, materialsTk, note, idempotencyKey } = parsed.data;

      try {
        const result = await withTransaction(pool, async (client) => {
          const jobRes = await client.query<{
            id: string;
            customer_id: string;
            electrician_id: string | null;
            state: JobState;
          }>(
            `SELECT id, customer_id, electrician_id, state FROM jobs WHERE id = $1 FOR UPDATE`,
            [jobId]
          );
          const job = jobRes.rows[0];
          if (!job) {
            return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
          }
          if (job.electrician_id !== electrician.id) {
            return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
          }
          if (job.state !== "arrived" && job.state !== "in_progress") {
            return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
          }

          if (idempotencyKey) {
            const existing = await client.query<{ id: string }>(
              `SELECT id FROM job_quotes WHERE job_id = $1 AND idempotency_key = $2 LIMIT 1`,
              [jobId, idempotencyKey]
            );
            if (existing.rows[0]) {
              return { ok: true as const, customerId: job.customer_id, reused: true };
            }
          }

          const pendingCheck = await client.query<{ id: string }>(
            `SELECT id FROM job_quotes WHERE job_id = $1 AND status = 'pending' LIMIT 1`,
            [jobId]
          );
          if (pendingCheck.rows[0]) {
            return { ok: false as const, status: 409, error: apiTextBn.jobs.pendingQuoteExists };
          }

          const isExtra = job.state === "in_progress";
          await client.query(
            `INSERT INTO job_quotes (
               job_id, electrician_id, labour_tk, materials_tk, note, status, is_extra, idempotency_key
             )
             VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7)`,
            [jobId, electrician.id, labourTk, materialsTk, note, isExtra, idempotencyKey ?? null]
          );

          await client.query(
            `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
             VALUES ($1, $2, 'electrician', 'quote_sent', $3::jsonb)`,
            [
              jobId,
              electrician.id,
              JSON.stringify({
                labourTk,
                materialsTk,
                totalTk: labourTk + materialsTk,
                isExtra,
              }),
            ]
          );

          return { ok: true as const, customerId: job.customer_id, reused: false };
        });

        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }

        if (!result.reused) {
          realtime.emitJobChanged(jobId, [result.customerId, electrician.id]);
        }
        const job = await getJobDetailForViewer(pool, jobId, "electrician");
        res.status(result.reused ? 200 : 201).json({ job });
      } catch (err: unknown) {
        const pgErr = err as { code?: string; constraint?: string };
        if (pgErr?.code === "23505" && pgErr.constraint === "uq_job_quotes_one_pending_per_job") {
          res.status(409).json({ error: apiTextBn.jobs.pendingQuoteExists });
          return;
        }
        throw err;
      }
    }
  );

  // POST /api/jobs/:id/quotes/:quoteId/approve — Customer approves quote
  router.post(
    "/:id/quotes/:quoteId/approve",
    requireVerifiedUser,
    requireRole("customer"),
    async (req: Request, res: Response) => {
      const { id: jobId, quoteId } = req.params;
      if (!isUuid(jobId) || !isUuid(quoteId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }
      const customer = req.user!;
      const settings = await getAppSettings(pool);

      const result = await withTransaction(pool, async (client) => {
        const jobRes = await client.query<{
          id: string;
          customer_id: string;
          electrician_id: string | null;
          state: JobState;
        }>(
          `SELECT id, customer_id, electrician_id, state FROM jobs WHERE id = $1 FOR UPDATE`,
          [jobId]
        );
        const job = jobRes.rows[0];
        if (!job) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }
        if (job.customer_id !== customer.id) {
          return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
        }
        if (job.state !== "arrived" && job.state !== "in_progress") {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
        }

        const quoteRes = await client.query<{
          id: string;
          status: string;
          labour_tk: number;
          materials_tk: number;
          is_extra: boolean;
        }>(
          `SELECT id, status, labour_tk, materials_tk, is_extra
           FROM job_quotes WHERE id = $1 AND job_id = $2 FOR UPDATE`,
          [quoteId, jobId]
        );
        const quote = quoteRes.rows[0];
        if (!quote) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }
        if (quote.status === "approved") {
          // Idempotent repeat click
          return { ok: true as const, electricianId: job.electrician_id, changed: false };
        }
        if (quote.status !== "pending") {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.quoteNotPending };
        }

        await client.query(
          `UPDATE job_quotes SET status = 'approved', decided_at = NOW() WHERE id = $1`,
          [quoteId]
        );

        if (job.state === "arrived") {
          const finishCode = generateNumericCode(settings.jobCodeLength);
          await client.query(
            `UPDATE jobs
             SET state = 'in_progress',
                 finish_code = $2,
                 finish_code_attempts = 0,
                 started_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1`,
            [jobId, finishCode]
          );
        } else {
          await client.query(
            `UPDATE jobs SET updated_at = NOW() WHERE id = $1`,
            [jobId]
          );
        }

        await client.query(
          `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
           VALUES ($1, $2, 'customer', 'quote_approved', $3::jsonb)`,
          [
            jobId,
            customer.id,
            JSON.stringify({
              labourTk: quote.labour_tk,
              materialsTk: quote.materials_tk,
              totalTk: quote.labour_tk + quote.materials_tk,
              isExtra: quote.is_extra,
            }),
          ]
        );

        return { ok: true as const, electricianId: job.electrician_id, changed: true };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      if (result.changed && result.electricianId) {
        realtime.emitJobChanged(jobId, [customer.id, result.electricianId]);
      }

      const job = await getJobDetailForViewer(pool, jobId, "customer");
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/quotes/:quoteId/reject — Customer rejects quote
  router.post(
    "/:id/quotes/:quoteId/reject",
    requireVerifiedUser,
    requireRole("customer"),
    async (req: Request, res: Response) => {
      const { id: jobId, quoteId } = req.params;
      if (!isUuid(jobId) || !isUuid(quoteId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }
      const customer = req.user!;

      const result = await withTransaction(pool, async (client) => {
        const jobRes = await client.query<{
          id: string;
          customer_id: string;
          electrician_id: string | null;
          state: JobState;
        }>(
          `SELECT id, customer_id, electrician_id, state FROM jobs WHERE id = $1 FOR UPDATE`,
          [jobId]
        );
        const job = jobRes.rows[0];
        if (!job) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }
        if (job.customer_id !== customer.id) {
          return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
        }
        if (job.state !== "arrived" && job.state !== "in_progress") {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
        }

        const quoteRes = await client.query<{ id: string; status: string }>(
          `SELECT id, status FROM job_quotes WHERE id = $1 AND job_id = $2 FOR UPDATE`,
          [quoteId, jobId]
        );
        const quote = quoteRes.rows[0];
        if (!quote) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }
        if (quote.status === "rejected") {
          return { ok: true as const, electricianId: job.electrician_id, changed: false };
        }
        if (quote.status !== "pending") {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.quoteNotPending };
        }

        await client.query(
          `UPDATE job_quotes SET status = 'rejected', decided_at = NOW() WHERE id = $1`,
          [quoteId]
        );

        await client.query(
          `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
           VALUES ($1, $2, 'customer', 'quote_rejected', '{}'::jsonb)`,
          [jobId, customer.id]
        );

        return { ok: true as const, electricianId: job.electrician_id, changed: true };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      if (result.changed && result.electricianId) {
        realtime.emitJobChanged(jobId, [customer.id, result.electricianId]);
      }

      const job = await getJobDetailForViewer(pool, jobId, "customer");
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/end-visit — Customer OR job's electrician ends visit (arrived -> awaiting_payment, visit_only)
  router.post(
    "/:id/end-visit",
    requireVerifiedUser,
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }
      const user = req.user!;

      const result = await withTransaction(pool, async (client) => {
        const jobRes = await client.query<{
          id: string;
          customer_id: string;
          electrician_id: string | null;
          state: JobState;
          visit_fee_tk: number;
        }>(
          `SELECT id, customer_id, electrician_id, state, visit_fee_tk
           FROM jobs WHERE id = $1 FOR UPDATE`,
          [jobId]
        );
        const job = jobRes.rows[0];
        if (!job) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }

        const isCustomer = job.customer_id === user.id;
        const isElectrician = job.electrician_id === user.id;
        if (!isCustomer && !isElectrician) {
          return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
        }
        if (job.state !== "arrived") {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
        }

        // Reject any pending quote
        await client.query(
          `UPDATE job_quotes
           SET status = 'rejected', decided_at = NOW()
           WHERE job_id = $1 AND status = 'pending'`,
          [jobId]
        );

        await client.query(
          `UPDATE jobs
           SET state = 'awaiting_payment',
               outcome = 'visit_only',
               final_amount_tk = $2,
               awaiting_payment_at = NOW(),
               updated_at = NOW()
           WHERE id = $1`,
          [jobId, job.visit_fee_tk]
        );

        await client.query(
          `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
           VALUES ($1, $2, $3, 'visit_ended', $4::jsonb)`,
          [
            jobId,
            user.id,
            isCustomer ? "customer" : "electrician",
            JSON.stringify({ finalAmountTk: job.visit_fee_tk }),
          ]
        );

        return {
          ok: true as const,
          customerId: job.customer_id,
          electricianId: job.electrician_id,
          viewerRole: (isCustomer ? "customer" : "electrician") as JobViewerRole,
        };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      realtime.emitJobChanged(
        jobId,
        result.electricianId
          ? [result.customerId, result.electricianId]
          : [result.customerId]
      );
      const job = await getJobDetailForViewer(pool, jobId, result.viewerRole);
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/finish-code — Job's electrician enters 4-digit finish code (in_progress -> awaiting_payment)
  router.post(
    "/:id/finish-code",
    requireVerifiedUser,
    requireRole("electrician"),
    codeEntryLimit,
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }

      const parsed = fourDigitCodeBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error));
        return;
      }

      const electrician = req.user!;
      const settings = await getAppSettings(pool);

      const result = await withTransaction(pool, async (client) => {
        const jobRes = await client.query<{
          id: string;
          customer_id: string;
          electrician_id: string | null;
          state: JobState;
          finish_code: string | null;
          finish_code_attempts: number;
        }>(
          `SELECT id, customer_id, electrician_id, state, finish_code, finish_code_attempts
           FROM jobs WHERE id = $1 FOR UPDATE`,
          [jobId]
        );
        const job = jobRes.rows[0];
        if (!job) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }
        if (job.electrician_id !== electrician.id) {
          return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
        }
        if (job.state !== "in_progress") {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
        }

        const pendingRes = await client.query<{ id: string }>(
          `SELECT id FROM job_quotes WHERE job_id = $1 AND status = 'pending' LIMIT 1`,
          [jobId]
        );
        if (pendingRes.rows[0]) {
          return {
            ok: false as const,
            status: 409,
            error: apiTextBn.jobs.pendingQuoteBlocksFinish,
          };
        }

        if (job.finish_code_attempts >= settings.jobCodeMaxAttempts) {
          return {
            ok: false as const,
            status: 429,
            code: "CODE_LOCKED",
            error: apiTextBn.jobs.codeLocked,
            customerId: job.customer_id,
          };
        }

        if (!safeCodeEqual(job.finish_code, parsed.data.code)) {
          const nextAttempts = job.finish_code_attempts + 1;
          await client.query(
            `UPDATE jobs SET finish_code_attempts = $2, updated_at = NOW() WHERE id = $1`,
            [jobId, nextAttempts]
          );
          if (nextAttempts >= settings.jobCodeMaxAttempts) {
            return {
              ok: false as const,
              status: 429,
              code: "CODE_LOCKED",
              error: apiTextBn.jobs.codeLocked,
              customerId: job.customer_id,
              lockedNow: true,
            };
          }
          const remaining = settings.jobCodeMaxAttempts - nextAttempts;
          return {
            ok: false as const,
            status: 400,
            code: "CODE_WRONG",
            error: apiTextBn.jobs.codeWrong(toBanglaDigits(remaining)),
          };
        }

        // Compute total of approved quotes; visit fee is waived
        const totalRes = await client.query<{ total_tk: number }>(
          `SELECT COALESCE(SUM(labour_tk + materials_tk), 0)::int AS total_tk
           FROM job_quotes
           WHERE job_id = $1 AND status = 'approved'`,
          [jobId]
        );
        const finalAmountTk = totalRes.rows[0]?.total_tk ?? 0;

        await client.query(
          `UPDATE jobs
           SET state = 'awaiting_payment',
               outcome = 'work_completed',
               final_amount_tk = $2,
               awaiting_payment_at = NOW(),
               updated_at = NOW()
           WHERE id = $1`,
          [jobId, finalAmountTk]
        );

        await client.query(
          `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
           VALUES ($1, $2, 'electrician', 'job_finished', $3::jsonb)`,
          [jobId, electrician.id, JSON.stringify({ finalAmountTk })]
        );

        return { ok: true as const, customerId: job.customer_id };
      });

      if (!result.ok) {
        if ("lockedNow" in result && result.lockedNow && result.customerId) {
          realtime.emitJobChanged(jobId, [result.customerId, electrician.id]);
        }
        res.status(result.status).json({
          error: result.error,
          ...("code" in result && result.code ? { code: result.code } : {}),
        });
        return;
      }

      realtime.emitJobChanged(jobId, [result.customerId, electrician.id]);
      const job = await getJobDetailForViewer(pool, jobId, "electrician");
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/confirm-payment — Job's electrician confirms payment received (awaiting_payment -> completed)
  router.post(
    "/:id/confirm-payment",
    requireVerifiedUser,
    requireRole("electrician"),
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }

      const parsed = paymentConfirmSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error));
        return;
      }

      const electrician = req.user!;
      const { method } = parsed.data;

      const result = await withTransaction(pool, async (client) => {
        const jobRes = await client.query<{
          id: string;
          customer_id: string;
          electrician_id: string | null;
          state: JobState;
          final_amount_tk: number | null;
        }>(
          `SELECT id, customer_id, electrician_id, state, final_amount_tk
           FROM jobs WHERE id = $1 FOR UPDATE`,
          [jobId]
        );
        const job = jobRes.rows[0];
        if (!job) {
          return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
        }
        if (job.electrician_id !== electrician.id) {
          return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
        }

        // Idempotent repeat confirm: if already completed, return existing payment cleanly
        if (job.state === "completed") {
          return { ok: true as const, customerId: job.customer_id, changed: false };
        }

        if (job.state !== "awaiting_payment" || job.final_amount_tk === null) {
          return { ok: false as const, status: 409, error: apiTextBn.jobs.invalidTransition };
        }

        await client.query(
          `INSERT INTO job_payments (job_id, amount_tk, method, confirmed_by)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (job_id) DO NOTHING`,
          [jobId, job.final_amount_tk, method, electrician.id]
        );

        await client.query(
          `UPDATE jobs
           SET state = 'completed', completed_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [jobId]
        );

        await client.query(
          `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
           VALUES ($1, $2, 'electrician', 'payment_confirmed', $3::jsonb)`,
          [
            jobId,
            electrician.id,
            JSON.stringify({ amountTk: job.final_amount_tk, method }),
          ]
        );

        return { ok: true as const, customerId: job.customer_id, changed: true };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      if (result.changed) {
        realtime.emitJobChanged(jobId, [result.customerId, electrician.id]);
        realtime.emitElectricianOffersChanged(electrician.id);
      }

      const job = await getJobDetailForViewer(pool, jobId, "electrician");
      res.json({ job });
    }
  );

  // POST /api/jobs/:id/review — Customer submits 1-5 star review once within review period (14 days)
  router.post(
    "/:id/review",
    requireVerifiedUser,
    requireRole("customer"),
    async (req: Request, res: Response) => {
      const jobId = req.params.id;
      if (!isUuid(jobId)) {
        res.status(404).json({ error: apiTextBn.common.notFound });
        return;
      }

      const parsed = reviewInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error));
        return;
      }

      const customer = req.user!;
      const settings = await getAppSettings(pool);
      const { stars, tags, comment } = parsed.data;

      try {
        const result = await withTransaction(pool, async (client) => {
          const jobRes = await client.query<{
            id: string;
            customer_id: string;
            electrician_id: string | null;
            state: JobState;
            completed_at: Date | null;
            is_within_review_period: boolean;
          }>(
            `SELECT id, customer_id, electrician_id, state, completed_at,
                    (completed_at IS NOT NULL AND NOW() <= completed_at + ($2::text || ' days')::interval) AS is_within_review_period
             FROM jobs
             WHERE id = $1
             FOR UPDATE`,
            [jobId, String(settings.reviewPeriodDays)]
          );

          const job = jobRes.rows[0];
          if (!job) {
            return { ok: false as const, status: 404, error: apiTextBn.common.notFound };
          }
          if (job.customer_id !== customer.id) {
            return { ok: false as const, status: 403, error: apiTextBn.common.forbidden };
          }
          if (job.state !== "completed" || !job.electrician_id) {
            return { ok: false as const, status: 409, error: apiTextBn.jobs.reviewNotAllowed };
          }
          if (!job.is_within_review_period) {
            return { ok: false as const, status: 409, error: apiTextBn.jobs.reviewWindowExpired };
          }

          const existingReview = await client.query<{ id: string }>(
            `SELECT id FROM reviews WHERE job_id = $1 LIMIT 1`,
            [jobId]
          );
          if (existingReview.rows[0]) {
            return { ok: false as const, status: 409, error: apiTextBn.jobs.reviewAlreadyExists };
          }

          await client.query(
            `INSERT INTO reviews (
               job_id, electrician_id, customer_id, reviewer_name,
               stars, tags, comment, is_sample
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)`,
            [jobId, job.electrician_id, customer.id, customer.name, stars, tags, comment]
          );

          // Immediately recompute electrician's rating_sum and rating_count
          await client.query(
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
            [job.electrician_id]
          );

          await client.query(
            `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
             VALUES ($1, $2, 'customer', 'review_submitted', $3::jsonb)`,
            [jobId, customer.id, JSON.stringify({ stars })]
          );

          return { ok: true as const, electricianId: job.electrician_id };
        });

        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }

        realtime.emitJobChanged(jobId, [customer.id, result.electricianId]);
        const job = await getJobDetailForViewer(pool, jobId, "customer");
        res.status(201).json({ job });
      } catch (err: unknown) {
        const pgErr = err as { code?: string; constraint?: string };
        if (pgErr?.code === "23505" && pgErr.constraint === "reviews_job_id_key") {
          res.status(409).json({ error: apiTextBn.jobs.reviewAlreadyExists });
          return;
        }
        throw err;
      }
    }
  );

  return router;
}
