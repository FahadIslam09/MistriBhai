# MistriBhai: Project Plan

A location-based platform for finding verified electricians in Bangladesh.

- **Last updated:** 25 December 2026
- **Status:** design complete, development not started
- **Rule:** where this file and `FYDP_Proposal_report.pdf` differ, this file wins. When a decision changes, update this file and `IMPLEMENTATION_PLAN.md` (the step-by-step coding instructions) together.

## Contents

1. [Overview](#1-overview)
2. [Decisions](#2-decisions)
3. [Tech stack](#3-tech-stack)
4. [Architecture](#4-architecture)
5. [Accounts and login](#5-accounts-and-login)
6. [Customer journey](#6-customer-journey)
7. [Electrician journey](#7-electrician-journey)
8. [Search, ranking and alerts](#8-search-ranking-and-alerts)
9. [Job lifecycle](#9-job-lifecycle)
10. [Payment and commission](#10-payment-and-commission)
11. [Reviews and complaints](#11-reviews-and-complaints)
12. [Admin panel](#12-admin-panel)
13. [Database](#13-database)
14. [API and live events](#14-api-and-live-events)
15. [Security and privacy](#15-security-and-privacy)
16. [Deployment](#16-deployment)
17. [Build order](#17-build-order)
18. [Testing](#18-testing)
19. [Not in version 1](#19-not-in-version-1)
20. [Viva notes](#20-viva-notes)
21. [Open items](#21-open-items)
22. [Phase 1: customer website](#22-phase-1-customer-website)

Sections 1 to 21 describe the finished system. **Section 22 describes what is built for the first defence**, and it wins for Phase 1 work.

---

## 1. Overview

A customer opens the website, picks an electrical problem and shares their location. The system alerts nearby verified electricians, and the first to accept gets the job. The electrician visits, inspects and sends a price. Work starts only after the customer approves it. The customer pays the electrician directly, and the platform earns a small commission.

| User | Uses | Purpose |
|---|---|---|
| Customer | Website | Request, track, approve the price, review |
| Electrician | Android app | Receive jobs, navigate, quote, track earnings |
| Admin | `/admin` on the same website | Verify electricians, handle complaints and money |

## 2. Decisions

| Topic | Decision | Reason |
|---|---|---|
| Matching | First to accept wins; the customer can also request one specific electrician | Fast in an emergency, but still gives choice |
| Quote timing | After arrival and inspection | A fault can't be priced unseen |
| Visit fee | Shown before the request; waived if the quote is accepted | Pays for a wasted trip with no surprise |
| Payment | Customer pays the electrician directly | No payouts, no refunds, works with cash |
| Platform income | 10% commission on labour only | Materials are not the electrician's profit |
| Language | All user-facing text is in Bangla | The users are in Bangladesh |
| Login | Email and password | No SMS cost |
| Phone verification | Demo mode: full flow, but the code appears on screen | Shows the feature without a paid SMS gateway |
| Idle electricians | Not tracked in the background | Saves battery and respects privacy |
| Contact | Phone call after acceptance, no chat | Faster and easier for users who don't read well |

## 3. Tech stack

| Part | Technology |
|---|---|
| Language | TypeScript everywhere |
| Website and admin | React + Vite, Tailwind CSS |
| Electrician app | React Native with Expo (Android) |
| API | Node.js, Express, Zod for input validation |
| Database | PostgreSQL + PostGIS |
| Login | Better Auth |
| Live updates | Socket.IO |
| Push alerts | Expo Push, which delivers through Firebase Cloud Messaging |
| Email | Gmail SMTP |
| Maps | MapLibre with OpenFreeMap (OpenStreetMap data) |
| Files | Private folder on the VPS |
| Hosting | Cloudflare Pages (website), own VPS (API and database) |

**Not needed:** Redis, microservices, Kubernetes or our own routing server.

### Repository layout

```
apps/
  api/       Express server, Socket.IO, timers, database migrations
  web/       Customer website and /admin
  mobile/    Electrician Android app
packages/
  shared/    Types, validation rules and job states used by all three
```

## 4. Architecture

```
Customer/Admin web (Cloudflare Pages) ─┐
                                       ├─ HTTPS + WebSocket ─ Cloudflare Tunnel ─ API ─ PostgreSQL + PostGIS
Electrician app (Expo) ────────────────┘                                          ├─ private files
        ▲                                                                         ├─ Gmail SMTP
        └────────────── push alert ◄── Expo Push / FCM ◄──────────────────────────┘
```

Four rules keep the system reliable:

1. **The server decides everything.** The clients never set states, totals or commission.
2. **The database is the only source of truth.** All changes go through the REST API.
3. **Live messages only say "this job changed".** The client then fetches the latest data, so a dropped connection can't corrupt anything.
4. **Timers are stored in the database.** The server checks for passed deadlines, so a restart doesn't lose a search.

## 5. Accounts and login

- Register with name, email, phone number and password. Any email provider is accepted.
- A 6-digit code sent by email verifies the address. The same method handles "Forgot password".
- Each account has one role: customer, electrician or admin. Admin accounts can't be created from the public site.
- "Continue with Google" is added after basic login works.

### Phone verification (demo mode)

1. A logged-in user taps **Verify phone**.
2. The server creates a 6-digit code, valid for 5 minutes with 5 attempts.
3. The page shows: "Demo mode: SMS is not connected. Your code is 482913."
4. The user enters the code and the server checks it.
5. The user's own profile shows **Verified (demo)**.

Rules:

- It is optional, and no feature may depend on it.
- Other users never see a "phone verified" badge.
- **It must never log anyone in or reset a password.** The code is visible on screen, so that would let anyone take over an account. Build it as our own small endpoint for logged-in users; don't enable Better Auth's phone login plugin.
- Connecting a real SMS gateway later means replacing the one function that delivers the code, and no longer returning the code to the page.

## 6. Customer journey

1. **Home page:** one main button, "Find an electrician", with problem icons (fan, light/switch, wiring, short circuit, no power, other).
2. **Safety message:** for sparks, burning or shock, tell the customer to turn off the main switch and call 999 if there is danger.
3. **Location:** use browser GPS, then let the customer drag the pin. If GPS fails, they place the pin by hand.
4. **Details:** area and address (required); landmark, note and photo (optional).
5. **Nearby electricians:** cards with photo, first name, verified badge, rating, completed jobs and approximate distance. The visit fee and usual price range are shown here.
6. **Log in or register:** only now is an account needed. What the customer entered is kept.
7. **Request:** choose **Find fastest** or **Request this electrician**.
8. **Waiting page:** shows search progress and "Keep this page open". On acceptance the page plays a sound, and an email with the tracking link is sent.
9. **Tracking:** electrician's profile, call button, moving pin and rough arrival time.
10. **Visit:** give the start code, approve or reject the quote, check the work, give the finish code.
11. **Payment and review:** pay the electrician, then rate the job.

A customer can have only one active request at a time.

## 7. Electrician journey

1. Registers in the app and verifies their email.
2. Adds a profile photo, skills, years of experience, base location (shop or home) and bKash/Nagad number.
3. Uploads both sides of the NID and takes a live selfie with the app camera.
4. Waits as **Under review**. The admin calls the phone number once, then approves or gives a reason for rejection. A rejected electrician can correct and resubmit.
5. Turns on **Online** to receive jobs.
6. Receives a loud alert showing the problem, area, distance, photo and countdown. The exact address is hidden.
7. Accepts or declines. After accepting, sees the exact pin, landmark and phone number.
8. Taps **Navigate** to open Google Maps, and travels to the customer.
9. Enters the start code, inspects, sends a quote, does the work and enters the finish code.
10. Confirms payment. The earnings page shows income and commission owed.

The app uses large buttons, clear icons and little text.

## 8. Search, ranking and alerts

### Location of electricians

Many electricians work from a shop, so they are not tracked while idle.

1. A base location is saved at signup.
2. The position updates when they go online or open the app.
3. If it is more than 2 hours old, the system goes back to the base location.
4. On accept, the app sends a fresh position. The server refuses if it is outside the largest search distance.
5. Live tracking runs only from acceptance to arrival.
6. An electrician whose app has not contacted the server for 12 hours is set offline.

### Who can be matched

Approved, not suspended, online, has the needed skill, has no active job, and is within the search distance.

```sql
-- $1 customer point, $2 problem type, $3 radius in metres, $4 job id, $5 search round
SELECT e.user_id, ST_Distance(e.match_location, $1::geography) AS meters
FROM electricians e
JOIN users u ON u.id = e.user_id
WHERE e.status = 'approved' AND u.status = 'active' AND e.is_online
  AND $2 = ANY(e.skills)
  AND ST_DWithin(e.match_location, $1::geography, $3)
  AND NOT EXISTS (
    SELECT 1 FROM jobs j
    WHERE j.electrician_id = e.user_id
      AND j.status IN ('accepted', 'arrived', 'in_progress'))
  AND NOT EXISTS (
    SELECT 1 FROM job_offers o
    WHERE o.job_id = $4 AND o.electrician_id = e.user_id
      AND (o.round = $5 OR o.status IN ('declined', 'cancelled')));
```

### Ranking

Each factor is a number from 0 to 1.

| Factor | Weight | Calculation |
|---|---|---|
| Distance | 50% | `1 - metres / 12000`, minimum 0 |
| Rating | 25% | `((sum of stars + 20) / (reviews + 5)) / 5` |
| Reliability | 15% | Average of answer rate and keep rate |
| Experience | 10% | `min(years, 10) / 10` |

- **Answer rate:** `(answered + 4) / (answered + missed + 5)`. Declining counts as answering.
- **Keep rate:** `(accepted - cancelled + 4) / (accepted + 5)`.
- The added numbers give new electricians a fair start and stop a single result from deciding the score.

### Find fastest

1. Alert the best 5 within 3 km.
2. After 45 seconds, alert the best 5 not yet alerted within 6 km.
3. After another 45 seconds, do the same within 12 km.
4. After a final 45 seconds with no acceptance, the job becomes `expired`. The customer can retry, which creates a new job with the same details.

Earlier alerts can still be accepted until the search ends, and the countdown shows that end time. An alert with no answer after 45 seconds counts as missed.

### Request this electrician

Alerts only that person for 60 seconds. If they don't accept, the job becomes `expired` and the customer is offered "Find fastest" with the same details. "Book again" uses the same path.

### Only one electrician can win

After checking that the electrician holds an offer for this job:

```sql
UPDATE jobs SET status = 'accepted', electrician_id = $1, accepted_at = now()
WHERE id = $2 AND status = 'searching'
RETURNING *;
```

Only one request can get a row back. The others see "Job already taken".

### Alert delivery

Every offer is sent through both Socket.IO and push. Push is needed because Android can close the live connection when the app is in the background. The push expires when the search ends.

## 9. Job lifecycle

```
searching ──► accepted ──► arrived ──► in_progress ──► awaiting_payment ──► completed
    │  ▲          │            │                              ▲
    │  └──────────┤            └── quote rejected, visit fee ─┘
    ▼             ▼
 expired      cancelled
```

| State | Begins when |
|---|---|
| `searching` | The customer sends the request |
| `accepted` | An electrician accepts |
| `arrived` | The electrician enters the correct start code |
| `in_progress` | The customer approves the first quote |
| `awaiting_payment` | The finish code is entered, or the visit ends with only the visit fee due |
| `completed` | Payment is confirmed |
| `expired` | Nobody accepted |
| `cancelled` | The job was cancelled |

An admin can also cancel a stuck job from any unfinished state. Every change is saved in `job_events`.

### Start and finish codes

- Random 4-digit codes, shown only to the customer. The electrician's app never receives them.
- After 5 wrong tries, the customer must generate a new code.
- The finish code appears only during `in_progress`, with the text "Give this only after checking the work".
- Time and GPS position are saved when a code is entered.

### Quotes

- Two amounts, **labour** and **materials**, plus a note.
- Only one quote can wait for an answer at a time.
- If the first quote is rejected, the electrician can send another, or either side can end the visit with only the visit fee due.
- Extra work needs a second approved quote. If that is rejected, only the original work continues.
- The bill is the total of all approved quotes.

### When things go wrong

| Problem | Rule |
|---|---|
| Customer cancels before arrival | Free; 3 cancellations in 30 days are flagged to the admin |
| Electrician cancels before arrival | Search restarts without them; their keep rate drops |
| Customer's phone number is wrong | Electrician cancels without penalty; the customer is flagged |
| Electrician doesn't come | After 30 minutes the customer can tap "Not coming"; treated as an electrician cancellation |
| Customer is absent | After 10 minutes within 200 m of the pin, the electrician can close the job |
| Customer refuses the finish code | Electrician files a complaint; the admin decides from the job history |
| Work stops after a quote is approved | Either side files a complaint; the admin decides |
| Job is in progress for over 24 hours | Flagged to the admin |
| Internet drops | The app retries; the server ignores repeated actions |

When a search restarts, the job's `round` goes up by one. Electricians alerted earlier can then be alerted again, except those who declined or cancelled.

## 10. Payment and commission

### Flow

1. The visit fee is shown before the request.
2. After the finish code, the customer sees the total and the electrician's bKash/Nagad number.
3. The customer pays the electrician by cash, bKash or Nagad.
4. The electrician taps **Payment received** and picks the method.
5. In one database transaction, the job becomes `completed` and the commission is recorded.

**Example:** labour 500 + materials 300.

| | Amount |
|---|---|
| Customer pays the electrician | 800 tk |
| Commission (10% of labour) | 50 tk |
| Electrician keeps | 750 tk |

If only the visit fee is paid, there is no commission.

### Collecting commission

1. The electrician sends the amount owed to the platform's bKash number.
2. They enter the amount and transaction ID in the app. Each ID can be used once.
3. The admin confirms it, and the amount owed goes down.
4. At 500 tk owed, the electrician is set offline after the current job and can't go online until they pay.

### Rules

- All amounts are whole taka. Commission is rounded to the nearest taka.
- The visit fee and commission rate are copied to the job when it is requested, so later changes don't affect it.
- Ledger entries are never edited or deleted. Corrections are new entries.
- If payment is not confirmed within 24 hours and there is no open payment complaint, the job completes automatically and commission applies.
- The admin sees electricians with an unusually high share of materials, which could hide labour.

## 11. Reviews and complaints

### Reviews

- Only the customer of a `completed` job can review it, once, within 14 days.
- 1 to 5 stars, quick tags (on time, polite, fair price) and an optional comment.
- Profiles show the real average and number of reviews, or "New" below 3 reviews.
- Ranking uses the adjusted rating. One 5-star review scores 4.17; fifty reviews averaging 4.8 score 4.73.
- After 10 reviews, an adjusted rating below 3.5 alerts the admin. Nobody is banned automatically.
- The admin can hide an abusive comment, but its stars still count.

### Complaints

Both sides can file one from a job page: safety, overcharging, bad behaviour, unpaid bill, refused finish code, fault came back, or other.

If the same fault returns within 7 days, the electrician should recheck it for free. The admin arranges this through the complaint.

## 12. Admin panel

| Section | Actions |
|---|---|
| Overview | Active jobs, expired requests, open complaints, commission owed |
| Verification | Compare NID and selfie, call the number, approve or reject with a reason |
| Users | Search, view history, suspend or restore |
| Jobs | View the full timeline, cancel stuck jobs |
| Money | Confirm or reject commission payments, add corrections |
| Complaints | Review the history, record a decision, warn or suspend |
| Reviews | Hide abusive comments |
| Settings | Problem types, price ranges and the values below |

Every admin action is logged, including opening an NID photo.

### Starting values

| Setting | Value |
|---|---|
| Visit fee | 150 tk |
| Commission | 10% of labour |
| Commission limit | 500 tk |
| Search distances | 3, 6 and 12 km |
| Electricians alerted per step | 5 |
| Time per step | 45 seconds |
| Direct request time | 60 seconds |

These are assumptions. Check them with real electricians and customers.

## 13. Database

Better Auth also creates its own session and account tables.

| Table | Main columns |
|---|---|
| `users` | name, email, email_verified, phone, phone_demo_verified, role, status (`active`, `suspended`) |
| `phone_codes` | user_id, code_hash, expires_at, attempts |
| `electricians` | user_id, status (`pending`, `approved`, `rejected`), rejection_reason, photo, skills, experience_years, payout_number, base_location, match_location, match_location_at, last_seen_at, is_online, rating_sum, rating_count, NID and selfie file paths |
| `problem_types` | key, name, icon, price_min, price_max, active |
| `jobs` | customer_id, electrician_id, problem_type, location, area, address, landmark, note, photo, mode (`fastest`, `direct`), status, outcome (`repair`, `visit_only`), round, search_step, next_deadline, start_code, finish_code, code_attempts, visit_fee, commission_rate, final_amount, cancel_reason, timestamps |
| `job_offers` | job_id, electrician_id, round, status (`sent`, `accepted`, `declined`, `missed`, `taken`, `cancelled`), distance, sent_at |
| `quotes` | job_id, labour, materials, note, status (`pending`, `approved`, `rejected`) |
| `payments` | job_id (unique), amount, method, confirmed_by (`electrician`, `auto`, `admin`), confirmed_at |
| `commission_ledger` | electrician_id, job_id, type (`commission`, `settlement`, `correction`), amount, note |
| `settlements` | electrician_id, amount, trx_id (unique), status (`pending`, `confirmed`, `rejected`) |
| `reviews` | job_id (unique), stars, tags, comment, comment_hidden |
| `complaints` | job_id, filed_by, type, description, status, decision |
| `job_events` | job_id, actor_id, type, data, created_at |
| `admin_log` | admin_id, action, target, reason, created_at |
| `push_tokens` | user_id, token |
| `settings` | key, value |

### Rules enforced by the database

- GiST index on `electricians.match_location` for fast nearby search.
- One active job per electrician: unique index on `jobs.electrician_id` for `accepted`, `arrived` and `in_progress`.
- One active request per customer: unique index on `jobs.customer_id` for `searching`, `accepted`, `arrived` and `in_progress`.
- One waiting quote per job.
- One commission entry per job.
- One offer per electrician, per job, per round.

## 14. API and live events

| Area | Endpoints |
|---|---|
| Login | `/api/auth/*` (Better Auth) |
| Profile | `GET/PATCH /me`, `POST /me/phone/code`, `POST /me/phone/verify`, `POST /me/push-token` |
| Public | `GET /problem-types`, `GET /electricians/nearby`, `GET /electricians/:id` |
| Electrician | `PUT /electrician/profile`, `POST /electrician/documents`, `POST /electrician/online`, `POST /electrician/location`, `GET /electrician/offers`, `GET /electrician/earnings`, `POST /electrician/settlements` |
| Jobs | `POST /jobs`, `GET /jobs`, `GET /jobs/:id`, `POST /jobs/:id/cancel` |
| Offers | `POST /jobs/:id/accept`, `POST /jobs/:id/decline` |
| Visit | `POST /jobs/:id/start-code`, `POST /jobs/:id/finish-code`, `POST /jobs/:id/new-code`, `POST /jobs/:id/not-coming`, `POST /jobs/:id/customer-absent`, `POST /jobs/:id/end-visit` |
| Quotes | `POST /jobs/:id/quotes`, `POST /quotes/:id/approve`, `POST /quotes/:id/reject` |
| After the job | `POST /jobs/:id/payment-received`, `POST /jobs/:id/review`, `POST /jobs/:id/complaints` |
| Admin | `/admin/*` for each section of the admin panel |

| Live event | Sent to | Meaning |
|---|---|---|
| `offer:new` | Electrician | New job alert |
| `offer:closed` | Electrician | Job taken, cancelled or expired |
| `job:changed` | Customer and electrician of the job | Fetch the job again |
| `job:location` | Customer of the job | New electrician position |

### Background checks

| How often | Check |
|---|---|
| Every second | Move searches to the next step or expire them |
| Every minute | Auto-complete old payments, reset old locations, set inactive electricians offline, flag long jobs |

## 15. Security and privacy

- Every endpoint checks the user's role and that the job belongs to them.
- NID photos and selfies are outside the public web folder. Only an admin endpoint can read them, and each view is logged.
- Phone numbers and the exact address are shared only after acceptance.
- The public list shows distances rounded to 0.5 km, never exact positions.
- Uploads: images only, limited in size, re-encoded to remove hidden data such as GPS.
- Limit repeated calls to login, email codes, phone codes, job requests and nearby search.
- Passwords and keys stay in environment files that are never committed to Git.
- Delete NID photos when an account is closed.
- "Verified" means identity was checked, not electrical skill. Say this clearly on the website.

## 16. Deployment

| Part | Where |
|---|---|
| Website | Cloudflare Pages at `app.<domain>` |
| API | VPS at `api.<domain>` |
| Android app | Direct APK for the pilot and viva; Play Store is optional |

**VPS:** Docker Compose with three containers: `api`, `postgis` and `cloudflared`. Cloudflare Tunnel connects the API to the internet, so only SSH needs to be open. PostgreSQL is never exposed.

**Custom domain:** the website and API must share one domain. Browsers may block login cookies between `pages.dev` and a separate API address.

**Backups:** a nightly encrypted copy of the database and files, stored outside the VPS. Test one restore before the pilot.

**Releases:** GitHub Actions runs the tests, then updates the VPS. Cloudflare Pages builds the website from GitHub.

**Play Store:** a new personal developer account needs a closed test with at least 12 testers for 14 continuous days before applying for production access.

**Costs:** VPS, domain, and the Play Store fee if used. There is no SMS or map cost.

## 17. Build order

The work is split into two phases, with about five months between the two defences.

| Phase | Shown at | Scope |
|---|---|---|
| 1 | First defence | Customer website with one sample electrician (section 22) |
| 2 | Final defence | Location search, alerts, Android app, commission, full admin panel, pilot |

**Phase 2 schedule**

| Month | Focus |
|---|---|
| 1 | Nearby search, ranking and one-winner accept; test push alerts on real budget phones |
| 2 | Android app, electrician signup and verification |
| 3 | Live tracking, problem cases, commission, complaints, admin panel |
| 4 | Pilot with real electricians, then fixes |
| 5 | No new features: bug fixes, report and viva practice |

The stages below cover the whole system. Phase 1 completes stage 1 and the customer's side of stages 3 to 6. Finish and test each stage before starting the next.

- [ ] **Stage 1: Foundation.** Repository, database, API, email login, demo phone verification.
  *Done when a user can register, verify their email, log in and reset a password.*
- [ ] **Stage 2: Electrician signup.** App profile, NID and selfie upload, admin approval.
  *Done when an approved electrician can go online and an unapproved one can't.*
- [ ] **Stage 3: Request and match.** Map, nearby list, search steps, alerts, accept.
  *Done when a real phone in the background receives an alert, and only one of two simultaneous accepts wins.*
- [ ] **Stage 4: The visit.** Live tracking, codes, quotes, cancellations.
  *Done when a job runs from request to finish code, and each case under "When things go wrong" works.*
- [ ] **Stage 5: Money.** Payment confirmation, commission, settlements, earnings page.
  *Done when the 800 tk example gives exactly 50 tk commission, once.*
- [ ] **Stage 6: Trust and admin.** Reviews, complaints and the remaining admin sections.
  *Done when a review changes the ranking and an admin can resolve a complaint.*
- [ ] **Stage 7: Launch.** Deployment, backups, Google login, pilot with real electricians, fixes.
  *Done when a full job works on the live system over mobile data.*

**Biggest risk:** push alerts and live tracking on budget Android phones. Test both on real phones as early as possible in stage 3. Expo Go can't test push, so use a development build.

## 18. Testing

**Automated tests** for the logic where a mistake is costly:

- Job state changes, including the ones that must be refused
- Two electricians accepting at the same moment
- Search steps, expiry and restart
- Ranking and adjusted rating
- Bill total, commission, and no double commission
- Access: a user can't read or change another user's job

**Manual tests** on real devices:

- 2 or 3 budget Android phones from different brands
- App in the background, screen locked, battery saver on
- Slow or lost mobile data in the middle of a job
- GPS denied or inaccurate
- Website in Chrome on Android, and inside the Facebook browser

## 19. Not in version 1

- In-app chat
- Scheduled bookings (the first to add later)
- iPhone app
- Automatic face matching
- Coupons
- Online payment gateway or platform-held wallet
- Real SMS delivery

## 20. Viva notes

### What changed from the proposal

| Proposal | Now | Why |
|---|---|---|
| Next.js on Vercel | React + Vite on Cloudflare Pages | The site is an interactive app; static files are simple and fast to serve |
| JavaScript | TypeScript | Catches mistakes across the API, website and app |
| Supabase | PostgreSQL and Better Auth on our VPS | Lower cost and full control of NID data |
| Leaflet | MapLibre | Works on both the website and the native app |
| Quote before travel (written steps) | Quote after inspection (as in the diagram) | A fault can't be priced unseen |
| "Update wallet" | Earnings page and commission ledger | The platform never holds customers' money |

### Likely questions

- **Two electricians accept together. What happens?** One conditional database update; only one can succeed.
- **What if the server restarts during a search?** Deadlines are in the database, so the search continues.
- **Why not track electricians all the time?** Battery and privacy. A saved base location works for shop-based workers, and position is checked again on accept.
- **Why is phone verification a demo?** The process is implemented; only the paid SMS gateway is missing.
- **How does the platform earn money?** Commission on labour, paid by the electrician after the job.
- **How are fake reviews limited?** Only the customer of a completed job can review it, once.

The proposal's "complex engineering problem" section cites PostGIS, WebSockets and the mobile app. All three remain in the design.

## 21. Open items

| Item | Needed before |
|---|---|
| Confirm Better Auth works with Express and Expo together | Stage 1 |
| Check Gmail's current daily sending limit | Stage 1 |
| Check whether live tracking needs Android's background location permission | Stage 4 |
| Check visit fee, commission and price ranges with real electricians | Stage 7 |
| Buy a domain; confirm the VPS memory, disk and operating system | Stage 7 |
| Check the legal rules for commission and NID storage in Bangladesh | A real public launch |

OpenFreeMap is free but has no uptime guarantee, so the map address must be a setting that can be changed.

## 22. Phase 1: customer website

### Scope

| Real in Phase 1 | Sample or postponed |
|---|---|
| Accounts, email verification, login | One sample electrician, already approved |
| Requests, job states, codes, quotes | Nearby search, ranking and distance |
| Payment record, job history, reviews | Push alerts and live tracking |
| "Add my location" using browser GPS | Android app, commission, admin panel |

The customer side uses the real API and database, so it carries over to Phase 2. Only the electrician is a sample.

### The electrician's side: demo page

The customer's screens move forward only when an electrician acts. A plain page at `/demo` does this, with these buttons:

**Accept · Decline · Enter start code · Send quote · Enter finish code · Payment received**

- It needs a login as the sample electrician, so visitors can't change jobs.
- It uses the same API endpoints the Android app will use later.
- Open it in a separate browser, a private window or another device. Two tabs in one browser share a login.

### Page map

| Page | Address | Login needed |
|---|---|---|
| Home | `/` | No |
| How it works, pricing and safety | `/help` | No |
| Problem selection | `/request/problem` | No |
| Location selection | `/request/location` | No |
| Find an electrician | `/request/electrician` | No |
| Electrician profile | `/electricians/:id` | No |
| Service request | `/request/confirm` | Only to send |
| Register | `/register` | No |
| Email verification code | `/verify-email` | No |
| Login | `/login` | No |
| Forgot password | `/forgot-password` | No |
| Current job (all steps below) | `/jobs/:id` | Yes |
| Job history | `/jobs` | Yes |
| Profile | `/profile` | Yes |
| Page not found | any other address | No |

### Main flow

```
Home ─► Problem ─► Location ─► Find an electrician ─► Service request
                                                            │
                          not logged in ─► Login / Register ─► Email code
                                                            │
                                                            ▼
        ┌────────────────────── /jobs/:id ───────────────────────────┐
        │ Waiting ─► On the way ─► Inspection ─► Quote ─► Working     │
        │            (start code)                         (finish code)│
        │                                                   │         │
        │                     Rating ◄─ Receipt ◄─ Payment ◄┘         │
        └─────────────────────────────────────────────────────────────┘
                                                            │
                                                            ▼
                                                       Job history
```

**Waiting, codes, quote, payment and rating share one address.** Each looks like its own page, but the job's state decides which one appears. Refreshing, pressing Back or opening an old link therefore always shows the correct step, and nobody can skip to payment.

### Request pages

A progress bar shows the four steps. Back never loses what was entered, and the text survives a page refresh.

**1. Home**
- Main button "Find an electrician" and the problem icons. Tapping an icon opens the problem page with it selected.
- Three-step explanation, trust points (verified identity, price approved first, visit codes) and a safety link.
- If the customer has an active job, a bar at the top leads back to it.

**2. Problem selection**
- Large cards: fan, light/switch, wiring, short circuit, no power, other.
- Description box: optional, but required for "other". Optional photo.
- Short circuit, sparks or burning shows the safety message.

**3. Location selection**
- **Add my location** button: asks for permission, then puts a pin on the map. The customer can drag it.
- **Manual entry:** area, address and landmark. Area and address are required even with GPS, because a pin alone doesn't identify a house.
- The customer can also place the pin by tapping the map. The pin is optional in Phase 1 and required in Phase 2.
- If permission is denied or GPS fails, show a clear message and keep manual entry available.

**4. Find an electrician**
- One card: photo, name, verified badge, rating, completed jobs, experience, visit fee and usual price range.
- Marked "Sample data". No distance is shown, because none is calculated.
- Buttons: **View profile** and **Request this electrician**.
- The page displays a list, so more electricians appear in Phase 2 without a redesign.

**5. Service request**
- Summary of problem, location and electrician, each with an Edit link.
- Phone number, visit fee and the note "waived if you accept the quote".
- **Send request.** If not logged in, the customer logs in or registers, then returns here with everything kept.

### Account pages

- **Register:** name, email, phone, password. Then the email code.
- **Email code:** 6 digits, resend button with a short wait, and a link to correct the email.
- **Login:** the same message for a wrong email or password. An unverified user goes to the code page.
- **Forgot password:** email, code, new password.
- **Profile:** edit name and phone, demo phone verification, change password, log out.

After login, the customer always returns to the page they came from.

### Job screens

A timeline at the top shows: Requested, Accepted, Arrived, Working, Payment, Done.

| Screen | Job state | Customer sees | Moves on when |
|---|---|---|---|
| **Waiting** | `searching` | Countdown, request summary, "Keep this page open", Cancel | Electrician accepts |
| **On the way** | `accepted` | Electrician's profile, call button, **start code**, Cancel | Electrician enters the start code |
| **Inspection** | `arrived`, no quote | "Your electrician is checking the problem" | Quote is sent |
| **Quote approval** | `arrived`, quote waiting | Labour, materials, note, total; Approve or Reject | Customer decides |
| **Working** | `in_progress` | Approved price, **finish code** with a warning to check the work first | Electrician enters the finish code |
| **Payment** | `awaiting_payment` | Bill, cash/bKash/Nagad choice, electrician's number, "Waiting for confirmation" | Electrician confirms payment |
| **Receipt and rating** | `completed` | Receipt and the rating form | Customer rates or skips |
| **No response** | `expired` | "The electrician did not respond" and Try again | New request with the same details |
| **Cancelled** | `cancelled` | Reason and Request again | New request with the same details |

If the quote is rejected, the customer can wait for a new one or end the visit and pay only the visit fee. If extra work is quoted during `in_progress`, the quote approval screen appears again.

### Payment screen

- No real money moves in Phase 1, and the page says so.
- For cash, show "Pay the electrician directly". For bKash or Nagad, show the number and the amount.
- **The sample number must be clearly fake**, such as `01XXXXXXXXX`, so nobody sends money to a stranger.
- If only the visit fee is due, the bill shows just that.

### Rating and review

- 1 to 5 stars (required), quick tags and a comment (optional).
- Can be skipped and done later from job history, within 14 days. One review per job.
- The new review and average appear on the electrician's profile.
- Reviews that come with the sample electrician are marked as sample data.

### Job history

- Active job first, then past jobs with date, problem, electrician, amount and status.
- Filters: All, Completed, Cancelled.
- Each opens its details: timeline, receipt, review, **Rate now** if not rated, and **Book again**.
- With no jobs yet, show a short message and the "Find an electrician" button.

### Design rules

- Design for phones first, then adapt for computers.
- One main action per screen, in a large button at the bottom.
- An icon and a word together; short, simple sentences.
- Status is never shown by colour alone.
- Codes in very large digits, easy to read aloud.
- Every page has loading, empty and error states. Failed actions offer "Try again".
- Every form works with a keyboard and has visible labels.

### Phase 1 changes to the main plan

- `POST /jobs` always uses `direct` mode with the sample electrician. No search runs.
- `GET /electricians/nearby` returns the sample electrician without a distance. Phase 2 changes the inside, not the address.
- `jobs.location` may be empty.
- The waiting time is 5 minutes instead of 60 seconds, so a request doesn't expire in the middle of a presentation.

### Phase 1 build order

- [ ] 1. Project setup, database, sample electrician
- [ ] 2. Accounts: register, email code, login, forgot password, profile
- [ ] 3. Home and help pages
- [ ] 4. Request pages, including "Add my location"
- [ ] 5. Job page: waiting, codes, quote, working; and the demo page
- [ ] 6. Payment, receipt, rating
- [ ] 7. Job history and electrician profile
- [ ] 8. Testing on phones, visual polish, rehearsal

*Done when a new user can register, complete a job, review it and find it in their history, without anyone touching the database.*

If time remains, add nearby search using 10 to 15 sample electricians with made-up positions.

### Demo for the first defence

1. Open the customer website in one window and `/demo` in another browser.
2. Choose a problem, tap "Add my location" and send the request.
3. Accept it from the demo page. The customer screen changes by itself.
4. Enter the start code, send a quote and approve it.
5. Enter the finish code, confirm payment and leave a review.
6. Show the job in history and the review on the electrician's profile.

Browser GPS works only over HTTPS or on `localhost`. One laptop is enough for the demo; using a phone as the customer needs the site hosted with HTTPS. Keep a backup video.
