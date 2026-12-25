# MistriBhai: Implementation Plan

Instructions for the AI coding agent building this project.

This file says **what** to build and how it must behave. **How** to build it is your decision, except for the fixed choices in Part A.

**Parts**

- **Part A:** rules that apply to every step
- **Part B:** Phase 1, steps 1 to 8 (customer website, first defence)
- **Part C:** Phase 2, steps 9 to 17 (full system, final defence)
- **Part D:** Bangla wording

---

# Part A: Rules for every step

## A1. How to work

1. Do **one step at a time**, in order. Do only what that step asks.
2. Before coding, read Part A, Part D and the current step. Look at the existing code and reuse it.
3. After coding, run the tests and check every "Done when" item yourself.
4. Then stop and report: what was built, how to try it, what was tested, and anything that doesn't work. Never report something as working if you did not check it.
5. Tick the step's checkbox in this file and make one Git commit.
6. Don't add features that aren't listed. Suggest them in your report instead.
7. If an instruction is unclear, contradictory or impossible, ask before coding. For small technical details, choose the simplest option that works.
8. Don't break finished steps. Existing tests must keep passing.

**You decide:** libraries within the fixed stack, folder structure inside each app, component design, file names, database access method, exact endpoint addresses and visual styling.

**You don't decide:** the fixed stack, business rules, job states, amounts, security rules or scope.

## A2. The product

MistriBhai helps people in Bangladesh find a verified electrician. A customer describes a problem and shares a location. An electrician accepts, visits, inspects and sends a price. Work starts only after the customer approves the price. The customer pays the electrician directly.

| Role | Uses |
|---|---|
| Customer | Website |
| Electrician | Phase 1: a simple demo page. Phase 2: Android app |
| Admin | `/admin` on the website (Phase 2) |

## A3. Fixed stack

| Part | Technology |
|---|---|
| Language | TypeScript |
| Website | React + Vite, Tailwind CSS |
| API | Node.js + Express, with Zod checking all input |
| Database | PostgreSQL + PostGIS (Docker for local development) |
| Login | Better Auth, email and password |
| Live updates | Socket.IO |
| Maps | MapLibre with OpenFreeMap; the map address is a setting |
| Email | SMTP (Gmail) |
| Android app (Phase 2) | React Native with Expo |
| Push alerts (Phase 2) | Expo Push |

Use one repository: `apps/api`, `apps/web`, `apps/mobile` (Phase 2) and `packages/shared` for types, validation rules and job states used by more than one app.

Use one API server and one database. Don't add Redis, microservices, a message queue, or paid services.

## A4. Main system rules

1. **The server decides everything.** Prices, totals, states, codes and permissions are never trusted from the client.
2. **The database is the only source of truth.** Every change goes through the API.
3. **Live messages only say "this job changed".** The client then fetches the latest data. After a lost connection, it reconnects and fetches again.
4. **Deadlines are stored in the database** and checked by the server, so a restart never loses a running request.
5. **Repeating an action must be safe.** Pressing a button twice must not create two jobs, quotes, payments or reviews.
6. **Record every job change** with time, actor and type, to build the job's timeline.
7. **Database changes use migrations.** Never require manual database edits.

## A5. Language and text

- **All text that users see is in Bangla:** website, demo page, admin panel, Android app, emails and error messages.
- Code, comments, database names and commit messages are in English.
- Keep all Bangla text in one place per app, not spread through the code. Use Part D for the wording.
- Use short, simple, polite sentences ("আপনি" form).
- Show prices, dates and counts in Bangla digits.
- Show **codes and phone numbers in English digits**, because people type them.
- Number fields accept both Bangla and English digits.
- Use a clear Bangla font served from the website itself.
- Show money as whole taka, such as ৳৮০০. Show times in Bangladesh time.

## A6. Design

