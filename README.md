# BAN members platform (demo)

A demo of a members platform for the BEST Alumni Network (BAN): registration for BEST alumni, login, a yearly membership paid through Stripe, and an admin view of who is a member, who paid and when each membership expires.

**Agents working in this repo (Claude, Grok Bot, Gemini or any other) read [CLAUDE.md](CLAUDE.md) first.** It holds the git rules and the data rules.

Owner: Andrei Panainte. Time: about 2 hours a week, as a hobby. Status: specification only, no code yet (2026-12-05).

## The problem

Today BAN has no platform and no sign-in:

- Members are kept in a spreadsheet. Payments are copied into it by hand, some people appear twice, and the list has not been updated for about six months.
- The script that handles payments is broken and only reports who paid.
- Nobody gets an email after paying.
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
| Every confirmation email is a **draft that was never sent**; in tab 2 every row is "Not sent". | A welcome email after payment, with its status tracked. |
| Diet and room wishes sit in free-text comments next to everything else. | Event data stays separate from member data (events come later). |
| The second-participant and guest columns are empty in all 17 rows. | Guests are out of scope for now. |

## Scope: what can be built now, without anyone else

Everything below can be built and shown without waiting for anyone: on **synthetic data**, with **Stripe in test mode on Andrei's own Stripe account**, on free hosting.

### Stack (proposed 2026-12-05; Andrei confirms before the first code)

- **Next.js** (App Router, TypeScript), hosted on **Vercel** (free plan, `*.vercel.app` address).
- **Supabase**: Postgres and Auth, project in the **EU (Frankfurt)** region.
- **Stripe** in test mode: Checkout for the yearly membership, a webhook to update memberships.
- **Vitest** for tests.

### Milestones

Each milestone is small enough for one or two sessions and ends with something that can be shown. Work them in order.

**M0. Project skeleton**
- Next.js app, Supabase client, `.env.example` with every variable name and no values, Vitest set up, one passing test.
- Done when: `npm run dev`, `npm test` and `npm run lint` all work on a fresh clone.

**M1. Data model and synthetic data**
- Tables: `people`, `emails` (several per person, one primary), `memberships` (start, end, status: active, expired, suspended), `payments` (Stripe IDs, amount, date), `local_groups` (a fixed list), `person_local_groups`, `roles` (guest, member, admin), `consents`.
- A seed script that creates about 50 synthetic people with realistic mess: two emails for one person, phones without `+`, local groups spelled two ways, an expired membership, a suspended member.
- Done when: one command resets the database and loads the seed.

**M2. Import and clean-up of a form export**
- A script that reads a CSV with the header of `samples/registration-form-synthetic.csv` and produces people, emails, payments and memberships.
- Normalises phones to E.164 and local groups to the fixed list; merges a registrant and a payer with different emails into one person when the payment row links them; flags what it cannot decide instead of guessing.
- Prints a report: created, merged, flagged.
- Done when: it runs on the synthetic sample and the tests cover every row of the findings table above. The real export is only ever run locally by Andrei, from outside the repo.

**M3. Sign-up and login**
- Sign-up with email (magic link), a profile (name, emails, WhatsApp number, local groups), the three roles.
- A new account starts as **guest**. An admin approves it as a BEST alumnus by hand (an automatic check against BEST's systems comes later).
- Consent at sign-up: what we keep and why, in plain words. A member can unsubscribe, download their data and delete their account.
- Done when: a person can sign up, log in, be approved by an admin, and remove themselves.

**M4. Yearly membership with Stripe (test mode)**
- Stripe Checkout for €10 a year, the price found by its lookup key `ban_yearly`, never by a hard-coded ID.
- A webhook (tested locally with `stripe listen`) that creates the payment and extends the membership by one year.
- Done when: a test-card payment makes a guest a member until the right date, and a repeated webhook event changes nothing.

**M5. Admin view**
- Totals: members, active, expired, suspended; who paid and when; when each membership ends; contacts (email, WhatsApp); WhatsApp-invite and welcome-email status.
- Suspend a member instead of deleting.
- Export a CSV of active members' emails for the mailing lists.
- Done when: an admin can answer "who is a member today and until when?" in one screen.

**M6. Welcome email and monthly digest**
- After a payment: a welcome email (how to log in, what membership gives, how to join WhatsApp and LinkedIn). For the demo, emails go to an outbox table and are shown in the admin view; real sending comes later.
- A monthly digest for the board: who joined, who left, who expires next month.
- Done when: both are visible in the admin view for the synthetic data.

### Out of scope for the demo

- Real member data, the live Stripe account, BAN's domain and hosting.
- An automatic membership check against BEST's own member database.
- Events and event registration, guests, LinkedIn sync.
- Visual design and logo: the board has a mock-up; keep the UI plain.

## What needs other people (later)

| Needs | From | For |
|---|---|---|
| BAN's Stripe account (live keys, and an export of past payments) | the BAN president | going live, and cleaning up the real list |
| Where the BAN website and domain are hosted, and whether it can send email | the BAN president | going live, real welcome emails |
| The permissions matrix (who may see what) | the BAN secretary | admin roles beyond "admin" |
| Whether BEST's member database has an API or an export | someone technical at BEST | the automatic membership check |
| Who in BAN is responsible for GDPR | the board | consent texts, data retention |
