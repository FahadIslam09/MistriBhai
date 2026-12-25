import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response } from "express";
import multer from "multer";
import type { Pool } from "pg";
import { z } from "zod";
import { apiTextBn } from "../i18n/bn.js";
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
import { withTransaction } from "../db/pool.js";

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

export function createJobsRouter(deps: {
  pool: Pool;
  realtime: RealtimeHub;
  uploadsDir?: string;
  disableRateLimits?: boolean;
}): Router {
  const {
    pool,
    realtime,
    uploadsDir = DEFAULT_UPLOADS_DIR,
    disableRateLimits,
  } = deps;
  const router = Router();

  const createJobLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    disabled: disableRateLimits,
  });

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
          error: "আপনার ইতিমধ্যেই একটি চলমান কাজ রয়েছে। সেটি শেষ বা বাতিল না হওয়া পর্যন্ত নতুন অনুরোধ পাঠানো যাবে না।",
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
              error:
                "আপনার ইতিমধ্যেই একটি চলমান কাজ রয়েছে। সেটি শেষ বা বাতিল না হওয়া পর্যন্ত নতুন অনুরোধ পাঠানো যাবে না।",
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

  // GET /api/jobs/:id/photo — Strictly authorized to job participants and admin (A7)
  router.get("/:id/photo", requireAuth, async (req: Request, res: Response) => {
    const jobId = req.params.id;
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

  return router;
}
