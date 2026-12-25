import type { Pool } from "pg";
import { withTransaction } from "../db/pool.js";
import { logger } from "./logger.js";
import type { RealtimeHub } from "./realtime.js";

/**
 * Expires any `searching` jobs whose DB search_deadline_at has passed.
 * Safe across restarts and concurrent callers via FOR UPDATE SKIP LOCKED.
 */
export async function expireOverdueJobs(
  pool: Pool,
  realtime?: RealtimeHub
): Promise<string[]> {
  const affected: Array<{
    jobId: string;
    customerId: string;
    electricianIds: string[];
  }> = [];

  await withTransaction(pool, async (client) => {
    const overdueRes = await client.query<{ id: string; customer_id: string }>(
      `SELECT id, customer_id
       FROM jobs
       WHERE state = 'searching'
         AND search_deadline_at <= NOW()
       FOR UPDATE SKIP LOCKED`
    );

    for (const row of overdueRes.rows) {
      await client.query(
        `UPDATE jobs
         SET state = 'expired', expired_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [row.id]
      );

      const offersRes = await client.query<{ electrician_id: string }>(
        `UPDATE job_offers
         SET status = 'expired', responded_at = NOW()
         WHERE job_id = $1 AND status = 'pending'
         RETURNING electrician_id`,
        [row.id]
      );

      await client.query(
        `INSERT INTO job_events (job_id, actor_id, actor_role, event_type, details)
         VALUES ($1, NULL, 'system', 'job_expired', '{"reason":"deadline_passed"}'::jsonb)`,
        [row.id]
      );

      affected.push({
        jobId: row.id,
        customerId: row.customer_id,
        electricianIds: offersRes.rows.map((o) => o.electrician_id),
      });
    }
  });

  if (affected.length > 0) {
    logger.info("Expired overdue searching jobs", { count: affected.length });
    for (const item of affected) {
      realtime?.emitJobChanged(item.jobId, [
        item.customerId,
        ...item.electricianIds,
      ]);
      for (const eid of item.electricianIds) {
        realtime?.emitElectricianOffersChanged(eid);
      }
    }
  }

  return affected.map((a) => a.jobId);
}