- Design for phones first (360 px wide), then adapt for computers.
- One main action per screen, as a large button.
- Use an icon together with a word. Don't show status by colour alone.
- Show codes in very large digits.
- Every page needs loading, empty and error states. A failed action shows a clear message and "আবার চেষ্টা করুন".
- Forms work by keyboard, have visible labels and show errors beside the field.
- Ask for confirmation before cancelling a job or rejecting a quote.

## A7. Security and privacy

- On every request, check login, role, and that the job belongs to this user. Hiding a button is not enough.
- Never send the start code or finish code to the electrician's side.
- Share phone numbers and the exact address only while a job is `accepted`, `arrived`, `in_progress` or `awaiting_payment`, and only with the two people on that job. Before acceptance, the electrician sees only the problem, note, photo and area.
- Limit repeated attempts at login, registration, codes, password reset, job requests and public endpoints.
- Uploaded files: JPG, PNG or WebP, up to 5 MB. Check the real file type, re-encode the image and remove hidden data such as GPS.
- Job photos can be opened only by the people on that job and the admin.
- Keep secrets in environment files that Git ignores. Provide an example file without real values.
- Don't write passwords, codes or full addresses to logs.

## A8. Values

Store the business values where they can be changed without editing code.

| Setting | Value |
|---|---|
| Visit fee | 150 tk |
| Commission (Phase 2) | 10% of labour |
| Phase 1 waiting time | 5 minutes |
| Email code | 6 digits, valid 10 minutes, 5 attempts, resend after 60 seconds |
| Demo phone code | 6 digits, valid 5 minutes, 5 attempts |
| Start and finish codes | 4 digits, 5 wrong attempts |
| Password | At least 8 characters |
| Phone number | Bangladeshi mobile: `01`, then a digit from 3 to 9, then 8 digits |
| Review period | 14 days after completion |

**Problem types and usual labour price range** (sample values):

| Problem | Range |
|---|---|
| Fan | 200 to 600 tk |
| Light or switch | 150 to 500 tk |
| Wiring | 500 to 3,000 tk |
| Short circuit | 300 to 1,500 tk |
| No power | 300 to 1,500 tk |
| Other | Decided after inspection |

## A9. Information to store

You design the tables. They must be able to hold:

| Item | Information |
|---|---|
| User | Name, email, email verified, phone, phone demo-verified, role, active or suspended |
| Electrician | Approval status, photo, skills, years of experience, payment number, rating total and count, sample or real |
| Problem type | Name, icon, price range, active or not |
| Job | Customer, electrician, problem, description, photo, area, address, landmark, map pin, state, outcome, deadline, codes, wrong attempts, visit fee, commission rate, final amount, cancel reason, times |
| Offer | Job, electrician, result, time sent |
| Quote | Job, labour, materials, note, status |
| Payment | Job, amount, method, who confirmed, time |
| Review | Job, stars, tags, comment, comment hidden, sample or real |
| Job event | Job, actor, type, details, time |

Copy the visit fee and commission rate onto the job when it is requested, so later changes don't affect it.

The database itself must prevent:

- More than one active job per customer (`searching`, `accepted`, `arrived`, `in_progress`)
- More than one active job per electrician (`accepted`, `arrived`, `in_progress`)
- More than one waiting quote per job
- More than one payment or review per job

## A10. Job states

| State | Meaning |
|---|---|
| `searching` | Waiting for an electrician to respond |
| `accepted` | Electrician is on the way |
| `arrived` | Electrician is inspecting; no price approved yet |
| `in_progress` | Price approved, work under way |
| `awaiting_payment` | Work finished, or the visit ended with only the visit fee due |
| `completed` | Payment confirmed |
| `expired` | Nobody accepted |
| `cancelled` | Cancelled |

**These are the only allowed changes. Refuse everything else.**

