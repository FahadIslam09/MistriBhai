export const JOB_STATES = [
  "searching",
  "accepted",
  "arrived",
  "in_progress",
  "awaiting_payment",
  "completed",
  "expired",
  "cancelled",
] as const;

export type JobState = (typeof JOB_STATES)[number];

export const ACTIVE_CUSTOMER_JOB_STATES: readonly JobState[] = [
  "searching",
  "accepted",
  "arrived",
  "in_progress",
] as const;

export const ACTIVE_ELECTRICIAN_JOB_STATES: readonly JobState[] = [
  "accepted",
  "arrived",
  "in_progress",
] as const;

export const CONTACT_VISIBLE_JOB_STATES: readonly JobState[] = [
  "accepted",
  "arrived",
  "in_progress",
  "awaiting_payment",
] as const;

export const ALLOWED_STATE_TRANSITIONS: Record<JobState, readonly JobState[]> = {
  searching: ["accepted", "expired", "cancelled"],
  accepted: ["arrived", "cancelled"],
  arrived: ["in_progress", "awaiting_payment"],
  in_progress: ["awaiting_payment"],
  awaiting_payment: ["completed"],
  completed: [],
  expired: [],
  cancelled: [],
};

export function canTransitionJobState(from: JobState, to: JobState): boolean {
  return ALLOWED_STATE_TRANSITIONS[from].includes(to);
}

export const PAYMENT_METHODS = ["cash", "bkash", "nagad"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const JOB_OUTCOMES = ["work_completed", "visit_only"] as const;
export type JobOutcome = (typeof JOB_OUTCOMES)[number];

export const USER_ROLES = ["customer", "electrician", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["active", "suspended"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const QUOTE_STATUSES = ["pending", "approved", "rejected"] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export const REVIEW_TAG_KEYS = ["on_time", "polite", "fair_price"] as const;
export type ReviewTagKey = (typeof REVIEW_TAG_KEYS)[number];

export const PROBLEM_TYPE_IDS = [
  "fan",
  "light_switch",
  "wiring",
  "short_circuit",
  "no_power",
  "other",
] as const;
export type ProblemTypeId = (typeof PROBLEM_TYPE_IDS)[number];

export const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;

export const DEFAULT_APP_SETTINGS = {
  visitFeeTk: 150,
  commissionRate: 0.1,
  phase1WaitMinutes: 5,
  emailCodeLength: 6,
  emailCodeTtlMinutes: 10,
  emailCodeMaxAttempts: 5,
  emailCodeResendSeconds: 60,
  demoPhoneCodeLength: 6,
  demoPhoneCodeTtlMinutes: 5,
  demoPhoneCodeMaxAttempts: 5,
  jobCodeLength: 4,
  jobCodeMaxAttempts: 5,
  reviewPeriodDays: 14,
} as const;

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
