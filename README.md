# MistriBhai (মিস্ত্রিভাই)

A verified electrician service platform for Bangladesh. Customers describe an electrical problem, share their location, approve a clear price quote before work starts, verify arrival and completion with 4-digit codes, and review the electrician afterwards.

## Project Structure

- `packages/shared` — Shared TypeScript types, Zod validators, Bangla formatting helpers, and job state rules
- `apps/api` — Node.js + Express + PostgreSQL + Better Auth + Socket.IO API server
- `apps/web` — React + Vite + Tailwind CSS mobile-first Bangla website
- `e2e` — Automated Playwright end-to-end browser tests

## Prerequisites (Windows)

- **Node.js 22+** and **pnpm 12+**
- **PostgreSQL 16** (either via **Docker Desktop** with `docker compose`, or local **PostgreSQL 16** installed on Windows)
- **Google Chrome** (or Chromium via `pnpm exec playwright install chromium`) for E2E browser tests

## Quick Start on Windows (PowerShell)

### 1. Install dependencies

```powershell
pnpm install
```

### 2. Create `.env`

Copy `.env.example` to `.env` and set a strong `BETTER_AUTH_SECRET`:

```powershell
Copy-Item .env.example .env
```

If SMTP variables (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) are left blank in development, verification and notification emails are printed directly in the API terminal console.

### 3. Start PostgreSQL

Choose **either** Option A (Docker) or Option B (local PostgreSQL 16 binaries):

**Option A — Docker Desktop (includes PostGIS):**

```powershell
docker compose up -d
```

Update `DATABASE_URL` and `TEST_DATABASE_URL` in `.env` to match `docker-compose.yml` (port `5432`, user `mistribhai`, password `mistribhai_dev`). Create the test database once:

```powershell
docker exec mistribhai-postgres createdb -U mistribhai mistribhai_test
```

**Option B — Project-local PostgreSQL 16 (no Docker required):**

If PostgreSQL 16 is installed in `C:\Program Files\PostgreSQL\16`:

```powershell
pnpm db:local:init
```

This creates and starts a local cluster in `.pgdata/` on `127.0.0.1:5433` with `mistribhai` and `mistribhai_test` databases (matching the default `.env.example`).

To stop or restart later:

```powershell
pnpm db:local:stop
pnpm db:local:start
```

### 4. Run database migrations & load sample data

```powershell
pnpm db:migrate
pnpm db:seed
```

Running `pnpm db:seed` multiple times is safe and will not create duplicate records.

### 5. Start the API and website

```powershell
pnpm dev
```

- Customer website: `http://localhost:5173`
- Demo electrician page: `http://localhost:5173/demo` (**open in a separate browser or a private/incognito window**, because both sessions share cookies in the same browser profile)
- API health check: `http://localhost:4000/api/health`

### 6. Reset demo state

To reset the local database and demo uploads back to a clean starting state (keeps settings, 6 problem types, sample electrician `রহিম উদ্দিন`, and 5 sample reviews; refuses to run when `NODE_ENV=production`):

```powershell
pnpm demo:reset
```

### 7. Run tests, typecheck, and E2E browser test

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

## Phase 1 Demo Script

Before demonstrating, run `pnpm demo:reset` and start the servers with `pnpm dev`.

1. **Open two separate browser windows:**
   - Window A (normal browser): `http://localhost:5173` (customer website)
   - Window B (private/incognito window or another browser): `http://localhost:5173/demo` — sign in with `SAMPLE_ELECTRICIAN_EMAIL` and `SAMPLE_ELECTRICIAN_PASSWORD` from `.env` (`rahim.demo@mistribhai.local` / `DemoElectrician123!`).
2. **Send a service request (Window A):**
   - Choose a problem (for example, `ফ্যানের সমস্যা`).
   - Tap `আমার লোকেশন যোগ করুন` to place a map pin, type the area and full address, and continue.
   - Select sample electrician `রহিম উদ্দিন`, register/log in on the way (read the 6-digit email verification code from the API console if SMTP is not configured), and tap `অনুরোধ পাঠান`.
3. **Accept live (Window B → Window A):**
   - On `/demo`, see the incoming request appear live (showing only area, problem, note, and photo — no exact address or phone yet) and tap `গ্রহণ করুন`.
   - Window A updates automatically without refreshing, plays a short sound (if allowed), shows Rahim Uddin's details, and displays the large 4-digit **শুরুর কোড**.
4. **Arrival, quote, and approval:**
   - Enter the 4-digit start code on `/demo` (`পৌঁছেছি`). Window A switches live to `সমস্যা পরীক্ষা করা হচ্ছে`.
   - On `/demo`, send a quote with `500` labour (`মজুরি`) + `300` materials (`মালামাল`) = `৳৮০০`.
   - On Window A, review the quote and tap `দাম অনুমোদন করুন`. Window A displays the 4-digit **শেষের কোড** with the safety warning.
5. **Completion, payment, and review:**
   - Enter the 4-digit finish code on `/demo`. Window A switches live to the `৳৮০০` payment screen (check bKash/Nagad instructions showing `01XXXXXXXXX` and the demo payment note).
   - Select a payment method on `/demo` and tap `পেমেন্ট পেয়েছি`.
   - Window A switches live to the `৳৮০০` receipt. Submit a 1–5 star rating with tags and a comment.
6. **Verify history and electrician profile (Window A):**
   - Open `আমার কাজসমূহ` (`/jobs`) to see the completed job (`৳৮০০`, `কাজ সম্পন্ন`).
   - Open `রহিম উদ্দিন`-এর প্রোফাইল (`/electricians/sample-electrician-rahim-uddin`) to see the new review and updated average rating immediately.