| Action | Who | From | To | Conditions and results |
|---|---|---|---|---|
| Request | Customer | none | `searching` | Email verified, account active, no other active job. Creates the offer and deadline |
| Accept | Offered electrician | `searching` | `accepted` | Before the deadline. Only one can succeed, even at the same moment. Creates the start code and emails the customer |
| Decline | Offered electrician | `searching` | `expired` | For a request to one specific electrician |
| Deadline passes | System | `searching` | `expired` | |
| Cancel | Customer | `searching`, `accepted` | `cancelled` | |
| Start code | Job's electrician | `accepted` | `arrived` | Code is correct |
| Send quote | Job's electrician | `arrived`, `in_progress` | no change | No quote waiting. Labour and materials are 0 or more, and the total is above 0 |
| Approve quote | Customer | `arrived` | `in_progress` | Creates the finish code |
| Approve extra quote | Customer | `in_progress` | no change | Adds to the bill |
| Reject quote | Customer | `arrived`, `in_progress` | no change | The electrician may send another |
| End visit | Customer or electrician | `arrived` | `awaiting_payment` | Outcome is "visit only". The bill is the visit fee. Any waiting quote is rejected |
| Finish code | Job's electrician | `in_progress` | `awaiting_payment` | Code is correct and no quote is waiting. The bill is the total of approved quotes; the visit fee is waived |
| Payment received | Job's electrician | `awaiting_payment` | `completed` | Records the method (cash, bKash or Nagad) and amount |
| Review | Customer | `completed` | no change | Once, within the review period |

**Codes:** after 5 wrong attempts, the code stops working. The customer must tap "নতুন কোড" to create another.

**Example bill:** labour 500 + materials 300 = 800 tk.

---

# Part B: Phase 1, customer website

**Goal:** a customer can complete the whole journey on a real website with a real database. One sample electrician is used.

**Not in Phase 1:** nearby search, distance, ranking, push alerts, live tracking, Android app, admin panel, commission, real SMS, online payment. Don't build them early.

## Page map

| Page | Address | Login |
|---|---|---|
| Home | `/` | No |
| Help, pricing and safety | `/help` | No |
| Problem | `/request/problem` | No |
| Location | `/request/location` | No |
| Find an electrician | `/request/electrician` | No |
| Service request | `/request/confirm` | Only to send |
| Electrician profile | `/electricians/:id` | No |
| Register, email code, login, forgot password | `/register`, `/verify-email`, `/login`, `/forgot-password` | No |
| Current job | `/jobs/:id` | Yes |
| Job history | `/jobs` | Yes |
| Profile | `/profile` | Yes |
| Demo electrician | `/demo` | Sample electrician only |
| Page not found | anything else | No |

## Step 1: Project setup

- [x] Done

**Build**
- The repository structure, Git, API, website, local database and migrations.
- A health check that confirms the API can reach the database.
- A basic page layout with a header, a mobile-friendly menu and the page-not-found page.
- A command that loads sample data. Running it twice must not create duplicates.
- A README explaining, for Windows, how to install, start, test and load sample data.

**Sample data**
- The problem types and settings from A8.
- One approved electrician: "রহিম উদ্দিন", 8 years of experience, all skills. Use an illustration, not a photo of a real person.
- A login for that electrician. Email and password come from the environment file.
- Five sample reviews with an average between 4 and 5. They are marked as sample data and don't need a job.
- The payment number is exactly `01XXXXXXXXX`. **Never use a number that could be real.**

**Done when**
- A new developer can start everything by following the README.
- The website shows Bangla text correctly and can reach the API.

## Step 2: Accounts

- [x] Done

**Build:** registration, email code, login, logout, forgot password and profile.

**Behaviour**
- Register with name, email, phone and password. Any email provider is accepted. New accounts are always customers.
- After registering, the user enters the emailed code. They can resend it or correct their email.
- An unverified user who logs in is sent to the code page.
- Login shows the same error for a wrong email and a wrong password.
- Forgot password: email, code, new password. It never reveals whether an email is registered.
- If no email account is configured in development, print the email in the API console.
- Login lasts 30 days on the same device.
- After login, the user returns to the page they came from.
- Profile: change name, phone and password, and log out.

