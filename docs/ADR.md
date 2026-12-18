# BAN members platform: architecture decisions (ADR)

The decisions behind the platform, the MVP and production, each with the options weighed, the trade-offs and why. What the platform must do is in [PRD.md](PRD.md); a decision here points to its requirements by number and doesn't restate them. The stack, the environment variables and the data model as built are at the end, under "System reference".

## How decisions are recorded

- **One decision, one entry,** numbered ADR-001, ADR-002 and so on. Numbers are never reused.
- **Statuses:** Proposed (written for discussion), Accepted (Andrei agreed it), Superseded by ADR-n. An Accepted entry is not rewritten: a new decision gets a new entry, and the old one is marked "Superseded by ADR-n". Small corrections (a typo, a link) are fine.
- **Each entry:** status, date and who decided; context; the options; the decision; the trade-offs; what follows from it (consequences).
- **A pull request** that makes a new decision adds its entry; one that goes against an Accepted entry first proposes the entry that supersedes it.

## Index

| Number | Decision | Status | Requirements |
|---|---|---|---|
| ADR-001 | Approval first, then payment | Accepted | R4, R5 |
| ADR-002 | Only active members sign in; no guest level | Accepted | R7, R8 |
| ADR-003 | A Stripe subscription, not a one-off payment | Accepted | R5, R14 |
| ADR-004 | Expiry is computed from the end date; no grace period | Accepted | R7, R8 |
| ADR-005 | Mailing lists and WhatsApp reconciled by hand | Accepted | R11, R12, R18 |
| ADR-006 | The stack | Accepted | all |
| ADR-007 | Where the database runs, and which tests run where | Accepted | all |
| ADR-008 | Access control in the database | Accepted | all |
| ADR-009 | One "is active" rule, written twice and tested alike | Accepted | R7 |
| ADR-010 | People matched by a stable ID, never by name | Accepted | R1, R3, R23 |
| ADR-011 | Every email goes through the outbox | Accepted | R22 |
| ADR-012 | Stripe is the source of truth for payments | Accepted | R5, R14, R15 |
| ADR-013 | Magic link only; sign-in accounts never hold a real address | Accepted | R7, R9a |
| ADR-014 | Account deletion empties the person and keeps payments | Accepted | R13 |
| ADR-015 | The import takes only what the platform needs and contacts nobody | Accepted | R23 |
| ADR-016 | Names stored as first name and surname | Proposed | R26 |
| ADR-017 | Admin pages find a person by ID, not email | Proposed | R31 |
| ADR-018 | A new email is proved by our own link | Proposed | R33 |
| ADR-019 | Event images in Supabase Storage | Proposed | R34 |
| ADR-020 | Privacy enforced in the database | Proposed | R37, R38 |
| ADR-021 | Hosting and backups for production | Proposed | go-live |

## Accepted decisions

### ADR-001. Approval first, then payment

- **Status:** Accepted, Andrei, 2026-12-05.
- **Context:** today people pay first and BAN checks them afterwards (PRD, "BAN's membership admin files").
- **Options:** pay on applying and refund a rejection; approve first, then ask for the payment.
- **Decision:** nobody pays before an admin accepts them.
- **Trade-offs:** no refunds and no money from people who are not accepted; one more step and one more email before someone becomes a member, and some accepted people never pay.
- **Consequences:** the `accepted` status and the Pay page (R5); the dashboard counts accepted people who haven't paid (R16).

### ADR-002. Only active members sign in; no guest level

- **Status:** Accepted, Andrei, 2026-12-05.
- **Context:** the MVP has to make membership clear: paid and current, or not.
- **Options:** a free guest level that invites people to upgrade; members only.
- **Decision:** only active members reach the member area. Anyone else who signs in sees one page saying why (R8).
- **Trade-offs:** simple rules and nothing to leak to non-members; nothing for alumni who haven't paid. A guest level can come later.
- **Consequences:** every member page checks the rule on the server (ADR-009).

### ADR-003. A Stripe subscription, not a one-off payment

- **Status:** Accepted, Andrei, 2026-12-05.
- **Options:** a yearly one-off payment and a reminder; a yearly subscription.
- **Decision:** a Stripe subscription, so renewals and failed cards follow from Stripe.
- **Trade-offs:** renewals happen without the board; members who want to stop must cancel, through the Customer Portal (R10). Bank transfers stay possible as payments recorded by hand (R6).
- **Consequences:** the webhook (ADR-012) moves end dates; suspending and deleting cancel the subscription (R13, R19).

