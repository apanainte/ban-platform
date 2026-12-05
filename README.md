# BAN members platform (MVP)

A members platform for the BEST Alumni Network (BAN). BEST alumni apply on the website and pay a yearly membership through Stripe. An admin approves them. Only members with a paid, current membership can sign in. Members choose their mailing lists and join the WhatsApp community. Admins see who is a member, until when, and who is on which list.

**Agents working in this repo (Claude, Grok Bot, Gemini or any other) read [CLAUDE.md](CLAUDE.md) first.** It holds the git rules and the data rules.

Owner: Andrei Panainte. Time: about 2 hours a week, as a hobby. Status: MVP requirements written, no code yet (2026-12-05).

## The problem

Today BAN has no platform and no sign-in:

- Members are kept in a spreadsheet. Payments are copied into it by hand, some people appear twice, and the list has not been updated for about six months.
- The script that handles payments is broken and only reports who paid.
- Nobody gets an email after paying, so people don't know whether they are members.
- There is no GDPR process yet.
- The board spends its time on admin instead of events.

## What the current data looks like

The only real data seen so far is the 2026 reunion registration form, exported to a Google Sheet with two tabs. **The real data never enters this repo** (see CLAUDE.md). What follows is its structure, and the problems the platform has to solve.

### Tab 1: "Info collected" (the form export, 36 columns)

One row per registration, as the form tool exports it: submission and respondent IDs, a timestamp, the price breakdown (base price, membership fee and surcharge for participant 1 and 2, totals), the registrant (name, email, WhatsApp number, local BEST groups, BAN membership status), an optional second participant or guest, the package, extra hotel nights, free-text comments, the Stripe payment (amount, currency, payer name, payer email, dashboard link) and the confirmation email status.

The exact header is in [samples/registration-form-synthetic.csv](samples/registration-form-synthetic.csv), with made-up rows.

### Tab 2: "Clean participant list" (cleaned by hand, 7 columns)

`Full name`, `Preferred email`, `WhatsApp number`, `LBG(s)`, `WhatsApp invite` (In / Not invited), `Email sent` (Not sent), `Notes`. See [samples/clean-participant-list-synthetic.csv](samples/clean-participant-list-synthetic.csv).

### What the data shows (17 registrations, 23 September to 4 October 2026)

| Finding | What the platform needs |
|---|---|
| Membership status is **self-declared** ("I am already an active BAN member"): 13 said so, nobody checked, and one registrant wrote they weren't sure they were a member. | Membership comes from the platform's own records (paid until a date), never from what someone ticks. |
| Joining BAN is a **€10 add-on inside an event payment** (4 of 17 joined this way). Nothing records when that membership ends. | A membership is its own record: start date, end date, status, linked to the payment. |
| In **5 of 17 rows the payer email differs** from the registrant email, and payer names are spelled differently (initials, missing diacritics, capitals). | People are matched by a stable ID; a member can have several emails; never match on names. |
| Phone numbers come without `+` and were fixed by hand in tab 2. | Store phones in E.164 (`+34…`), normalised on input. |
| Local groups are free text (`Iasi`, `BEST Iasi`, trailing spaces, two cities in one cell). | A fixed list of local groups; several per person. |
| Every confirmation email is a **draft that was never sent**; in tab 2 every row is "Not sent". | A welcome email after approval, with its status tracked. |
| Diet and room wishes sit in free-text comments next to everything else. | Event data stays separate from member data (events come later). |
| The second-participant and guest columns are empty in all 17 rows. | Guests are out of scope for now. |

## MVP requirements

The MVP is built and shown on **synthetic data**, with **Stripe in test mode on Andrei's own Stripe account**, on free hosting. Nothing in it waits for anyone else.

### The one rule behind everything

**A person is an active member when their membership is approved, not suspended, and its end date is in the future.** "Expired" is never stored: it is computed from the end date on every request. So access ends by itself the moment the date passes, with no nightly job and no one having to click anything.