**Demo phone verification**, in the profile
- "ফোন যাচাই করুন" creates a real code on the server. Instead of sending an SMS, the page displays the code with the demo message from Part D.
- The user enters it, the server checks it, and the profile shows "যাচাইকৃত (ডেমো)".
- Changing the phone number removes the verified mark.
- It is optional and nothing depends on it. Other users never see it.
- **It must never log anyone in or reset a password.** Don't use Better Auth's phone login feature. The code is visible on screen, so that would let anyone take over an account.
- Keep code delivery in one place, so real SMS can replace it later.

**Done when**
- A new user can register, verify, log out, log in and reset their password.
- Expired, wrong and overused codes are refused with clear messages.
- Nobody can register as an electrician or admin.

## Step 3: Home and help

- [x] Done

**Home**
- A clear headline, the main button "ইলেকট্রিশিয়ান খুঁজুন" and the six problem icons. Tapping an icon opens the problem page with it selected.
- How it works in three steps.
- Trust points: verified identity, price approved before work, start and finish codes.
- A bar linking to the active job, if there is one.
- **Don't invent statistics, customer comments or partner logos.**

**Help**
- How it works, how pricing and the visit fee work, what the codes are for, and electrical safety.
- Explain that "verified" means identity was checked, not electrical skill.

**Done when** both pages look right on a small phone and a computer, and every link works.

## Step 4: Request pages

- [x] Done

**General behaviour**
- Four steps with a progress bar: Problem, Location, Electrician, Confirm.
- Going back or refreshing keeps what was entered. The photo may be lost on refresh.
- Opening a later step without finishing earlier ones goes to the first unfinished step.

**Problem page**
- Choose one of the six problems.
- Ask: "স্পার্ক, পোড়া গন্ধ বা শক লাগার ঘটনা আছে?" If yes, or if short circuit is chosen, show the safety message.
- Description is required for "Other" and optional for the rest, up to 500 characters. One optional photo.

**Location page**
- Area and full address are required. Landmark is optional.
- "আমার লোকেশন যোগ করুন" asks for permission and places a pin on a map. The customer can drag the pin, or tap the map to place it.
- Don't fill in the address from GPS. The customer types it.
- The pin is optional in Phase 1.
- If permission is refused, GPS fails or takes too long, explain it and let the customer continue by typing.
- If the map fails to load, the page must still work.

**Find an electrician page**
- Show a list containing the sample electrician: picture, name, verified badge, rating, review count, experience, visit fee and usual price range for the chosen problem.
- Label it "নমুনা তথ্য". Show no distance, because none is calculated.
- Buttons: view profile, and request this electrician.

**Electrician profile page**
- The same information plus skills and reviews. Sample reviews are labelled.

**Service request page**
- Summary of problem, location and electrician, each with an edit link.
- The customer's phone number, the visit fee, and a note that it is waived if they approve a quote.
- The send button. If not logged in, go through login or registration, then return here with everything kept.
- If the customer already has an active job, explain this and link to it.
- After sending, open the new job's page.

**Done when**
- A new visitor can fill in everything, register on the way and send the request without retyping.
- The flow works with GPS allowed, refused and unavailable.

## Step 5: Job page and demo electrician page

- [x] Done

**Job page (`/jobs/:id`)**

One address shows a different screen for each state. A timeline at the top shows the progress. The screen changes by itself when the state changes.

| State | Screen |
|---|---|
| `searching` | Countdown, request summary, "keep this page open", cancel |
| `accepted` | Electrician's details and phone with a call button, large **start code**, cancel. Play a short sound when this state begins, if the browser allows |
| `arrived`, no quote | "The electrician is checking the problem", and an option to end the visit and pay only the visit fee |
| `arrived`, quote waiting | Labour, materials, note and total, with approve and reject. Show what happens to the visit fee |
| `in_progress` | Approved price, large **finish code**, and a warning to give it only after checking the work |
| `in_progress`, extra quote waiting | The extra quote, and the new total if approved |
| `expired` | Explanation and "try again" |
| `cancelled` | Explanation and "request again" |