### ADR-004. Expiry is computed from the end date; no grace period

- **Status:** Accepted, Andrei, 2026-12-05.
- **Context:** today an expired member stays active for a week, is deactivated after three months and must then apply again, all by hand.
- **Options:** store "expired" and set it with a nightly job; compute it from the end date on every request. A grace period, or none.
- **Decision:** the rule in [PRD.md](PRD.md), "The one rule behind everything": active means status `member` and an end date in the future, and "expired" is never stored. No grace period: access ends on the end date, and an expired member can renew at any time without applying again.
- **Trade-offs:** no job to fail and nobody has to click anything; a member whose card fails loses access on that day. If the board wants a grace period, it is one setting added later; the board note recommends 30 days ([go-live-decisions.md](go-live-decisions.md), question 1), still undecided.
- **Consequences:** the rule lives in one SQL and one TypeScript function (ADR-009).

### ADR-005. Mailing lists and WhatsApp reconciled by hand

- **Status:** Accepted, Andrei, 2026-12-05.
- **Context:** syncing with Google Groups needs BAN's Google admin rights; WhatsApp has no API for this.
- **Options:** sync automatically; record what members want and let admins reconcile.
- **Decision:** the platform records each member's choice and what admins ticked, and shows the to-add and to-remove lists (R18).
- **Trade-offs:** works with no outside access; admins do the adding and removing by hand.
- **Consequences:** syncing Google Groups is after the MVP, once the board grants admin rights.

### ADR-006. The stack

