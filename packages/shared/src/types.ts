import type {
  JobOutcome,
  JobState,
  PaymentMethod,
  QuoteStatus,
  ReviewTagKey,
  UserRole,
  UserStatus,
} from "./constants.js";

export interface HealthResponse {
  ok: boolean;
  service: string;
  database: "connected" | "error";
  timestamp: string;
}

export interface AppSettingsDto {
  visitFeeTk: number;
  commissionRate: number;
  phase1WaitMinutes: number;
  emailCodeLength: number;
  emailCodeTtlMinutes: number;
  emailCodeMaxAttempts: number;
  emailCodeResendSeconds: number;
  demoPhoneCodeLength: number;
  demoPhoneCodeTtlMinutes: number;
  demoPhoneCodeMaxAttempts: number;
  jobCodeLength: number;
  jobCodeMaxAttempts: number;
  reviewPeriodDays: number;
}

export interface ProblemTypeDto {
  id: string;
  nameBn: string;
  icon: string;
  minPriceTk: number | null;
  maxPriceTk: number | null;
  sortOrder: number;
  isActive: boolean;
}

export interface UserProfileDto {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  phoneDemoVerified: boolean;
  role: UserRole;
  status: UserStatus;
}

export interface ReviewDto {
  id: string;
  stars: number;
  tags: ReviewTagKey[];
  comment: string;
  reviewerName: string;
  isSample: boolean;
  createdAt: string;
}

export interface ElectricianSummaryDto {
  id: string;
  name: string;
  photoUrl: string;
  skills: string[];
  yearsExperience: number;
  ratingAverage: number | null;
  ratingCount: number;
  isVerified: boolean;
  isSample: boolean;
  visitFeeTk: number;
}

export interface ElectricianProfileDto extends ElectricianSummaryDto {
  reviews: ReviewDto[];
}

export interface JobQuoteDto {
  id: string;
  labourTk: number;
  materialsTk: number;
  totalTk: number;
  note: string;
  status: QuoteStatus;
  isExtra: boolean;
  createdAt: string;
  decidedAt: string | null;
}

export interface JobPaymentDto {
  id: string;
  amountTk: number;
  method: PaymentMethod;
  confirmedAt: string;
}

export interface JobEventDto {
  id: number;
  actorRole: string;
  eventType: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface JobDetailDto {
  id: string;
  jobNumber: number;
  state: JobState;
  outcome: JobOutcome | null;
  problemType: ProblemTypeDto;
  hasHazard: boolean;
  description: string;
  hasPhoto: boolean;
  photoUrl: string | null;
  area: string;
  address: string | null;
  landmark: string | null;
  lat: number | null;
  lng: number | null;
  visitFeeTk: number;
  finalAmountTk: number | null;
  approvedLabourTk: number;
  approvedMaterialsTk: number;
  approvedTotalTk: number;
  cancelReason: string | null;
  searchDeadlineAt: string;
  createdAt: string;
  acceptedAt: string | null;
  arrivedAt: string | null;
  startedAt: string | null;
  awaitingPaymentAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  expiredAt: string | null;
  customer: {
    id: string;
    name: string;
    phone: string | null;
  };
  electrician: {
    id: string;
    name: string;
    photoUrl: string;
    yearsExperience: number;
    ratingAverage: number | null;
    ratingCount: number;
    isVerified: boolean;
    isSample: boolean;
    phone: string | null;
    paymentNumber: string | null;
  } | null;
  // Only present for customer, NEVER sent to electrician
  startCode?: string | null;
  startCodeLocked?: boolean;
  finishCode?: string | null;
  finishCodeLocked?: boolean;
  quotes: JobQuoteDto[];
  pendingQuote: JobQuoteDto | null;
  payment: JobPaymentDto | null;
  review: ReviewDto | null;
  canReview: boolean;
  events: JobEventDto[];
}

export interface JobHistoryItemDto {
  id: string;
  jobNumber: number;
  state: JobState;
  outcome: JobOutcome | null;
  isActive: boolean;
  createdAt: string;
  completedAt: string | null;
  problemTypeId: string;
  problemNameBn: string;
  problemIcon: string;
  hasHazard: boolean;
  description: string;
  area: string;
  address: string;
  landmark: string;
  lat: number | null;
  lng: number | null;
  electricianId: string | null;
  electricianName: string | null;
  finalAmountTk: number | null;
  approvedTotalTk: number;
  visitFeeTk: number;
  hasReview: boolean;
  canReview: boolean;
}