"Try again" and "request again" open the service request page with the same details filled in. The photo may be added again.

When the job is accepted, email the customer a link to this page. If the email fails, the job must still be accepted.

**Demo electrician page (`/demo`)**
- Only the sample electrician can log in here.
- Shows incoming requests and the current job, with only the actions allowed in the current state: accept, decline, enter start code, send quote, enter finish code, and payment received with a method.
- Plain design. It updates live.
- It follows the same rules as a real electrician and has no special powers. The Android app will use the same API later.
- **The start and finish codes must not appear here or in the data sent to it.**
- The README explains that it needs a separate browser or private window.

**Tests required**
- Every allowed state change works, and a sample of forbidden ones is refused.
- Two accepts at the same moment: only one succeeds.
- An unanswered request expires, even if the server was restarted.
- A customer can't see or change another customer's job.
- Codes are never sent to the electrician.
- A code stops working after 5 wrong attempts.

**Done when** the customer's screen follows the demo page from request to finish code without a refresh, and refreshing always shows the correct screen.

## Step 6: Payment, receipt and review

- [x] Done

**Payment screen (`awaiting_payment`)**
- The bill: labour, materials and total, or only the visit fee.
- A choice of cash, bKash or Nagad, which only changes the instructions shown. For bKash and Nagad, show the electrician's number and the amount.
- A clear note that this is a demo and no real money moves.
- "Waiting for the electrician to confirm". Only the electrician can confirm payment.

**Receipt (`completed`)**
- Job number, date, electrician, problem, bill, method and amount.

**Review**
- 1 to 5 stars (required), tags and a comment of up to 500 characters (both optional). The customer can skip it.
- The electrician's average, review count and profile update immediately.
- Show the real average and count. Show "নতুন" below 3 reviews.

**Done when**
- The example bill shows ৳৮০০, and a visit-only job shows only the visit fee.
- Confirming payment twice creates one payment.
- A second review, a late review, and a review by another user are refused.

## Step 7: Job history

- [ ] Done

**Build**
- The active job first, then past jobs from newest to oldest, with date, problem, electrician, amount and status.
- Filters: all, completed, cancelled (which includes expired).
- Opening a job shows its details, timeline, receipt and review.
- "Rate now" for unrated jobs within the review period.
- "Book again" opens the service request page with the same details.
- A friendly empty state with the main button.

**Done when** jobs in every state appear correctly, and only the customer's own jobs are shown.

## Step 8: Phase 1 finish

- [ ] Done

**Build**
- Check every page at 360 px, tablet and computer widths. Fix layout, spacing and long Bangla text.
- Check loading, empty and error states with a slow network and with the API stopped.
- Check keyboard use, labels and colour contrast.
- Search for English text that users can see, and replace it.
- An automated browser test of the full journey, from a new visitor to a submitted review.
- A command that resets the demo to a clean state. It must refuse to run in production.
- A demo script in the README.

**Demo script**
1. Open the website in one browser and `/demo` in another.
2. Choose a problem, tap "Add my location", type the address and send the request.
3. Accept from the demo page. The customer's screen changes by itself.
4. Enter the start code, send the 500 + 300 quote and approve it.
5. Enter the finish code, confirm payment and leave a review.
6. Show the job in history and the review on the profile.

**Phase 1 is complete when** the demo script works twice in a row after a reset, and all tests pass.

---

# Part C: Phase 2, full system

**Start only when the user says so.** Phase 1 must keep working.

## Extra values for Phase 2

| Setting | Value |
|---|---|
| Search distances | 3, 6 and 12 km |
| Electricians alerted per search step | 5 |
| Time per search step | 45 seconds |
| Request to one electrician | 60 seconds |
| Location is old after | 2 hours |
| Electrician goes offline after | 12 hours without contact |
| Commission limit | 500 tk owed |

## Step 9: Nearby search and ranking

- [ ] Done