### Statuses

| Status | Meaning | Can sign in to the member area |
|---|---|---|
| `pending_payment` | Filled in the form, hasn't paid yet | No |
| `pending_approval` | Paid, waiting for an admin | No |
| `approved` | Approved by an admin; **active** while the end date is in the future, **expired** after | Only while active |
| `rejected` | An admin said no; the payment was refunded | No |
| `suspended` | Stopped by an admin; can be reactivated, never deleted | No |
| `cancelled` | The member deleted their account | No |

### Applicant: apply and pay

- **R1. Application form** (public page). Fields:
  - full name;
  - email;
  - WhatsApp number, stored in E.164;
  - local BEST group(s), chosen from the fixed list;
  - years in BEST (from–to);
  - an optional note for the admins ("anything that helps us confirm you're a BEST alumnus").
  - A consent checkbox in plain words: what we keep, why, and who sees it. There is no application without consent.
- **R2. Payment.** After the form, the applicant goes straight to Stripe Checkout: a yearly subscription of €10. The price is found by its lookup key `ban_yearly`, never by a hard-coded ID. The status stays `pending_payment` until the webhook confirms the payment; then it becomes `pending_approval`.
- **R3. After paying.** The applicant sees a page: "Thank you, an admin will check your application." The same text goes to the outbox (R22).
- **R4. Applying twice.** The same email never creates a second person. If the payment wasn't finished, the applicant goes back to Checkout. If the person already applied or is already a member, they get a page that says so.

### Admin: approve or reject

- **R5. Approval queue.** Admins see every `pending_approval` application with all its fields and the payment.
  - **Approve:** the status becomes `approved` and the end date is the end of the paid Stripe period. A welcome email goes to the outbox (R22).
  - **Reject** (with a reason): the Stripe subscription is cancelled, the payment is refunded (test mode), the status becomes `rejected`, and an email goes to the outbox.
  - Until there is an automatic check against BEST's member database (after the MVP), the admin checks by hand.
- **R6. Add or extend by hand.** For special cases, such as someone who paid outside Stripe, an admin can add a member or set their end date, with a required note.

### Sign-in: only for active members

- **R7. Sign-in** by email magic link; a member can use any of their emails. The member area checks the rule above on the server, on every request, in one shared function covered by tests. A member whose end date was yesterday is refused today.
- **R8. Not active.** Someone who signs in but isn't active sees only one page, which says why: waiting for payment, waiting for approval, expired on a given date, suspended, or rejected. An expired member gets a **Renew** button to Stripe Checkout; after the payment their end date moves one year on. Nothing else is visible to them.
- **R9. Admins.** The `admin` role is separate from membership. An admin always reaches the admin area. The first admin is created by the seed or by a command, never through the website.

### Member area

- **R10. Profile.** The member can:
  - edit their name, WhatsApp number, local groups and emails;
  - see their end date and their payments;
  - change their card or cancel their renewal in the Stripe Customer Portal (test mode).
- **R11. Mailing lists.** A page lists BAN's mailing lists (Google Groups; a table with name, group address and description, seeded with made-up lists). The member turns each list on or off. The MVP records the member's choice and does not call Google.
- **R12. WhatsApp community.** Only active members see the invite link. Clicking it records "invite opened" with the date. The link comes from an environment variable and is never in git; the demo uses a made-up one.
- **R13. My data (GDPR).** The member can:
  - download all their data as a JSON file;
  - turn off every mailing list with one click;
  - delete their account. This cancels the renewal and removes their personal data. Payment records stay for accounting, without name, email or phone.

### Renewal and expiry

- **R14. Yearly renewal** through the Stripe subscription. On `invoice.paid` the webhook moves the end date to the end of the new period. If the payment fails or the member cancels, the end date doesn't move, and access ends on that date by the rule above.
- **R15. Webhooks are safe to repeat.** The same Stripe event received twice changes nothing the second time. The handler verifies the Stripe signature and is tested locally with `stripe listen`.

