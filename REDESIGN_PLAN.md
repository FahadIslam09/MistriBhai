# MistriBhai: Redesign Plan (Concept A, "Switchboard")

The customer website is built and works. This plan changes **how it looks**, on every page, to one design. It does not change what it does.

**Progress**

- [x] R1. Foundation: font, colours, shared components
- [x] R2. Page frame, home, help, not found
- [x] R3. Account pages and profile
- [ ] R4. Request pages and electrician profile
- [ ] R5. Job page in every state
- [ ] R6. Job history and demo page
- [ ] R7. Final consistency check

---

## 1. How to work

1. Do one step at a time, in order. Then stop and report: what changed, what you tested, and what doesn't work.
2. Follow sections A1, A5, A6 and A7 of `IMPLEMENTATION_PLAN.md`. Where it disagrees with this file about looks, this file wins.
3. Look at the reference files below before each step. **Compare your page with them side by side before you report it as done.**
4. Tick the step's box here and make one Git commit per step.
5. If something isn't covered here, build it from the shared components in section 5. Don't invent a new style. Say in your report what you had to decide.

### Reference files (`design/concept-a/`)

| File | Use it for |
|---|---|
| `components.html` | **The source of truth.** Every component and state, with exact colours, sizes and spacing in its CSS. Open it in a browser and read its code |
| `components-phone.png`, `components-computer.png` | The same sheet as pictures, at 360 px and 1280 px |
| `home-phone`, `home-computer` | Home page (`.html` and `.png`) |
| `start-code-phone` | Job page after an electrician accepts |
| `price-approval-phone` | Job page when a price is waiting |

These files are references only. Don't import them or serve them from the website. If a picture and `components.html` disagree, follow `components.html`.

### Don't change

- Pages and their addresses, API calls, form checks, job states, live updates, the sound, saved request drafts, and confirmation dialogs.
- Any Bangla text, except the changes in section 6.
- `apps/api`, `packages/shared` and the database.
- The `data-testid` names, field `id`s and visible field labels. The browser test uses them.
- The browser test itself. If it fails, fix the page.

---

## 2. The idea

The website looks like a clean electrical switchboard on a wall.

- The page background is the **wall** (grey-blue).
- Information sits on white **plates** with a thicker bottom edge.
- Things you choose are **switches**. An "on" switch turns green, its inner shade moves from bottom to top, and its small lamp lights up.
- Progress is a row of **breakers** that flip up one by one.
- There is **one solid green button** per task. Everything else is quieter.

Keep it calm: no gradients, no floating shadows, no decoration beyond the two screws on the problem plate. Movement is limited to a short press or switch change (150 ms or less), and none if the user's device asks for reduced motion.

---

## 3. Text and numbers (highest priority)

### Font

Use **Noto Sans Bengali** for everything, in weights 400, 500, 600 and 700, served from the website itself (`@fontsource/noto-sans-bengali`, free). Remove Hind Siliguri completely.

Reason: in Hind Siliguri, the digit ১ shrinks to a small filled blob in normal and semi-bold text, so ৳১৫০ is hard to read. In Noto Sans Bengali every digit is clear and equally wide.

### Sizes

| Text | Phone | Computer (1024 px and up) | Weight |
|---|---|---|---|
| Home headline | 27 px | 42 px | 700 |
| Page title | 26 px | 32 px | 700 |
| Section title | 20 px | 24 px | 700 |
| Item title | 18 px | 18 px | 700 |
| Normal text | 17 px | 18 px | 400 |
| Dates, hints, badges | 16 px | 16 px | 400 to 600 |

- **Nothing is smaller than 16 px.** The only exception is the ৳ sign.
- Line height: about 1.55 for normal text and 1.4 for titles. Less than 1.35 cuts off Bangla vowel signs.
- No letter spacing on Bangla text. No all-capitals. No light weights.

### Numbers

| Number | Size | Rules |
|---|---|---|
| Price in a list or switch | 18 px, 600 | Bangla digits |
| Visit fee on home | 23 px, 700 (28 px on computers) | |
| Price in a bill row | 28 px, 600 | Right-aligned, so digits line up |
| **Total** | **60 px, 700, green** | 42 px when the number has 6 or more digits. Moves to its own line if it doesn't fit |
| **Start and finish code** | **76 px, 700** | English digits, one per box |
| Demo phone code (6 digits) | 40 px, 700 | English digits, one per box |
| Code entry field | 36 px, 700 | English digits, wide spacing, one field |
| Countdown | 56 px, 700 | Bangla digits |
| Phone number | 18 px in a button, 20 px elsewhere, 600 | English digits, grouped 5 + 6 |

**The ৳ sign looks like the digit ৮.** In the price component, draw it at 0.72 of the number's size, weight 500, with a gap of 0.16em before the number.