**Build**
- The map pin becomes required for new requests.
- Add 15 sample electricians with varied positions, skills, ratings and experience, spread over about 15 km around one city. Label them as sample data.
- The list shows electricians near the customer, best first, with approximate distance.

**Who appears:** approved, account active, online, has the skill, has no active job, and is within the search distance. Use a PostGIS spatial index.

**Position used:** each electrician has a base location and a latest position. Use the latest position, but go back to the base location when it is old.

**Ranking:** the total of four values, each between 0 and 1:

| Factor | Weight | Value |
|---|---|---|
| Distance | 50% | `1 - metres / 12000`, minimum 0 |
| Rating | 25% | `((sum of stars + 20) / (reviews + 5)) / 5` |
| Reliability | 15% | Average of `(answered + 4) / (answered + missed + 5)` and `(accepted - cancelled + 4) / (accepted + 5)` |
| Experience | 10% | `min(years, 10) / 10` |

Declining counts as answering.

**Privacy:** show distance rounded to 0.5 km. Never send exact positions to the website.

**Done when**
- Tests confirm the filters, distances and order using known positions.
- One 5-star review gives an adjusted rating of 4.17. Fifty reviews averaging 4.8 give 4.73.

## Step 10: Finding the fastest electrician

- [ ] Done

**The customer now has two choices**

1. **Find fastest** (main button): alert the best 5 within 3 km. After 45 seconds, alert the best 5 not yet alerted within 6 km. After 45 more, do the same within 12 km. After a final 45, the job expires.
2. **Request this electrician:** alert only that person for 60 seconds, then expire. Offer "Find fastest" with the same details.

**Behaviour**
- Earlier offers can be accepted until the search ends. The countdown shows that time.
- The first to accept wins. The others see that the job is taken.
- An offer unanswered after 45 seconds counts as missed, but can still be accepted while the search runs.
- In "Find fastest", a decline doesn't end the search.
- If nobody is nearby at one distance, move to the next immediately.
- The waiting page shows the search progress.
- Any sample electrician can use `/demo`, so two can compete.

**Done when**
- Ten simultaneous accepts produce exactly one winner.
- Restarting the server in the middle of a search doesn't stop it.

## Step 11: Android app start and push alerts

- [ ] Done

**This is the project's biggest technical risk, so do it before other app work.**

**Build**
- The Expo app for electricians: login, online switch, incoming job alert, accept and decline.
- Alerts arrive through both live connection and push. Never show the same job twice.
- The alert has a loud sound and shows the problem, area, distance, photo and countdown. Tapping it opens the job.
- The push expires when the search ends. An old alert opens a "job no longer available" screen.
- Update the position when the electrician goes online or opens the app. Don't track them while idle.
- On accept, send a fresh position. Refuse if it is more than 12 km from the customer, and explain why.
- Explain each permission in Bangla before asking for it.
- Guide the user through battery settings that can block alerts.
- Large buttons, clear icons and little text.

**Done when:** on at least two real budget phones, an alert arrives with the app in the background and the screen locked. Expo Go can't test push, so use a development build. Report exactly which phones and situations were tested.

## Step 12: Electrician signup and verification

- [ ] Done

**Electrician, in the app**
- Register, verify email, then add a profile photo, skills, experience, base location and bKash or Nagad number.
- Photos of both sides of the NID, and a selfie. The selfie must be taken with the app's camera, not chosen from the gallery.
- Statuses: under review, approved, rejected with a reason. A rejected electrician can correct and resubmit.
- Only approved electricians can go online.

**Admin, at `/admin`**
- Admin accounts are created only by a server command.
- A list of applications. Each shows the NID, selfie and details side by side, a "phone called" checkbox, approve, and reject with a reason.
- Email the electrician about the decision.

**Security:** NID photos and selfies are private. Only an admin can open them, every view is recorded, and they never have a public address.

**Done when** an electrician can apply, be rejected, resubmit, be approved and go online. Tests confirm that nobody except an admin can open the documents.

