import type { Pool, PoolClient } from "pg";
import {
  CONTACT_VISIBLE_JOB_STATES,
  type JobDetailDto,
  type JobEventDto,
  type JobOutcome,
  type JobPaymentDto,
  type JobQuoteDto,
  type JobState,
  type PaymentMethod,
  type QuoteStatus,
  type ReviewDto,
  type ReviewTagKey,
} from "@mistribhai/shared";
import { getAppSettings } from "./settings.js";

export type JobViewerRole = "customer" | "electrician" | "admin";

export async function getJobDetailForViewer(
  db: Pool,
  jobId: string,
  viewerRole: JobViewerRole
): Promise<JobDetailDto | null> {
  const jobRes = await db.query<{
    id: string;
    job_number: number;
    customer_id: string;
    customer_name: string;
    customer_phone: string;
    electrician_id: string | null;
    electrician_name: string | null;
    electrician_phone: string | null;
    electrician_photo: string | null;
    electrician_years: number | null;
    electrician_rating_sum: number | null;
    electrician_rating_count: number | null;
    electrician_is_sample: boolean | null;
    electrician_payment_number: string | null;
    problem_type_id: string;
    problem_name_bn: string;
    problem_icon: string;
    problem_min_price: number | null;
    problem_max_price: number | null;
    problem_sort_order: number;
    problem_is_active: boolean;
    has_hazard: boolean;
    description: string;
    photo_path: string | null;
    area: string;
    address: string;
    landmark: string;
    lat: number | null;
    lng: number | null;
    state: JobState;
    outcome: JobOutcome | null;
    search_deadline_at: Date;
    start_code: string | null;
    start_code_attempts: number;
    finish_code: string | null;
    finish_code_attempts: number;
    visit_fee_tk: number;
    final_amount_tk: number | null;
    cancel_reason: string | null;
    accepted_at: Date | null;
    arrived_at: Date | null;
    started_at: Date | null;
    awaiting_payment_at: Date | null;
    completed_at: Date | null;
    cancelled_at: Date | null;
    expired_at: Date | null;
    created_at: Date;
  }>(
    `SELECT j.id, j.job_number,
            j.customer_id, cu."name" AS customer_name, cu."phone" AS customer_phone,
            j.electrician_id,
            eu."name" AS electrician_name, eu."phone" AS electrician_phone,
            ep.photo_url AS electrician_photo, ep.years_experience AS electrician_years,
            ep.rating_sum AS electrician_rating_sum, ep.rating_count AS electrician_rating_count,
            ep.is_sample AS electrician_is_sample, ep.payment_number AS electrician_payment_number,
            pt.id AS problem_type_id, pt.name_bn AS problem_name_bn, pt.icon AS problem_icon,
            pt.min_price_tk AS problem_min_price, pt.max_price_tk AS problem_max_price,
            pt.sort_order AS problem_sort_order, pt.is_active AS problem_is_active,
            j.has_hazard, j.description, j.photo_path,
            j.area, j.address, j.landmark, j.lat, j.lng,
            j.state, j.outcome, j.search_deadline_at,
            j.start_code, j.start_code_attempts,
            j.finish_code, j.finish_code_attempts,
            j.visit_fee_tk, j.final_amount_tk, j.cancel_reason,
            j.accepted_at, j.arrived_at, j.started_at, j.awaiting_payment_at,
            j.completed_at, j.cancelled_at, j.expired_at, j.created_at
     FROM jobs j
     JOIN "user" cu ON cu."id" = j.customer_id
     JOIN problem_types pt ON pt.id = j.problem_type_id
     LEFT JOIN "user" eu ON eu."id" = j.electrician_id
     LEFT JOIN electrician_profiles ep ON ep.user_id = j.electrician_id
     WHERE j.id = $1
     LIMIT 1`,
    [jobId]
  );

  const row = jobRes.rows[0];
  if (!row) return null;

  // If unassigned (searching / expired / cancelled), look up the offered electrician for customer display & re-booking
  let offeredElectrician: {
    id: string;
    name: string;
    photoUrl: string;
    yearsExperience: number;
    ratingAverage: number | null;
    ratingCount: number;
    isVerified: boolean;
    isSample: boolean;
  } | null = null;

  if (!row.electrician_id && (viewerRole === "customer" || viewerRole === "admin")) {
    const offRes = await db.query<{
      id: string;
      name: string;
      photo_url: string;
      years_experience: number;
      rating_sum: number;
      rating_count: number;
      is_sample: boolean;
    }>(
      `SELECT u."id", u."name", ep.photo_url, ep.years_experience,
              ep.rating_sum, ep.rating_count, ep.is_sample
       FROM job_offers jo
       JOIN "user" u ON u."id" = jo.electrician_id
       JOIN electrician_profiles ep ON ep.user_id = jo.electrician_id
       WHERE jo.job_id = $1
       ORDER BY jo.sent_at ASC
       LIMIT 1`,
      [jobId]
    );
    const o = offRes.rows[0];
    if (o) {
      offeredElectrician = {
        id: o.id,
        name: o.name,
        photoUrl: o.photo_url,
        yearsExperience: o.years_experience,
        ratingAverage:
          o.rating_count > 0
            ? Number((o.rating_sum / o.rating_count).toFixed(2))
            : null,
        ratingCount: o.rating_count,
        isVerified: true,
        isSample: o.is_sample,
      };
    }
  }

  const [quotesRes, paymentRes, reviewRes, eventsRes, settings] =
    await Promise.all([
      db.query<{
        id: string;
        labour_tk: number;
        materials_tk: number;
        note: string;
        status: QuoteStatus;
        is_extra: boolean;
        created_at: Date;
        decided_at: Date | null;
      }>(
        `SELECT id, labour_tk, materials_tk, note, status, is_extra, created_at, decided_at
         FROM job_quotes
         WHERE job_id = $1
         ORDER BY created_at ASC`,
        [jobId]
      ),
      db.query<{
        id: string;
        amount_tk: number;
        method: PaymentMethod;
        confirmed_at: Date;
      }>(
        `SELECT id, amount_tk, method, confirmed_at
         FROM job_payments
         WHERE job_id = $1
         LIMIT 1`,
        [jobId]
      ),
      db.query<{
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
         WHERE job_id = $1
         LIMIT 1`,
        [jobId]
      ),
      db.query<{
        id: number;
        actor_role: string;
        event_type: string;
        details: Record<string, unknown>;
        created_at: Date;
      }>(
        `SELECT id, actor_role, event_type, details, created_at
         FROM job_events
         WHERE job_id = $1
         ORDER BY created_at ASC, id ASC`,
        [jobId]
      ),
      getAppSettings(db),
    ]);

  const quotes: JobQuoteDto[] = quotesRes.rows.map((q) => ({
    id: q.id,
    labourTk: q.labour_tk,
    materialsTk: q.materials_tk,
    totalTk: q.labour_tk + q.materials_tk,
    note: q.note,
    status: q.status,
    isExtra: q.is_extra,
    createdAt: q.created_at.toISOString(),
    decidedAt: q.decided_at ? q.decided_at.toISOString() : null,
  }));

  const pendingQuote = quotes.find((q) => q.status === "pending") ?? null;
  let approvedLabourTk = 0;
  let approvedMaterialsTk = 0;
  for (const q of quotes) {
    if (q.status === "approved") {
      approvedLabourTk += q.labourTk;
      approvedMaterialsTk += q.materialsTk;
    }
  }
  const approvedTotalTk = approvedLabourTk + approvedMaterialsTk;

  const paymentRow = paymentRes.rows[0];
  const payment: JobPaymentDto | null = paymentRow
    ? {
        id: paymentRow.id,
        amountTk: paymentRow.amount_tk,
        method: paymentRow.method,
        confirmedAt: paymentRow.confirmed_at.toISOString(),
      }
    : null;

  const revRow = reviewRes.rows[0];
  const review: ReviewDto | null = revRow
    ? {
        id: revRow.id,
        stars: revRow.stars,
        tags: revRow.tags,
        comment: revRow.is_comment_hidden ? "" : revRow.comment,
        reviewerName: revRow.reviewer_name,
        isSample: revRow.is_sample,
        createdAt: revRow.created_at.toISOString(),
      }
    : null;

  const events: JobEventDto[] = eventsRes.rows.map((ev) => ({
    id: Number(ev.id),
    actorRole: ev.actor_role,
    eventType: ev.event_type,
    details: ev.details ?? {},
    createdAt: ev.created_at.toISOString(),
  }));

  // A7 Privacy rules:
  // Share phone numbers and exact address ONLY while state is accepted, arrived, in_progress, or awaiting_payment.
  // Before acceptance, electrician sees ONLY problem, description/note, photo, and area.
  const contactWindowActive = CONTACT_VISIBLE_JOB_STATES.includes(row.state);
  const showExactAddressToViewer =
    viewerRole === "customer" ||
    viewerRole === "admin" ||
    contactWindowActive;
  const showCustomerPhoneToViewer =
    viewerRole === "customer" ||
    viewerRole === "admin" ||
    contactWindowActive;
  const showElectricianContactToViewer =
    viewerRole === "electrician" ||
    viewerRole === "admin" ||
    contactWindowActive;

  const reviewDeadlineMs =
    row.completed_at !== null
      ? row.completed_at.getTime() + settings.reviewPeriodDays * 24 * 60 * 60 * 1000
      : 0;
  const canReview =
    viewerRole === "customer" &&
    row.state === "completed" &&
    review === null &&
    row.completed_at !== null &&
    Date.now() <= reviewDeadlineMs;

  const baseDto: JobDetailDto = {
    id: row.id,
    jobNumber: row.job_number,
    state: row.state,
    outcome: row.outcome,
    problemType: {
      id: row.problem_type_id,
      nameBn: row.problem_name_bn,
      icon: row.problem_icon,
      minPriceTk: row.problem_min_price,
      maxPriceTk: row.problem_max_price,
      sortOrder: row.problem_sort_order,
      isActive: row.problem_is_active,
    },
    hasHazard: row.has_hazard,
    description: row.description,
    hasPhoto: Boolean(row.photo_path),
    photoUrl: row.photo_path ? `/api/jobs/${row.id}/photo` : null,
    area: row.area,
    address: showExactAddressToViewer ? row.address : null,
    landmark: showExactAddressToViewer ? row.landmark : null,
    lat: showExactAddressToViewer ? row.lat : null,
    lng: showExactAddressToViewer ? row.lng : null,
    visitFeeTk: row.visit_fee_tk,
    finalAmountTk: row.final_amount_tk,
    approvedLabourTk,
    approvedMaterialsTk,
    approvedTotalTk,
    cancelReason: row.cancel_reason,
    searchDeadlineAt: row.search_deadline_at.toISOString(),
    createdAt: row.created_at.toISOString(),
    acceptedAt: row.accepted_at ? row.accepted_at.toISOString() : null,
    arrivedAt: row.arrived_at ? row.arrived_at.toISOString() : null,
    startedAt: row.started_at ? row.started_at.toISOString() : null,
    awaitingPaymentAt: row.awaiting_payment_at
      ? row.awaiting_payment_at.toISOString()
      : null,
    completedAt: row.completed_at ? row.completed_at.toISOString() : null,
    cancelledAt: row.cancelled_at ? row.cancelled_at.toISOString() : null,
    expiredAt: row.expired_at ? row.expired_at.toISOString() : null,
    customer: {
      id: row.customer_id,
      name: row.customer_name,
      phone: showCustomerPhoneToViewer ? row.customer_phone : null,
    },
    electrician: row.electrician_id
      ? {
          id: row.electrician_id,
          name: row.electrician_name ?? "",
          photoUrl: row.electrician_photo ?? "/images/rahim-uddin.svg",
          yearsExperience: row.electrician_years ?? 0,
          ratingAverage:
            (row.electrician_rating_count ?? 0) > 0
              ? Number(
                  (
                    (row.electrician_rating_sum ?? 0) /
                    (row.electrician_rating_count ?? 1)
                  ).toFixed(2)
                )
              : null,
          ratingCount: row.electrician_rating_count ?? 0,
          isVerified: true,
          isSample: row.electrician_is_sample ?? false,
          phone: showElectricianContactToViewer ? row.electrician_phone : null,
          paymentNumber: showElectricianContactToViewer
            ? row.electrician_payment_number
            : null,
        }
      : offeredElectrician
        ? {
            ...offeredElectrician,
            phone: null,
            paymentNumber: null,
          }
        : null,
    quotes,
    pendingQuote,
    payment,
    review,
    canReview,
    events,
  };

  // A7 CRITICAL SECURITY RULE:
  // NEVER send startCode or finishCode to the electrician's side!
  if (viewerRole === "customer") {
    baseDto.startCode = row.state === "accepted" ? row.start_code : null;
    baseDto.startCodeLocked =
      row.state === "accepted" &&
      row.start_code_attempts >= settings.jobCodeMaxAttempts;
    baseDto.finishCode = row.state === "in_progress" ? row.finish_code : null;
    baseDto.finishCodeLocked =
      row.state === "in_progress" &&
      row.finish_code_attempts >= settings.jobCodeMaxAttempts;
  }

  return baseDto;
}