### Admin area

- **R16. Dashboard.**
  - The number of members by state: active, pending approval, expired, suspended.
  - Who joined this month, and who left (expired, cancelled or suspended).
  - Who expires in the next 30 days.
- **R17. Members table.** One row per person. Sort by end date, filter by state, search by name or email. Each row shows:
  - name, emails, WhatsApp number, local groups;
  - state and end date;
  - the date and amount of the last payment;
  - each mailing list (wants it / is in the group);
  - WhatsApp (invite opened / in the community).
- **R18. Lists and WhatsApp to-do.** Membership of the Google Groups and of the WhatsApp community can't be read automatically in the MVP, so after adding or removing someone by hand an admin ticks "in the group" or "in the community". The platform shows two lists, for each mailing list and for WhatsApp:
  - **to add:** active members who want in and aren't in;
  - **to remove:** people who are in but are no longer active or no longer want it.

  Each list exports to CSV (emails for the groups, numbers for WhatsApp).
- **R19. Suspend and reactivate**, with a required reason. A suspended member can't sign in and appears under "to remove". Members are never deleted by an admin.
- **R20. Exports.** A CSV of active members (name, email, WhatsApp, local groups, end date).
- **R21. Audit.** Every admin action is recorded: who, what, on whom and when. Admins can see the record.

### Emails

- **R22. Outbox, not sending.** In the MVP every email is written to an `outbox` table, and admins see it in the admin area; nothing is really sent. The emails:
  - application received;
  - welcome: how to sign in, what membership gives, the mailing lists, the WhatsApp community, and a LinkedIn link left as a placeholder;
  - rejected, with the reason;
  - renewed;
  - membership ended.

### Existing members

- **R23. Import.** A script reads a CSV export and creates people, emails, payments and memberships. It applies the findings table:
  - phones in E.164 and local groups from the fixed list;
  - a registrant and a payer with different emails are merged into one person when the payment row links them;
  - anything it can't decide is flagged instead of guessed.

  It prints a report of what it created, merged and flagged. Imported members sign in with their email: they don't apply or pay again until their end date. It works on [samples/registration-form-synthetic.csv](samples/registration-form-synthetic.csv) now; the header of the real members list will be added as a synthetic sample when it is known. The real export is only ever run locally by Andrei, from outside the repo.

### Decisions behind the MVP (2026-12-05)

- **Pay first, then approval.** This is how Andrei described the flow. The cost: a rejected applicant has to be refunded (R5). If the board prefers approval before payment, only R2, R3 and R5 change.
- **No guest level in the MVP.** Only active members sign in. A free guest level that invites people to upgrade can come later.
- **A Stripe subscription**, not a one-off payment, so renewals and failed cards follow from Stripe.
- **Lists and WhatsApp are recorded and reconciled by hand**, not synced. Syncing with Google Groups needs BAN's Google admin rights; WhatsApp has no API for this.

## Stack (proposed 2026-12-05; Andrei confirms before the first code)

- **Next.js** (App Router, TypeScript), hosted on **Vercel** (free plan, `*.vercel.app` address).
- **Supabase**: Postgres and Auth (magic link), project in the **EU (Frankfurt)** region. Row-level security on every table.
- **Stripe** in test mode: Checkout in subscription mode, the Customer Portal, a webhook.
- **Vitest** for tests.

### Data model