## Step 13: Full job in the app

- [ ] Done

**Build**
- Everything `/demo` does, designed for the app: job details, start code, quote, finish code and payment.
- Show the pin on a map, the address and landmark, a call button, and a "Navigate" button that opens Google Maps.
- Job history, ratings and profile.
- Actions sent on a weak connection are retried safely, and the app shows when it is offline.
- Closing and reopening the app returns to the current job.
- Keep `/demo` available only for sample electricians.

**Done when** a full job works between the website and a real phone over mobile data, including losing the connection in the middle.

## Step 14: Live tracking and problem cases

- [ ] Done

**Live tracking**
- From `accepted` to `arrived`, the customer sees the electrician's position and a rough arrival time, marked as approximate.
- It continues while the electrician uses Google Maps, and Android shows a notification while it runs.
- It stops completely on arrival or cancellation. Store only the latest position.
- If updates stop, show when the last one arrived.

**Problem cases**

| Case | Behaviour |
|---|---|
| Electrician cancels before arrival | The search restarts in "Find fastest" mode without them. Reliability drops |
| Customer's number is wrong | The electrician cancels with this reason and no penalty. The search stops and the admin is told |
| Electrician doesn't come | After 30 minutes, the customer can tap "not coming". Treat it as an electrician cancellation |
| Customer is absent | After 10 minutes within 200 m of the pin, the electrician can close the job as cancelled |
| Repeated customer cancellations | 3 in 30 days are shown to the admin |
| Work lasts over 24 hours | Shown to the admin |

When a search restarts, electricians alerted earlier can be alerted again, except those who declined or cancelled.

**Done when** each case has been tried and tested, and tracking has been checked on a real phone.

## Step 15: Commission and earnings

- [ ] Done

**Build**
- When a job completes, record a commission of 10% of approved **labour**, rounded to the nearest taka. Materials and visit fees have no commission.
- Completing the job and recording the commission must happen together or not at all, and only once per job.
- The app's earnings page shows today, this month, total, and commission owed.
- To pay, the electrician sends money to the platform's bKash number and enters the amount and transaction ID. Each ID can be used once. The amount owed changes only after an admin confirms.
- At 500 tk owed, the electrician goes offline after the current job and can't go online until they pay.
- If payment is not confirmed within 24 hours and there is no open payment complaint, complete the job automatically.
- Commission records are never edited or deleted. Corrections are new records with a reason.
- Update the payment screen: remove the demo note and show the electrician's real number.

**Done when**
- The 500 + 300 job gives 50 tk commission, leaving the electrician with 750 tk.
- Tests cover repeated confirmation, rounding, visit-only jobs, the limit and automatic completion.

## Step 16: Complaints and full admin panel

- [ ] Done

**Complaints**
- Either side can file one from a job: safety, overcharging, bad behaviour, unpaid bill, refused finish code, fault came back, or other.
- The person who filed it can see its status and the decision.
- "Fault came back" is available for 7 days after completion.

**Admin panel**

| Section | Contents |
|---|---|
| Overview | Active jobs, expired requests, open complaints, waiting applications, commission owed |
| Users | Search, history, suspend and restore with a reason |
| Jobs | Search, full timeline, cancel an unfinished job with a reason |
| Money | Confirm or reject commission payments, add corrections, list electricians with an unusually high share of materials |
| Complaints | Job history, decision, warning or suspension |
| Reviews | Hide or show a comment. The stars still count and can't be changed |
| Settings | Problem types, price ranges, visit fee, commission, search values |

- After 10 reviews, an adjusted rating below 3.5 is shown to the admin. Nobody is suspended automatically.
- A suspended user can't request or accept jobs. A job already in progress may finish.
- Record every admin action with who, what, when and why.

**Done when** each section works, and tests confirm that customers and electricians can't reach any admin data.

## Step 17: Launch

- [ ] Done

