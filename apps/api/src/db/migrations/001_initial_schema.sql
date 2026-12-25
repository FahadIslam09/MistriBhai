-- MistriBhai Initial Schema (Phase 1 Foundation)
-- Covers Better Auth core tables + MistriBhai domain tables + A9 DB-level constraints

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Better Auth Core Tables
CREATE TABLE IF NOT EXISTS "user" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  "image" TEXT,
  "phone" TEXT NOT NULL DEFAULT '',
  "phoneDemoVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  "role" TEXT NOT NULL DEFAULT 'customer' CHECK ("role" IN ('customer', 'electrician', 'admin')),
  "status" TEXT NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'suspended')),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_session_user_id ON "session"("userId");

CREATE TABLE IF NOT EXISTS "account" (
  "id" TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_user_id ON "account"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS uq_account_provider_account ON "account"("providerId", "accountId");

CREATE TABLE IF NOT EXISTS "verification" (
  "id" TEXT PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_identifier ON "verification"("identifier");

-- 2. Application Settings (A8 configurable business values)
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Problem Types (A8 & Part D)
CREATE TABLE IF NOT EXISTS problem_types (
  id TEXT PRIMARY KEY,
  name_bn TEXT NOT NULL,
  icon TEXT NOT NULL,
  min_price_tk INTEGER CHECK (min_price_tk IS NULL OR min_price_tk >= 0),
  max_price_tk INTEGER CHECK (max_price_tk IS NULL OR max_price_tk >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Electrician Profiles (A9)
CREATE TABLE IF NOT EXISTS electrician_profiles (
  user_id TEXT PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  photo_url TEXT NOT NULL DEFAULT '/images/rahim-uddin.svg',
  skills TEXT[] NOT NULL DEFAULT '{}',
  years_experience INTEGER NOT NULL DEFAULT 0 CHECK (years_experience >= 0),
  payment_number TEXT NOT NULL DEFAULT '01XXXXXXXXX',
  rating_sum INTEGER NOT NULL DEFAULT 0 CHECK (rating_sum >= 0),
  rating_count INTEGER NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  is_sample BOOLEAN NOT NULL DEFAULT FALSE,
  is_online BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Jobs (A9 & A10)
CREATE SEQUENCE IF NOT EXISTS jobs_number_seq START WITH 1001;

CREATE TABLE IF NOT EXISTS jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_number INTEGER NOT NULL UNIQUE DEFAULT nextval('jobs_number_seq'),
  customer_id TEXT NOT NULL REFERENCES "user"("id"),
  electrician_id TEXT REFERENCES "user"("id"),
  problem_type_id TEXT NOT NULL REFERENCES problem_types(id),
  has_hazard BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL DEFAULT '',
  photo_path TEXT,
  area TEXT NOT NULL,
  address TEXT NOT NULL,
  landmark TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  state TEXT NOT NULL CHECK (
    state IN (
      'searching',
      'accepted',
      'arrived',
      'in_progress',
      'awaiting_payment',
      'completed',
      'expired',
      'cancelled'
    )
  ),
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('work_completed', 'visit_only')),
  search_deadline_at TIMESTAMPTZ NOT NULL,
  start_code TEXT,
  start_code_attempts INTEGER NOT NULL DEFAULT 0 CHECK (start_code_attempts >= 0),
  finish_code TEXT,
  finish_code_attempts INTEGER NOT NULL DEFAULT 0 CHECK (finish_code_attempts >= 0),
  visit_fee_tk INTEGER NOT NULL CHECK (visit_fee_tk >= 0),
  commission_rate NUMERIC(5, 4) NOT NULL CHECK (commission_rate >= 0 AND commission_rate <= 1),
  final_amount_tk INTEGER CHECK (final_amount_tk IS NULL OR final_amount_tk >= 0),
  cancel_reason TEXT,
  idempotency_key TEXT,
  accepted_at TIMESTAMPTZ,
  arrived_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  awaiting_payment_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  expired_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A9: Database prevents more than one active job per customer
CREATE UNIQUE INDEX IF NOT EXISTS uq_jobs_one_active_per_customer
  ON jobs (customer_id)
  WHERE state IN ('searching', 'accepted', 'arrived', 'in_progress');

-- A9: Database prevents more than one active job per electrician
CREATE UNIQUE INDEX IF NOT EXISTS uq_jobs_one_active_per_electrician
  ON jobs (electrician_id)
  WHERE electrician_id IS NOT NULL AND state IN ('accepted', 'arrived', 'in_progress');

-- A4.5: Safe idempotent job creation
CREATE UNIQUE INDEX IF NOT EXISTS uq_jobs_customer_idempotency
  ON jobs (customer_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_jobs_customer_created ON jobs (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_electrician_state ON jobs (electrician_id, state);
CREATE INDEX IF NOT EXISTS idx_jobs_searching_deadline ON jobs (search_deadline_at) WHERE state = 'searching';

-- 6. Job Offers (A9)
CREATE TABLE IF NOT EXISTS job_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  electrician_id TEXT NOT NULL REFERENCES "user"("id"),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'taken')),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  UNIQUE (job_id, electrician_id)
);

CREATE INDEX IF NOT EXISTS idx_job_offers_electrician_pending
  ON job_offers (electrician_id, sent_at DESC)
  WHERE status = 'pending';

-- 7. Job Quotes (A9)
CREATE TABLE IF NOT EXISTS job_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  electrician_id TEXT NOT NULL REFERENCES "user"("id"),
  labour_tk INTEGER NOT NULL CHECK (labour_tk >= 0),
  materials_tk INTEGER NOT NULL CHECK (materials_tk >= 0),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  is_extra BOOLEAN NOT NULL DEFAULT FALSE,
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  CHECK (labour_tk + materials_tk > 0)
);

-- A9: Database prevents more than one waiting quote per job
CREATE UNIQUE INDEX IF NOT EXISTS uq_job_quotes_one_pending_per_job
  ON job_quotes (job_id)
  WHERE status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS uq_job_quotes_idempotency
  ON job_quotes (job_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_job_quotes_job_created ON job_quotes (job_id, created_at ASC);

-- 8. Job Payments (A9: UNIQUE prevents more than one payment per job)
CREATE TABLE IF NOT EXISTS job_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL UNIQUE REFERENCES jobs(id) ON DELETE CASCADE,
  amount_tk INTEGER NOT NULL CHECK (amount_tk >= 0),
  method TEXT NOT NULL CHECK (method IN ('cash', 'bkash', 'nagad')),
  confirmed_by TEXT NOT NULL REFERENCES "user"("id"),
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Reviews (A9: UNIQUE(job_id) prevents more than one review per job)
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID UNIQUE REFERENCES jobs(id) ON DELETE CASCADE,
  electrician_id TEXT NOT NULL REFERENCES "user"("id"),
  customer_id TEXT REFERENCES "user"("id"),
  reviewer_name TEXT NOT NULL,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  tags TEXT[] NOT NULL DEFAULT '{}',
  comment TEXT NOT NULL DEFAULT '',
  is_comment_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  is_sample BOOLEAN NOT NULL DEFAULT FALSE,
  sample_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (is_sample = TRUE AND job_id IS NULL)
    OR (is_sample = FALSE AND job_id IS NOT NULL AND customer_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_reviews_electrician_created ON reviews (electrician_id, created_at DESC);

-- 10. Job Events / Timeline (A4.6 & A9)
CREATE TABLE IF NOT EXISTS job_events (
  id BIGSERIAL PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES "user"("id"),
  actor_role TEXT NOT NULL CHECK (actor_role IN ('customer', 'electrician', 'system', 'admin')),
  event_type TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_events_job_created ON job_events (job_id, created_at ASC, id ASC);

-- 11. Verification Codes (Email OTP, Password Reset OTP, Demo Phone OTP)
CREATE TABLE IF NOT EXISTS verification_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose TEXT NOT NULL CHECK (purpose IN ('email_verify', 'password_reset', 'demo_phone_verify')),
  user_id TEXT REFERENCES "user"("id") ON DELETE CASCADE,
  target TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_codes_lookup
  ON verification_codes (purpose, target, created_at DESC);
