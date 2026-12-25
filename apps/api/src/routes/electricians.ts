import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import type {
  ElectricianProfileDto,
  ElectricianSummaryDto,
  ReviewDto,
  ReviewTagKey,
} from "@mistribhai/shared";
import { apiTextBn } from "../i18n/bn.js";
import { getAppSettings } from "../lib/settings.js";
import { createRateLimiter } from "../middleware/rate-limit.js";

export function createElectriciansRouter(deps: {
  pool: Pool;
  disableRateLimits?: boolean;
}): Router {
  const { pool, disableRateLimits } = deps;
  const router = Router();

  const publicLimit = createRateLimiter({
    windowMs: 60 * 1000,
    limit: 120,
    disabled: disableRateLimits,
  });

  // GET /api/electricians?problemTypeId=...
  router.get("/", publicLimit, async (req: Request, res: Response) => {
    const problemTypeId =
      typeof req.query.problemTypeId === "string" && req.query.problemTypeId.trim()
        ? req.query.problemTypeId.trim()
        : null;

    const settings = await getAppSettings(pool);

    const rows = await pool.query<{
      id: string;
      name: string;
      photo_url: string;
      skills: string[];
      years_experience: number;
      rating_sum: number;
      rating_count: number;
      is_sample: boolean;
    }>(
      `SELECT u."id", u."name", ep.photo_url, ep.skills, ep.years_experience,
              ep.rating_sum, ep.rating_count, ep.is_sample
       FROM electrician_profiles ep
       JOIN "user" u ON u."id" = ep.user_id
       WHERE ep.approval_status = 'approved'
         AND u."status" = 'active'
         AND u."role" = 'electrician'
         AND ($1::text IS NULL OR $1 = ANY(ep.skills))
       ORDER BY ep.is_sample DESC, ep.years_experience DESC, u."name" ASC`,
      [problemTypeId]
    );

    const electricians: ElectricianSummaryDto[] = rows.rows.map((r) => ({
      id: r.id,
      name: r.name,
      photoUrl: r.photo_url,
      skills: r.skills,
      yearsExperience: r.years_experience,
      ratingAverage:
        r.rating_count > 0 ? Number((r.rating_sum / r.rating_count).toFixed(2)) : null,
      ratingCount: r.rating_count,
      isVerified: true,
      isSample: r.is_sample,
      visitFeeTk: settings.visitFeeTk,
    }));

    res.json({ electricians });
  });

  // GET /api/electricians/:id — public electrician profile (never leaks phone, email, or payment number)
  router.get("/:id", publicLimit, async (req: Request, res: Response) => {
    const electricianId = req.params.id;
    const settings = await getAppSettings(pool);

    const rowRes = await pool.query<{
      id: string;
      name: string;
      photo_url: string;
      skills: string[];
      years_experience: number;
      rating_sum: number;
      rating_count: number;
      is_sample: boolean;
    }>(
      `SELECT u."id", u."name", ep.photo_url, ep.skills, ep.years_experience,
              ep.rating_sum, ep.rating_count, ep.is_sample
       FROM electrician_profiles ep
       JOIN "user" u ON u."id" = ep.user_id
       WHERE u."id" = $1
         AND ep.approval_status = 'approved'
         AND u."status" = 'active'
         AND u."role" = 'electrician'
       LIMIT 1`,
      [electricianId]
    );

    const r = rowRes.rows[0];
    if (!r) {
      res.status(404).json({ error: apiTextBn.common.notFound });
      return;
    }

    const revRes = await pool.query<{
      id: string;
      stars: number;
      tags: ReviewTagKey[];
      comment: string;
      reviewer_name: string;
      is_sample: boolean;
      is_comment_hidden: boolean;
      created_at: Date;
    }>(
      `SELECT id, stars, tags, comment, reviewer_name, is_sample, is_comment_hidden, created_at
       FROM reviews
       WHERE electrician_id = $1
       ORDER BY created_at DESC`,
      [electricianId]
    );

    const reviews: ReviewDto[] = revRes.rows.map((rev) => ({
      id: rev.id,
      stars: rev.stars,
      tags: rev.tags,
      comment: rev.is_comment_hidden ? "" : rev.comment,
      reviewerName: rev.reviewer_name,
      isSample: rev.is_sample,
      createdAt: rev.created_at.toISOString(),
    }));

    const electrician: ElectricianProfileDto = {
      id: r.id,
      name: r.name,
      photoUrl: r.photo_url,
      skills: r.skills,
      yearsExperience: r.years_experience,
      ratingAverage:
        r.rating_count > 0 ? Number((r.rating_sum / r.rating_count).toFixed(2)) : null,
      ratingCount: r.rating_count,
      isVerified: true,
      isSample: r.is_sample,
      visitFeeTk: settings.visitFeeTk,
      reviews,
    };

    res.json({ electrician });
  });

  return router;
}
