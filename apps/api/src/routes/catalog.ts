import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import type { JobState, ProblemTypeDto } from "@mistribhai/shared";
import { getAppSettings } from "../lib/settings.js";
import { createRateLimiter } from "../middleware/rate-limit.js";

export function createCatalogRouter(deps: {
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

  // GET /api/catalog — public active problem types & display settings
  router.get("/catalog", publicLimit, async (_req: Request, res: Response) => {
    const [ptRes, settings] = await Promise.all([
      pool.query<{
        id: string;
        name_bn: string;
        icon: string;
        min_price_tk: number | null;
        max_price_tk: number | null;
        sort_order: number;
        is_active: boolean;
      }>(
        `SELECT id, name_bn, icon, min_price_tk, max_price_tk, sort_order, is_active
         FROM problem_types
         WHERE is_active = TRUE
         ORDER BY sort_order ASC`
      ),
      getAppSettings(pool),
    ]);

    const problemTypes: ProblemTypeDto[] = ptRes.rows.map((row) => ({
      id: row.id,
      nameBn: row.name_bn,
      icon: row.icon,
      minPriceTk: row.min_price_tk,
      maxPriceTk: row.max_price_tk,
      sortOrder: row.sort_order,
      isActive: row.is_active,
    }));

    res.json({
      problemTypes,
      settings: {
        visitFeeTk: settings.visitFeeTk,
        phase1WaitMinutes: settings.phase1WaitMinutes,
        reviewPeriodDays: settings.reviewPeriodDays,
      },
    });
  });

  // GET /api/jobs/active — returns active job summary for the current logged-in customer (or null)
  router.get("/jobs/active", async (req: Request, res: Response) => {
    if (!req.user) {
      res.json({ activeJob: null });
      return;
    }

    const activeRes = await pool.query<{
      id: string;
      job_number: number;
      state: JobState;
      problem_name_bn: string;
    }>(
      `SELECT j.id, j.job_number, j.state, pt.name_bn AS problem_name_bn
       FROM jobs j
       JOIN problem_types pt ON pt.id = j.problem_type_id
       WHERE j.customer_id = $1
         AND j.state IN ('searching', 'accepted', 'arrived', 'in_progress', 'awaiting_payment')
       ORDER BY j.created_at DESC
       LIMIT 1`,
      [req.user.id]
    );

    const row = activeRes.rows[0];
    res.json({
      activeJob: row
        ? {
            id: row.id,
            jobNumber: row.job_number,
            state: row.state,
            problemNameBn: row.problem_name_bn,
          }
        : null,
    });
  });

  return router;
}