**Price ranges use one ৳:** ৳ ২০০ – ৬০০, not ৳২০০–৳৬০০.

**Create every gap with CSS, never with a space character.** This applies to prices, codes and phone numbers. The page text must stay exactly `৳৮০০`, `4827` and `01712345678`. The browser test checks this, and copying a number must give a clean number.

**Prices inside a sentence** (timeline, help text, payment instructions) stay plain text, such as "ইলেকট্রিশিয়ান ৳৮০০ দাম পাঠিয়েছেন". Don't use the price component there.

---

## 4. Colours, shapes and layout

### Colours

Define these once and use only these names. Exact values are at the top of the CSS in `components.html`.

| Name | Value | Use |
|---|---|---|
| wall | `#DFE6E9` | Page background, header, footer |
| plate / plate-edge | `#FFFFFF` / `#BAC7CD` | Cards, their borders, divider lines |
| face / face-edge / face-shade | `#F4F7F8` / `#C3CED4` / `#DCE4E8` | Switches that are off, code boxes |
| ink / ink-soft | `#10202B` / `#40525E` | Main text / secondary text |
| green / green-hover / green-deep | `#0B5D4B` / `#094C3D` / `#063A2E` | Main button, links, totals, "on" |
| green-face / green-shade | `#D9EBE5` / `#B3D3C8` | "On" switches, good messages |
| red / red-deep / red-face | `#A3190F` / `#6B0F08` / `#FBE6E3` | Danger, errors, cancel |
| amber-ink / amber-face / amber-edge | `#5A3A00` / `#FFF0CC` / `#D9A441` | Warnings, sample data, payment due |
| star | `#B86E00` | Rating stars |
| lamp / lamp-off | `#E8461E` / `#C9D3D8` | Small lamp on switches only |
| field-edge / placeholder | `#6F828D` / `#5F717C` | Form field borders / example text |

Text contrast must be at least 4.5:1, or 3:1 from 24 px up. The listed pairs already pass. Never show a status by colour alone: always add a word, and an icon where the sheet has one.

### Shapes

- Plate: radius 16, border 1 px, bottom border 4 px.
- Buttons and messages: radius 12. Switches, fields and code boxes: radius 9. Badges: radius 8.
- Fully round shapes are only for lamps, screws and timeline dots. No pill badges or pill buttons.

### Layout

- Design at **360 px** first. Nothing may scroll sideways.
- Page side margin: 20 px on phones, 24 px on computers. Space between plates: 16 to 18 px.
- Use only three page widths: **1160 px** (header, home, footer), **720 px** (request, job, history, help, electrician profile, my profile, demo) and **480 px** (register, log in, verify email, forgot password, not found).
- The page title sits directly on the wall, above the first plate.
- Never put a plate inside a plate. Inside a plate, separate things with a line or space.
- Everything that can be tapped is at least 44 px high.

---

## 5. Shared components

Today the same button, card and message styles are copied into every page. **Replace them with one shared component for each item below.** Pages then only arrange components and never style their own buttons, cards, fields, badges, messages, prices or codes. You choose the file names and code structure.

| Component | Must cover | Replaces or updates |
|---|---|---|
| **Button** | Main, outline, quiet, danger, danger-main, disabled, busy. Works as a button or a link. 18 px text below 380 px width | All button and link-button styles |
| **Text link** | Underlined, green, 44 px high | All small links |
| **Plate** | Normal, "current" (green border), optional title | All cards |
| **Switch tile** | Icon, name, price, lamp; off, on, hover, keyboard focus, loading | Problem cards on home and problem page |
| **Small switch** | Off, on, on with warning (red) | Yes/no, payment method, history filter, review tags |
| **Field** | Text, password with "দেখুন", long text with counter, code entry, money with ৳, hint, error | `FormField` and every separate `textarea` |
| **Price** | List, fee, bill, total, long total, range | Every price outside a sentence |
| **Bill** | Rows plus total | Quote, extra quote, payment, receipt |
| **Code display** | 4 or 6 boxes. Screen readers hear the digits one by one | Start code, finish code, demo phone code |
| **Phone number** | Grouped 5 + 6 | Every phone number |
| **Breakers** | 6 for a job, 4 for a request, with "ধাপ ২ / ৬: …" below | `JobTimeline`, `RequestProgress` |
| **Badge** | Good, warning, bad, plain; the eight job states | `JobStateBadge`, verified, sample data, new, paid |
| **Message** | Good, warning, danger | Every coloured notice, success and error box |
| **Loading / error / empty** | Error always has "আবার চেষ্টা করুন" | Every page |
| **Electrician** | Photo, name, verified, rating, experience | List, profile, confirm, job page |
| **Stars** | Show a rating, pick a rating | Reviews and profile |
| **Dialog** | Danger and normal | `ConfirmDialog` |
| **Timeline** | Text and time | `JobEventsTimeline` |