- **Status:** Accepted, Andrei, 2026-12-05. Details under "System reference", "Stack".
- **Context:** a hobby project of about 2 hours a week, which the board can later take over.
- **Options considered:** a no-code form plus a spreadsheet (today's setup, which fails as described in the PRD); a custom app on free managed services.
- **Decision:** Next.js on Vercel, Supabase (Postgres and Auth) in Frankfurt, Stripe, Vitest, GitHub Actions.
- **Trade-offs:** free plans, EU data, little to run; Vercel's free plan is for non-commercial use and hosting for go-live is decided then (ADR-021). The stack is fixed: a new framework, database, service or heavy dependency needs Andrei's OK (AGENTS.md).

### ADR-007. Where the database runs, and which tests run where

- **Status:** Accepted, Andrei, 2026-12-05. Details under "Where the database runs".
- **Decision:** the Supabase local stack in Docker while building; a hosted Supabase project for the demo. CI runs lint, types, unit tests, the build and the secret scan, with no database and no secrets; database tests (`npm run test:db`) run on the local stack before a merge.
- **Trade-offs:** CI needs no secrets or services; database tests depend on someone running them locally, which the pull request must report.
- **Consequences:** a migration reaches the demo only with `npx supabase db push --remote` after the merge ([deploy.md](deploy.md)).

### ADR-008. Access control in the database

- **Status:** Accepted, 2026-12-05 (M1, M2, M3). Details under "Table privileges" and "Database functions".
- **Options:** check access only in the app; enforce it in Postgres as well.
- **Decision:** row-level security on every table; minimal table privileges; every write that touches several tables goes through one `security definer` function that checks the caller itself.
- **Trade-offs:** a bug in a page can't expose another member's row; more SQL to write and test, and a new write needs its policy and its grant.

### ADR-009. One "is active" rule, written twice and tested alike

- **Status:** Accepted, 2026-12-05 (M1).
- **Decision:** the rule of ADR-004 is a SQL function, used by row-level security, and a TypeScript function, used by the app, both tested against the same list of cases (every status, the day the end date passes, an end date exactly now).
- **Trade-offs:** two copies to keep identical, in exchange for one rule both in the database and on every request.

### ADR-010. People matched by a stable ID, never by name

- **Status:** Accepted, 2026-12-05.
- **Context:** in the registration data, payer emails and names differ from the registrant's in 5 of 17 rows; members have a personal and a @bestalumni.net address; phones come in many forms.
- **Decision:** a person has an internal ID and several emails, one primary, each personal or BAN; names are never used to match. Phones are stored in E.164. Local groups are matched by name or a known other spelling.
- **Trade-offs:** reliable matching; someone who applies with a new address becomes a new person until an admin sees it.

### ADR-011. Every email goes through the outbox

- **Status:** Accepted: the outbox, 2026-12-05; real sending, Andrei, 2026-12-09.
- **Decision:** every email is written to the `outbox` table first, which admins can read. When `SEND_EMAILS` is on and SMTP is set, the server sends it right after the action. Sign-in links are the exception (ADR-013).
- **Trade-offs:** a full record of what was sent and when; a failed send is not retried and never undoes the action. Reserved domains are never sent to, so synthetic people never get mail.

### ADR-012. Stripe is the source of truth for payments

- **Status:** Accepted, 2026-12-05 (M3), Stripe test mode until go-live.
- **Decision:** `invoice.paid` moves the end date; the person comes from the subscription's `person_id` metadata. The webhook checks the signature and makes every change, with the event's ID, in one database transaction, so a repeated event changes nothing.
- **Trade-offs:** renewals need no board action; subscriptions made outside our Checkout (such as BAN's existing ones) don't reach the right person until they are linked (R24, removed for now). Only `sk_test_` keys are accepted until go-live (AGENTS.md).

### ADR-013. Magic link only; sign-in accounts never hold a real address

- **Status:** Accepted, Andrei, 2026-12-09 (M7, R9a).
- **Context:** Supabase's own sign-in API answered differently for known and unknown addresses, so anyone could find out who is a member.
- **Options:** keep Supabase's mailer and accept the leak; give each email row its own Auth user at an internal address and send the link ourselves.
- **Decision:** the second. Each email row that signs in has an Auth user at `<emails.id>@users.invalid`; the server builds the link with `generateLink` and sends it by the app's SMTP, never through the outbox, at most one a minute and five an hour per address. The page answers the same, at once, for every address.
- **Trade-offs:** nothing reveals who is a member; more code of our own and a dependency on our SMTP for every sign-in. Signing in with LinkedIn, Facebook or Google would put real addresses on Auth users, so it needs a new decision first.

### ADR-014. Account deletion empties the person and keeps payments

- **Status:** Accepted, Andrei, 2026-12-06, amended 2026-12-07.
- **Decision:** deleting an account cancels its Stripe subscriptions first, then, in one transaction, empties the person row ("Deleted member"), deletes their emails, groups, consents, choices and Auth users, and keeps payments without personal data. What they are still in stays on "to remove" with one address or number, unlinked from the person (R13).
- **Trade-offs:** GDPR deletion and accounts that still add up; if Stripe fails nothing changes and the member tries again later.

### ADR-015. The import takes only what the platform needs and contacts nobody

- **Status:** Accepted, Andrei, 2026-12-09 (M6, R23).
- **Decision:** the import reads only the columns R23 names, skips rows it can't trust and reports why, can run again safely, writes only to the local stack in the MVP, and writes nothing to the outbox.
- **Trade-offs:** the board's sheet stays its archive and fixes come from the board (members-list-cleanup.md); the real import and how members are told are decided by the board at go-live.

## Proposed decisions (production)

### ADR-016. Names stored as first name and surname

- **Status:** Proposed, 2026-12-18, for R26.
- **Options:** keep one full name; add first name and surname next to it; replace it with the two.
- **Proposal:** replace it with the two; the full name is computed for display.
- **Trade-offs:** sorting by surname and greeting by first name; existing names are split by a rule (last word = surname) that will be wrong for some, so admins correct them. One source of truth, unlike keeping both.

### ADR-017. Admin pages find a person by ID, not email

- **Status:** Proposed, 2026-12-18, for R31.
- **Options:** `/admin/people?email=…` as today; `/admin/members/<id>`.
- **Proposal:** the ID. An email in a URL ends up in browser history and server logs; an ID tells nothing on its own.

### ADR-018. A new email is proved by our own link

- **Status:** Proposed, 2026-12-18, for R33.
- **Options:** Supabase Auth's change-of-email flow; our own one-use token, stored hashed, sent by our SMTP.
- **Proposal:** our own token. Supabase's flow puts the real address on the Auth user, which ADR-013 rules out.
- **Trade-offs:** consistent with sign-in; one more table and flow of our own to test.

### ADR-019. Event images in Supabase Storage

- **Status:** Proposed, 2026-12-18, for R34.
- **Options:** Supabase Storage; a link to an image hosted elsewhere.
- **Proposal:** Supabase Storage, with a size limit and image types only. It is in the fixed stack and free up to 1 GB; links elsewhere break and can track who opens the page.

### ADR-020. Privacy enforced in the database

- **Status:** Proposed, 2026-12-18, for R37 and R38.
- **Options:** pages choose what to show; a database function returns only the fields each member made visible.
- **Proposal:** the database function, as in ADR-008. A hidden number then never reaches another member's browser, whatever a page does.
- **Trade-offs:** a little more SQL; much smaller risk of a leak.

### ADR-021. Hosting and backups for production

- **Status:** Proposed to the board, 2026-12-09. The options and costs are in [go-live-decisions.md](go-live-decisions.md), questions 3 and 4; they are not repeated here.
- **Proposal, in short:** free hosting on BAN's Google Workspace at members.bestalumni.net, Supabase's free plan, and a nightly copy of the data on BAN's Google Drive; the paid database (about €280 a year) is the fallback. The code must run unchanged on either by configuration only.
- **Risk of the free database:** a Supabase Free project pauses after 7 days without activity, and stays down until someone restores it from the dashboard. The demo paused this way (noticed 2026-12-18). A members site can go a week unused, so production on Free needs a scheduled request that keeps it active (a small daily job), or the paid plan, which never pauses.
- When the board decides, this entry becomes Accepted or is superseded.

## System reference

What is built today, for anyone changing it. The decisions above explain why.

### Stack (confirmed by Andrei, 2026-12-05)

- **Next.js** (App Router, TypeScript), hosted on **Vercel** (free plan, `*.vercel.app` address). The free plan is for personal, non-commercial use: it fits the demo, and hosting for going live is decided then (ADR-021).
- **Supabase**: Postgres and Auth (magic link), project in the **EU (Frankfurt)** region. Row-level security on every table.
- **Stripe** in test mode: Checkout in subscription mode, the Customer Portal, a webhook.
- **Vitest** for tests.
- **GitHub Actions** for the checks on every pull request (free minutes of a private repo).

#### Where the database runs

- **While building (M1 onwards): the Supabase local stack** on Andrei's Mac. The Supabase CLI is an npm dev dependency (`npx supabase …`), and it runs in Docker. No Supabase account is needed for this.
- **For the online demo: a hosted Supabase project** on the free plan, in Frankfurt, set up in step D of the PRD's milestones. It sends sign-in emails through our own SMTP sender, not Supabase's built-in mail (see D).
- The CI checks stay as they are: no database and no services. Tests that need the database run locally (PRD, M1).
- **Sign-in emails while building** land in the local stack's mail catcher (Mailpit, `local_smtp` in `supabase/config.jsonc`, at `http://127.0.0.1:54324`), not in a real inbox. Nothing is really sent.

#### Environment variables

`.env.example` lists every name below with an empty value. The values live only in `.env.local` (gitignored) and in Vercel's settings, in the Production environment only (PRD, milestone D). For the local stack they come from `npx supabase status`. A secret is read only in server code and never gets a `NEXT_PUBLIC_` prefix.

| Name | What it holds | Secret | First read in |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project URL | No | M0 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The Supabase publishable key (`sb_publishable_…`). It replaces `NEXT_PUBLIC_SUPABASE_ANON_KEY` from M0. | No | M1 |
| `SUPABASE_SECRET_KEY` | The Supabase secret key (`sb_secret_…`). It bypasses row-level security, so only trusted server code uses it. | Yes | M2 |
| `NEXT_PUBLIC_SITE_URL` | The site's address (`http://127.0.0.1:3000` locally, the `vercel.app` address online). Required: every link in an email and every Stripe return page is built from it, never from the request's `Host` header, and the server fails if it is missing. | No | M2 |
| `STRIPE_SECRET_KEY` | Stripe test secret key (`sk_test_…`, never `sk_live_`) | Yes | M3 |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret (`whsec_…`) | Yes | M3 |
| `WHATSAPP_INVITE_URL` | The WhatsApp community invite link; a made-up one in the demo | Yes | M4 |
| `SEND_EMAILS` | `true` turns on real sending of outbox emails (R22); anything else keeps them in the outbox only | No | R22 |
| `SMTP_HOST`, `SMTP_PORT` | The SMTP server: `127.0.0.1` and `54325` for Mailpit locally, `smtp.gmail.com` and `587` on the demo | No | R22 |
| `SMTP_USER`, `SMTP_PASSWORD` | The SMTP login; empty for Mailpit. On the demo, the demo Gmail address and its app password | Yes (password) | R22 |
| `EMAIL_FROM` | The sender, such as `BAN members (test) <address>`. Gmail sends only from its own address | No | R22 |

The Stripe price is found by its lookup key, `ban_yearly`, written in the code: it is not a secret. `npm run stripe:setup` (reads `.env.local`) creates the product "BAN membership" and that yearly €10 price if they are missing, and since M4 the Customer Portal configuration the profile page opens: card update, cancel at the end of the period and invoice history on, plan changes off. It finds that configuration by its metadata (`ban: member_portal`), so it is safe to run twice. Every Stripe call, the setup included, refuses a key that doesn't start with `sk_test_`. The build needs no Stripe variables.

`npm run test:db` reads `.env.local` for the local stack's keys and `NEXT_PUBLIC_SITE_URL`; without that file every database test fails. They expect the data as `npm run db:reset` leaves it, on any later day too: run the reset again after using the local site by hand, because sign-ins and exports add rows the seed test counts.

#### Data model

| Table | What it holds |
|---|---|
| `people` | One row per person: member number (sequential, kept from BAN's list on import), name, WhatsApp number (E.164), LinkedIn URL, BEST Private Area link, BEST alumnus (yes or no), how they are connected (anyone may answer, R1), comments from the form, admin note, the Stripe customer ID (stored at the first Pay click) |
| `person_auth_users` | Which Supabase Auth user belongs to which person and which of their emails (`email_id`): one Auth user per email row, at an internal `@users.invalid` address (since M7, ADR-013) |
| `sign_in_link_sends` | When a sign-in link was sent to each email row, for the limit of one a minute and five an hour (since M7) |
| `applications` | The application: date, status, which admin reviewed it and when. The rejection reason is only in `audit_log`, which only admins read |
| `emails` | Several per person, one primary; the sign-in identity. Each has a kind: `personal` or `ban` (an @bestalumni.net address) |
| `memberships` | Status (PRD, "Statuses"), start date, end date, source (`stripe`, `manual`, `import`), Stripe customer and subscription IDs, a replaced subscription still to cancel in Stripe |
| `payments` | Method (`stripe`, `bank_transfer`, `manual`), amount (any, such as 9.79 or 20), currency, date, the Stripe invoice ID (required for `stripe`) or bank reference |
| `local_groups`, `person_local_groups` | Local BEST groups, with their other spellings, several per person. A typed name the platform does not know is added (R1) |
| `roles` | Who is an admin |
| `consents` | What the person agreed to, the text version, when |
| `mailing_lists`, `list_subscriptions` | The lists; per person and list: wants it, is in the group, dates |
| `whatsapp` | Per person: invite opened (date), in the community (date, ticked by which admin) |
| `pending_removals` | What a deleted account is still in (since M5): the mailing list (empty for the WhatsApp community) and the one email or number to remove. No link to the person. Admins read it; only the database functions write it |
| `outbox` | Every email the platform writes: to, template, subject, body, date, and its delivery (pending, sent, failed or skipped) with the time it was sent (R22) |
| `audit_log` | Every admin action |
| `stripe_events` | IDs of processed webhook events, so a repeated event is ignored |

**Table privileges (since M2).** `anon` may only read; row-level security decides which rows. `authenticated` gets only the writes a policy allows: in M2, update `applications` and insert into `outbox` and `audit_log`. A table created later gets only `select` for both. A migration that adds a policy for a new write also grants that write, or the write fails with "permission denied".

**Database functions (since M3).** A write that touches several tables goes through one `security definer` function. The admin ones (set the end date, record a payment, add a member, and since M5 suspend, reactivate and the three ticks) check `is_admin()` themselves and write `audit_log`; `authenticated` may call them. The ones only server code calls (`apply_stripe_event`, `clear_pending_subscription_cancel`, `link_auth_user`, `remember_stripe_customer`) are for the service role only. A new function revokes `execute` from `public` and `anon`, since Supabase grants it by default.