**Build**
- Website on Cloudflare Pages. API and database on the user's VPS with Docker, connected through Cloudflare Tunnel. The database must not be reachable from the internet.
- The website and API share one domain, such as `app.example.com` and `api.example.com`, so that login works.
- Automatic tests and deployment from GitHub.
- A nightly encrypted backup of the database and files, stored outside the VPS, with a tested restore guide.
- "Continue with Google" on the website and app. New Google users must still add a phone number.
- Account deletion, which also deletes NID photos. Keep job and money records without personal details.
- A privacy page in Bangla covering location, phone and NID data.
- An installable APK.
- A final check of access rules, attempt limits, uploads and secrets.

**Phase 2 is complete when**
- A real customer and electrician can finish a job over mobile data on the live system.
- A backup has been restored successfully.
- All tests pass and the README covers installation, deployment, backup and the demo.

---

# Part D: Bangla wording

Use these words everywhere, so the same thing always has the same name. Write other text in the same style.

| Meaning | Bangla |
|---|---|
| Find an electrician | ইলেকট্রিশিয়ান খুঁজুন |
| Fan problem | ফ্যানের সমস্যা |
| Light or switch | লাইট বা সুইচ |
| Wiring | ওয়্যারিং |
| Short circuit | শর্ট সার্কিট |
| No power | বিদ্যুৎ নেই |
| Other | অন্যান্য |
| Add my location | আমার লোকেশন যোগ করুন |
| Area / Address / Landmark | এলাকা / ঠিকানা / পরিচিত স্থান |
| Request this electrician | এই ইলেকট্রিশিয়ানকে ডাকুন |
| Send request | অনুরোধ পাঠান |
| Register / Log in / Log out | অ্যাকাউন্ট খুলুন / লগ ইন / লগ আউট |
| Verify email | ইমেইল যাচাই করুন |
| Forgot password? | পাসওয়ার্ড ভুলে গেছেন? |
| Verified | যাচাইকৃত |
| Sample data | নমুনা তথ্য |
| Visit fee | ভিজিট ফি |
| Labour / Materials / Total | মজুরি / মালামাল / মোট |
| Approve price / Reject price | দাম অনুমোদন করুন / দাম প্রত্যাখ্যান করুন |
| Start code / Finish code | শুরুর কোড / শেষের কোড |
| Cash | নগদ |
| My jobs | আমার কাজসমূহ |
| Give a rating | রেটিং দিন |
| On time / Polite / Fair price | সময়মতো এসেছেন / ভদ্র আচরণ / ন্যায্য দাম |
| Book again | আবার বুক করুন |
| Cancel | বাতিল করুন |
| Try again | আবার চেষ্টা করুন |

**States**

| State | Shown to the customer |
|---|---|
| `searching` | ইলেকট্রিশিয়ানের উত্তরের অপেক্ষায় |
| `accepted` | ইলেকট্রিশিয়ান আসছেন |
| `arrived` | সমস্যা পরীক্ষা করা হচ্ছে |
| `in_progress` | কাজ চলছে |
| `awaiting_payment` | পেমেন্ট বাকি |
| `completed` | কাজ সম্পন্ন |
| `expired` | সাড়া পাওয়া যায়নি |
| `cancelled` | বাতিল হয়েছে |

**Messages**

| Use | Bangla |
|---|---|
| Safety | আগে মেইন সুইচ বন্ধ করুন। আগুন বা বিপদ হলে ৯৯৯ নম্বরে কল করুন। |
| Waiting | পেজটি খোলা রাখুন। ইলেকট্রিশিয়ান সাড়া দিলে এখানেই জানতে পারবেন। |
| Visit fee note | দাম অনুমোদন করলে ভিজিট ফি লাগবে না। |
| Finish code warning | কাজ দেখে সন্তুষ্ট হলে তবেই এই কোড দিন। |
| Demo phone code | ডেমো মোড: এসএমএস চালু নেই। আপনার কোড: 482913 |
| Demo payment | এটি ডেমো। এখানে আসল টাকা লেনদেন হয় না। |
