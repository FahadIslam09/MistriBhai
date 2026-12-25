import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import type { JobDetailDto } from "@mistribhai/shared";
import { apiTextBn } from "../i18n/bn.js";
import { expireOverdueJobs } from "../lib/deadline-sweeper.js";
import { getJobDetailForViewer } from "../lib/job-service.js";
import type { RealtimeHub } from "../lib/realtime.js";
import { requireRole, requireVerifiedUser } from "../middleware/auth.js";

export function createElectricianWorkspaceRouter(deps: {
  pool: Pool;
  realtime: RealtimeHub;
}): Router {
  const { pool, realtime } = deps;
  const router = Router();

  // GET /api/electrician/workspace — Incoming offers & current job for the authenticated electrician.
  // Phase 1 `/demo` uses this same electrician API with NO special powers and NO codes leaked!
  router.get(
    "/workspace",
    requireVerifiedUser,
    requireRole("electrician"),
    async (req: Request, res: Response) => {
      await expireOverdueJobs(pool, realtime);

      const electrician = req.user!;
      const profileRes = await pool.query<{ is_sample: boolean; approval_status: string }>(
        `SELECT is_sample, approval_status FROM electrician_profiles WHERE user_id = $1 LIMIT 1`,
        [electrician.id]
      );
      const profile = profileRes.rows[0];
      if (!profile || profile.approval_status !== "approved") {
        res.status(403).json({ error: apiTextBn.common.forbidden });
        return;
      }

      // Active job (accepted, arrived, in_progress, or awaiting_payment)
      const activeRes = await pool.query<{ id: string }>(
        `SELECT id
         FROM jobs
         WHERE electrician_id = $1
           AND state IN ('accepted', 'arrived', 'in_progress', 'awaiting_payment')
         ORDER BY created_at DESC
         LIMIT 1`,
        [electrician.id]
      );

      // Pending incoming offers (searching)
      const offersRes = await pool.query<{ job_id: string }>(
        `SELECT jo.job_id
         FROM job_offers jo
         JOIN jobs j ON j.id = jo.job_id
         WHERE jo.electrician_id = $1
           AND jo.status = 'pending'
           AND j.state = 'searching'
         ORDER BY jo.sent_at DESC`,
        [electrician.id]
      );

      const activeJob = activeRes.rows[0]
        ? await getJobDetailForViewer(pool, activeRes.rows[0].id, "electrician")
        : null;

      const incomingOffers: JobDetailDto[] = [];
      for (const row of offersRes.rows) {
        const dto = await getJobDetailForViewer(pool, row.job_id, "electrician");
        if (dto) incomingOffers.push(dto);
      }

      res.json({
        isSampleElectrician: profile.is_sample,
        activeJob,
        incomingOffers,
      });
    }
  );

  return router;
}