| Table | What it holds |
|---|---|
| `people` | One row per person: name, WhatsApp number (E.164), years in BEST, admin note |
| `emails` | Several per person, one primary; the sign-in identity |
| `memberships` | Status (see Statuses), start date, end date, source (`stripe`, `manual`, `import`), Stripe customer and subscription IDs |
| `payments` | Stripe IDs, amount, currency, date, refunded or not |
| `local_groups`, `person_local_groups` | The fixed list of local BEST groups, several per person |
| `roles` | Who is an admin |
| `consents` | What the person agreed to, the text version, when |
| `mailing_lists`, `list_subscriptions` | The lists; per person and list: wants it, is in the group, dates |
| `whatsapp` | Per person: invite opened (date), in the community (date, ticked by which admin) |
| `outbox` | Every email the platform would send: to, template, body, date |
| `audit_log` | Every admin action |
| `stripe_events` | IDs of processed webhook events, so a repeated event is ignored |

## Milestones

Each milestone is small enough for one or two sessions and ends with something that can be shown. Work them in order; every milestone lists the requirements it covers.

**M0. Project skeleton**
- Next.js app, Supabase client, `.env.example` with every variable name and no values, Vitest set up, one passing test.
- Done when: `npm run dev`, `npm test` and `npm run lint` all work on a fresh clone.

**M1. Data model and synthetic data**
- The tables above, with row-level security.
- A seed script that creates about 50 synthetic people with realistic mess: two emails for one person, phones without `+`, local groups spelled two ways. It covers every status, including an expired member, a suspended one and one who expires tomorrow. It also creates one admin, the made-up mailing lists and the local groups.
- The shared "is active" function, with tests for every row of the Statuses table and for the day the end date passes.
- Done when: one command resets the database and loads the seed, and the tests pass.

**M2. Apply and pay** (R1–R4, R14, R15)
- The application form, Stripe Checkout, the webhook, the outbox entry for "application received".
- Done when: a test-card payment turns a new applicant into `pending_approval`; applying twice with one email creates one person; a repeated webhook event changes nothing; a renewal payment moves the end date one year on.

**M3. Approval and the sign-in gate** (R5–R9, R22)
- The approval queue, approve and reject with refund, add or extend by hand, magic-link sign-in, the "not active" page with Renew, the outbox view for admins.
- Done when: an approved member signs in; the same member with yesterday's end date is refused and can renew; suspended, rejected and pending people see only their status page; the welcome email is in the outbox.

**M4. Member area** (R10–R13)
- Profile, mailing lists, the WhatsApp link, the Customer Portal, data download, account deletion.
- Done when: a member changes their lists and sees it saved; only active members see the WhatsApp link; after deletion, nothing personal of theirs is left except anonymous payments.

**M5. Admin area** (R16–R21)
- Dashboard, members table, the to-add and to-remove lists with ticks and CSV, suspend and reactivate, exports, audit view.
- Done when: an admin can answer "who is a member today, until when, and who must be added to or removed from each list and from WhatsApp?" from the admin area alone.

**M6. Import existing members** (R23)
- Done when: the importer runs on the synthetic sample and the tests cover every row of the findings table.

## After the MVP

- An automatic check against BEST's member database instead of approval by hand.
- Real emails: welcome, renewal reminder before the end date, a monthly digest to the board of who joined and who left.
- Syncing the Google Groups automatically.
- Inviting new BEST alumni to join as soon as they become alumni, only with their consent.
- A free guest level, events and event registration, a LinkedIn sync.
- Visual design and logo: the board has a mock-up. Until then the UI stays plain.
- Going live: BAN's Stripe account, domain and hosting.

## What needs other people (later)

| Needs | From | For |
|---|---|---|
| BAN's Stripe account (live keys, and an export of past payments) | the BAN president | going live, and cleaning up the real list |
| Where the BAN website and domain are hosted, and whether it can send email | the BAN president | going live, real emails |
| The header of the real members list | the BAN secretary | a synthetic sample for the importer (R23) |
| The permissions matrix (who may see what) | the BAN secretary | who becomes admin |
| Admin rights on BAN's Google Groups | the board | syncing mailing lists |
| Whether BEST's member database has an API or an export | someone technical at BEST | the automatic membership check |
| Who in BAN is responsible for GDPR | the board | consent texts, data retention |