**Details that are easy to miss**

- **Main button when busy** keeps its green colour and shows a turning icon with the busy text. **Disabled** is grey with dark text, not faded.
- **Breakers:** only the current step's name is visible. Give every breaker its name as hidden text for screen readers. Don't use `aria-label` for it, because the browser test finds form fields by label. On request pages, finished breakers stay links to their step, with a 44 px tap area.
- **Expired and cancelled jobs** show a red message instead of breakers.
- **Code entry** stays one field, not separate boxes, so pasting and the browser test keep working.
- **Dialog:** focus moves into it, stays inside, and returns to the button that opened it. Escape closes it. On phones, the confirm button is above "পেছনে যান". On computers they may sit side by side.
- **Keyboard focus** is a visible 3 px green outline on every control.

---

## 6. Text changes

Change only these. Keep all text in `i18n/bn.ts`.

| Where | New text |
|---|---|
| Home, line under the headline | ইলেকট্রিশিয়ান এসে দেখে দাম জানাবেন। আপনি রাজি হলে তবেই কাজ শুরু। |
| Home, problem title (its subtitle is no longer shown) | কী সমস্যা হয়েছে? |
| Home, step 1 | **সমস্যা ও ঠিকানা জানান**: সমস্যা বেছে নিয়ে আপনার ঠিকানা দিন। |
| Home, step 2 | **দাম দেখে অনুমোদন করুন**: আপনার অনুমোদন ছাড়া কাজ শুরু হয় না। |
| Home, step 3 | **কাজ বুঝে পেমেন্ট করুন**: শেষের কোড দিন, তারপর সরাসরি টাকা দিন। |
| Home, beside the visit fee | দাম অনুমোদন করলে লাগবে না |
| Problems without a price range | দেখার পর দাম |
| Job number, everywhere (no # sign) | কাজ নং ১০২৪, or নং ১০২৪ beside a label |
| Progress (new) | ধাপ ২ / ৬: |
| Progress name while a price is waiting (new) | আপনার অনুমোদনের অপেক্ষা |
| Start code hint | ইলেকট্রিশিয়ান বাসায় পৌঁছালে তাঁকে এই কোডটি বলুন। |
| Job page, cancel button | বাতিল করুন |
| Job page, end after inspection (followed by the fee) | শুধু ভিজিট ফি দিয়ে শেষ করুন |
| Bill, visit fee not charged | মওকুফ |
| Dialog, close button (screen readers) | বন্ধ করুন |

---

## 7. Steps

### R1. Foundation

**Build**
- The new font, the colour names and the base text styles. Remove the old font and old colour names.
- Every shared component in section 5.
- `favicon.svg`: green square with a white bolt, like the new logo.

The pages may look mixed until R6. They must still work.

**Done when**
- Each component matches `components.html` at 360 px and 1280 px.
- ১ is clear in ৳১৫০ and ৳১,৫০০ at every size.
- Type check, build and `pnpm test` pass.

### R2. Page frame, home, help, not found

**Header:** wall colour with a thin bottom line, still fixed at the top. Logo on the left. From 1024 px, all links are shown as text without icons and the current page has a green underline. Below 1024 px, show the menu button. The open menu is a plate with an icon and word per row.

**Footer:** on the wall with a line above it.

**Home, phone order**
1. Running job bar, if there is one
2. Headline and short text
3. Plate with six problem switches
4. Main button
5. Visit fee line
6. Three steps, with large green numbers, directly on the wall
7. "কেন নিশ্চিন্ত থাকবেন": one plate with three rows (icon, title, text)
8. Help link

**Home, computer:** headline, button and fee on the left; switch plate on the right; steps in three columns below. See `home-computer`.

On home, **all six switches are off**. The first one is on in the picture only to show the look. A switch turns on while pressed or hovered. Tapping it opens the problem page with that problem on.

**Help:** safety message first (red), then one plate per topic. Price list as rows with an icon, name and price range. "যাচাইকৃত" explanation as a warning message. Main button last.

**Not found:** large "৪০৪", short text, main button.

**Done when**
- Home matches the two pictures, apart from the switch note above.
- The header fits on one line at 1024 px, logged in and logged out, and the menu works at 360 px and 768 px.
- Loading, error and retry on home and help use the shared components.

### R3. Account pages and profile

- **Register, log in, verify email, forgot password:** title and short text on the wall, then one plate with the form and one main button. Other links go below the plate.
- **Verify email:** the code field is large. "নতুন কোড পাঠান" is a quiet button and shows the waiting seconds in Bangla digits.
- **Profile:** separate plates for account details, demo phone verification, password and log out. Save buttons for details and password are main buttons, "ফোন যাচাই করুন" is outline and log out is danger.
- **Demo phone code:** a warning message, then the code in six boxes.

**Done when** the pages match each other, every field error shows beside its field, and all forms work by keyboard.

### R4. Request pages and electrician profile

All four pages: four breakers, title, plate or plates, then "পেছনে যান" (quiet) and the main button. On phones the main button comes first.

- **Problem:** six switches (two columns, three from 640 px), the danger question as two small switches (yes is red), safety message, description, photo.
- **Address:** three fields, then the optional map plate. Show the map credit **"© OpenStreetMap"** on the map. It is switched off today, and the map data's licence requires it.
- **Electrician:** one plate per electrician, as in the sheet, section 10.
- **Confirm:** one plate each for problem, address, electrician, and contact with visit fee. Each of the first three has a "পরিবর্তন করুন" link. The running-job warning is a warning message with an outline button.
- **Electrician profile:** the electrician plate with its main button, skills as plain badges, and reviews in one plate separated by lines.

**Done when**
- A full request can be sent at 360 px without sideways scrolling.
- The chosen switch is clear without relying on colour: shade position, lamp and border all change.
- All data is still kept when the customer registers halfway through.

### R5. Job page

**Every state starts with:** problem name and job number in one row, the date, the live connection line (icon and words, 16 px), then the breakers. **Every state ends with:** a plate with the request details, then the timeline plate.

| State | Between them |
|---|---|
| Waiting | Plate with "বাকি সময়" and the countdown; the waiting message; cancel button |
| On the way | See `start-code-phone`: electrician plate with one call button, start code plate, then "নতুন কোড" and "বাতিল করুন" side by side |
| Inspecting | Plate with icon, title and text; quiet button to end with only the visit fee |
| Price waiting | See `price-approval-phone`: bill with large total, note, visit fee line, approve, reject, end with visit fee |
| Working | If an extra price is waiting, it comes first in a "current" plate with approve and reject. Then the finish code plate **with its warning always visible**, "নতুন কোড", and the approved price |
| Payment | Bill; three small switches for the payment method; plate with that method's instruction, number and amount; demo message; waiting message |
| Completed | Receipt, then the review form, or the saved review |
| Expired, cancelled | Red message, explanation, one main button to try again |

- A locked code shows the red message directly under the code boxes.
- The visit fee row says "মওকুফ" when a price was approved.
- **Show the total only once on the price screen.** The browser test expects exactly one.
- The five star buttons fill the row and are at least 56 px high.

**Done when**
- You have opened all eight states, plus price waiting, extra price waiting and locked code, at 360 px, and compared them with the sheet.
- Codes and totals can be read at arm's length on a phone.
- The page still changes by itself when the electrician acts on `/demo`.

### R6. Job history and demo page

- **History:** three small switches as the filter. One plate per job, as in the sheet. The running job is a "current" plate. If a job can be rated, "রেটিং দিন" is its main button. Otherwise all its buttons are quiet.
- **Demo page:** the same components, no special design. Code entry uses the large code field. The live total uses the bill size. The sample data badge stays visible.

**Done when** both pages use only shared components, and a full job can be done from both sides.

### R7. Final consistency check

**1. Search `apps/web/src`.** These must give no results:

| Search | Reason |
|---|---|
| `text-xs`, `text-sm`, any size under 16 px (except the ৳ rule) | Text too small. There are about 230 today |
| `Hind` | Old font |
| `slate-`, `emerald-`, `amber-` or `red-` followed by a number | Colours outside the list. There are about 80 today |
| Old colour names such as `--bg-canvas` and `--brand-tint` | Old design |
| Colour codes outside the one colour file (the map pin may keep the green value) | Colours outside the list |
| `rounded-full`, except lamps, screws and timeline dots | Old pill shapes |

**2. Look at every page** at 360, 768 and 1280 px, in every state. Check for:
- sideways scrolling, cut-off text, or a single word left alone on a button's second line
- long content: a two-line name, a long address, and a price of ৳১,০০০,০০০
- keyboard use and visible focus
- text enlarged to 200% in the browser

**3. Run** type check, build, `pnpm test` and `pnpm test:e2e`.

> **Warning:** `pnpm test:e2e` **deletes all demo data** and starts its own servers. Tell the user and wait for their OK before you run it. Stop the running website and API first, and run `pnpm build` first.

**4. Report** with a screenshot of every page at 360 px and 1280 px, saved in `design/result/`.

**Done when** all searches are empty, all tests pass without changing the test files, and every page clearly belongs to the same design.
