# BAN members platform: architecture decisions (ADR)

The decisions behind the platform, MVP and production. The stack, the environment variables and the data model as built are at the end, under "System reference".

## Rules for this file

- **How and why, not what.** What the platform does is in [PRD.md](PRD.md). Neither repeats the other; they point to each other by number.
- **Short entries:** why, decision, trade-off. Numbers are never reused; an Accepted decision is not rewritten but superseded by a new one.

## Index

| Number | Decision | Status | Requirements |
|---|---|---|---|
| ADR-001 | Approval first, then payment | Accepted | R4, R5 |
| ADR-002 | Only active members sign in; no guest level | Accepted | R7, R8 |
| ADR-003 | A Stripe subscription, not a one-off payment | Accepted | R5, R14 |
| ADR-004 | Expiry is computed from the end date; no grace period | Accepted | R7, R8 |
| ADR-005 | Mailing lists and WhatsApp reconciled by hand | Accepted | R11, R12, R18 |
| ADR-006 | The stack | Accepted | all |
| ADR-007 | Where the database runs, and which checks run where | Accepted | all |
| ADR-008 | Access control in the database | Accepted | all |
| ADR-009 | One "is active" rule, written twice and tested alike | Accepted | R7 |
| ADR-010 | People matched by a stable ID, never by name | Accepted | R1, R3, R23 |
| ADR-011 | Every email goes through the outbox | Accepted | R22 |
| ADR-012 | Stripe is the source of truth for payments | Accepted | R5, R14, R15 |
| ADR-013 | Magic link only; sign-in accounts never hold a real address | Accepted; "magic link only" superseded by ADR-028 | R7, R9a |
| ADR-014 | Account deletion empties the person and keeps payments | Accepted | R13, R19 |
| ADR-015 | The import takes only what the platform needs and contacts nobody | Accepted | R23 |
| ADR-022 | A scheduled read keeps the demo database awake | Accepted | demo |
| ADR-024 | End-to-end tests run on demand only | Accepted | all |
| ADR-025 | The database keeps the last admin; admins are granted by a service-role function | Accepted | R9, R42 |
| ADR-026 | Dependabot keeps dependencies up to date | Accepted | all |
| ADR-030 | Claude Code enforces the rules that have no exceptions | Accepted | all |
| ADR-016 | Names stored as first name and surname | Accepted | R26 |
| ADR-017 | Admin pages find a person by ID, not email | Accepted | R31 |
| ADR-018 | A new email is proved by our own link | Accepted | R33 |
| ADR-027 | The board mock-up sets the visual design, in plain CSS | Accepted | all pages |
| ADR-028 | The sign-in code comes from the same Supabase call as the link | Accepted; supersedes part of ADR-013 | R7, R9a, R45 |
| ADR-029 | The application form is limited in the database, with no outside service | Accepted | R47 |
| ADR-019 | Event images in Supabase Storage | Proposed | R34 |
| ADR-020 | Privacy enforced in the database | Proposed | R37, R38 |
| ADR-021 | Hosting and backups for production | Proposed | go-live |
| ADR-023 | A daily database job deletes what is kept too long | Proposed | R41 |
| ADR-032 | Supabase stays for the database and sign-in; everything else on Google | Proposed | go-live, R48, R54, R55, R57 |
| ADR-033 | The test environment is a second copy on free plans | Proposed | R57 |

## Accepted decisions

### ADR-001. Approval first, then payment

Accepted, Andrei, 2026-12-05. For R4, R5.
- **Why:** today people pay first and BAN checks them afterwards, which can mean refunds.
- **Decision:** nobody pays before an admin accepts them.
- **Trade-off:** no refunds and no money from people not accepted; one more step, and some accepted people never pay.

### ADR-002. Only active members sign in; no guest level

Accepted, Andrei, 2026-12-05. For R7, R8.
- **Why:** the MVP has to make membership clear: paid and current, or not.
- **Decision:** members only; a free guest level can come later.
- **Trade-off:** simple rules and nothing to leak; nothing yet for alumni who haven't paid.

### ADR-003. A Stripe subscription, not a one-off payment

Accepted, Andrei, 2026-12-05. For R5, R14.
- **Why:** renewals and failed cards should follow without the board.
- **Decision:** a yearly Stripe subscription; bank transfers are recorded by hand (R6).
- **Trade-off:** renewals run themselves; members stop by cancelling in the Customer Portal.

### ADR-004. Expiry is computed from the end date; no grace period

Accepted, Andrei, 2026-12-05. For R7, R8.
- **Why:** today expiry is handled by hand, a week, then three months, then a new application.
- **Decision:** "expired" is never stored; it follows from the end date on every request ("The one rule" in the PRD). No grace period; an expired member renews any time without applying again.
- **Trade-off:** no nightly job to fail; access stops on the day a card fails. A grace period would be one setting; the board note recommends 30 days ([go-live-decisions.md](go-live-decisions.md), question 1), undecided.

### ADR-005. Mailing lists and WhatsApp reconciled by hand

Accepted, Andrei, 2026-12-05. For R11, R12, R18.
- **Why:** syncing Google Groups needs BAN's Google admin rights; WhatsApp has no API for it.
- **Decision:** the platform records choices and ticks; admins add and remove people by hand from the to-do lists.
- **Trade-off:** works with no outside access; manual work for admins until Groups are synced.

### ADR-006. The stack

Accepted, Andrei, 2026-12-05. Details under "System reference".
- **Why:** a hobby project of about 2 hours a week, which a future board can take over.
- **Decision:** Next.js on Vercel, Supabase (Postgres and Auth) in Frankfurt, Stripe, Vitest, GitHub Actions. Changing it needs Andrei's OK (AGENTS.md).
- **Vercel is for the demo only** (Andrei, 2026-12-18). Production moves to Google Cloud Run in BAN's Google Workspace; that move still has to be planned (ADR-021).
- **Trade-off:** free plans, EU data, little to run; hosting for go-live is open (ADR-021).

### ADR-007. Where the database runs, and which checks run where

Accepted, Andrei, 2026-12-05.
- **Decision:** the Supabase local stack in Docker while building, with a seed of about 50 synthetic people that reproduces the mess of BAN's files; a hosted Supabase project for the demo. GitHub Actions runs on every pull request, with no secrets and no services: lint, types, unit tests, the build, and a secret scan that fails on key material after `sk_live_`, `sk_test_`, `rk_live_`, `rk_test_`, `whsec_` or `sb_secret_`. Database tests (`npm run test:db`) run on the local stack before a merge.
- **Trade-off:** CI needs no secrets; database tests depend on someone running them locally, which the pull request reports. A migration reaches the demo only with `db push --remote` after the merge ([deploy.md](deploy.md)).

### ADR-008. Access control in the database

Accepted, 2026-12-05 (M1 to M3). Details under "Table privileges" and "Database functions".
- **Decision:** row-level security on every table; minimal table privileges; every write that touches several tables goes through one database function that checks the caller itself. Every admin page and action checks the admin role on the server, on every request; there is no test login, bypass or dev mode.
- **Trade-off:** a bug in a page can't expose another member's row; more SQL, and each new write needs its policy and grant.

### ADR-009. One "is active" rule, written twice and tested alike

Accepted, 2026-12-05 (M1). For R7.
- **Decision:** the rule is a SQL function (used by row-level security) and one shared TypeScript function (used by every page and action), both tested against the same cases: every status, the day the end date passes, an end date exactly now.
- **Trade-off:** two copies to keep identical, in exchange for the rule holding in the database and on every request.

### ADR-010. People matched by a stable ID, never by name

Accepted, 2026-12-05. For R1, R3, R23.
- **Why:** payer emails and names differ from the registrant's in 5 of 17 registrations; members have personal and @bestalumni.net addresses.
- **Decision:** a person has an internal ID and several emails (one primary, each personal or BAN); names never match anyone. Phones are stored in E.164; local groups are matched by name or a known other spelling.
- **Trade-off:** reliable matching; someone who applies with a new address is a new person until an admin notices.

### ADR-011. Every email goes through the outbox

Accepted: outbox 2026-12-05; real sending, Andrei, 2026-12-09. For R22.
- **Decision:** every email is a row in `outbox` first. When `SEND_EMAILS` is `true` and the `SMTP_*` settings are set, the server sends it by SMTP right after the action (Mailpit locally, the demo Gmail on the demo). Rows written before sending existed, rows pending for over an hour, and reserved domains (`example.com`, `.invalid`, `.test`) are skipped. Sign-in links are the exception (R9a).
- **Trade-off:** a full record of what was sent; no retries, so a failed send needs a person.

### ADR-012. Stripe is the source of truth for payments

Accepted, 2026-12-05 (M3). For R5, R14, R15.
- **Decision:**
  - The price is found by its lookup key `ban_yearly`, never a hard-coded ID. The first Pay click creates the Stripe customer and stores it on the person; a later click reopens an open Checkout session, or stops on a subscription that is `active`, `trialing` or `incomplete`. Who may reach Checkout is checked in the server action.
  - `invoice.paid` moves the end date; the person comes from the subscription's `person_id` metadata. A payment is identified by its invoice ID (API `2026-11-18` puts no payment intent on it). Member numbers come from `member_number_seq`.
  - The webhook checks the signature (400 if wrong) and makes every change, with the event's ID in `stripe_events`, in one transaction. Tests sign events locally with `generateTestHeaderString`.
  - Since R43, `invoice.payment_failed` for a renewal (`billing_reason` `subscription_cycle`) marks that invoice as retrying in `renewal_retries` while the invoice names a next attempt. The last try and `invoice.paid` mark the invoice stopped, `customer.subscription.deleted` that subscription only. Rows are marked, never deleted, so a failure Stripe delivers late (events come in any order) finds the stop and changes nothing; a failure for a paid invoice or a subscription that is not the current one changes nothing either. As a safety net the notice ignores a failure older than 30 days.
  - Test keys only (`sk_test_`) until go-live; every Stripe call refuses any other key.
- **Trade-off:** renewals need no board action; subscriptions made outside our Checkout, such as BAN's existing ones, don't reach the right person until they are linked (R24, deferred).

### ADR-013. Magic link only; sign-in accounts never hold a real address

Accepted, Andrei, 2026-12-09 (M7). For R7, R9a. "Magic link only" is superseded by ADR-028 (a code beside the link, 2026-12-19); the rest stands.
- **Why:** Supabase's own sign-in API answered differently for known and unknown addresses.
- **Decision:** each email row that signs in gets its own Supabase Auth user at `<emails.id>@users.invalid`, linked by `person_auth_users.email_id`. The server finds the person, creates the link with `auth.admin.generateLink` and sends it by the app's SMTP, after answering the page (`after()`), so timing shows nothing. Sends are counted in `sign_in_link_sends` for the limit. Supabase's mailer and magic-link template are not used.
- **Trade-off:** nothing reveals who is a member; more code of our own, and every sign-in depends on our SMTP. Sign-in with LinkedIn, Facebook or Google would put real addresses on Auth users, so it needs a new decision.

### ADR-014. Account deletion empties the person and keeps payments

Accepted, Andrei, 2026-12-06, amended 2026-12-07. For R13, R19.
- **Decision:** Stripe subscriptions are cancelled first, by the same code that suspension uses; the Stripe customer stays (Stripe keeps its invoices) and we forget its ID. Then one transaction empties the person row, deletes their data and their Auth users, and keeps payments without personal data.
- **Trade-off:** GDPR deletion and accounts that still add up; if Stripe fails, nothing changes and the member tries again later.

### ADR-015. The import takes only what the platform needs and contacts nobody

Accepted, Andrei, 2026-12-09 (M6). For R23.
- **Decision:** read only the columns R23 names, write one person at a time, all or nothing, only to the local stack until go-live, and nothing to the outbox.
- **Trade-off:** the board's sheet stays its archive and the fixes come from the board ([members-list-cleanup.md](members-list-cleanup.md)); the real import is the board's decision.

### ADR-022. A scheduled read keeps the demo database awake

Accepted, Andrei, 2026-12-18. Demo only.
- **Why:** the Supabase free plan pauses a project after 7 days without activity; the demo paused on 2026-12-18 and stayed down until restored by hand.
- **Decision:** a GitHub Actions workflow (`demo-keep-alive.yml`) reads one public row (a local group) every 3 days with the publishable key. It can also be run by hand.
- **Trade-off:** no cost and nothing to run, but GitHub turns scheduled workflows off after 60 days without a commit, and it keeps a demo awake that nobody may be using. Production is decided in ADR-021.

### ADR-024. End-to-end tests run on demand only

Accepted by the repo owner, 2026-12-18. For the manual cases in [test-cases.md](test-cases.md).
- **Why:** the manual cases took a person and the demo. The checks of ADR-007 stay what every pull request relies on.
- **Decision:** each manual case is a Playwright test in `e2e/`, run against the local stack: the app on 127.0.0.1, synthetic people on reserved domains, sign-in and add-email links read from Mailpit, other emails checked in the outbox. Sign-in is the real magic link, with no test login or bypass (ADR-008). They run only when the repo owner asks: `npm run test:e2e` locally, or the "End-to-end tests" workflow (`e2e.yml`) started by hand; it has no push, pull request or schedule trigger. The payment in MT-04 needs a Stripe test key (repository secret `STRIPE_TEST_SECRET_KEY`); without it that part is skipped. Stripe can't call 127.0.0.1, so the test delivers the real test invoice to the local webhook, signed with a secret made for the run.
- **Trade-off:** no browser run slows or blocks a pull request; a page can break unnoticed until someone runs them.

### ADR-025. The database keeps the last admin; admins are granted by a service-role function

Accepted, Andrei, 2026-12-19. For R9 and R42.
- **Why:** admins are only ever removed outside the app (SQL, or deleting a person), where checks in the app don't run. Recovery must work with database access alone, without the website or one person's account.
- **Options:** checks in the app only; a database trigger; a recovery page.
- **Decision:** a `before delete` trigger on `roles` (`keep_last_admin`) refuses removing the last `admin` row, cascades from deleting a person included; an advisory lock makes two deletes at once wait for each other, which holds under the default isolation level (read committed). `grant_admin(email)` is a `security definer` function that only `service_role` may execute; it adds the role and an `audit_log` row with no actor. `npm run admin:grant` calls it with the secret key; with SQL access, `select public.grant_admin(...)` does the same.
- **Trade-off:** no website path can add an admin, so adding one always takes someone with database access; `truncate` and dropping the table bypass the trigger, which only a database owner can do; the trigger keeps the role, not the ability to sign in (an admin whose emails are all removed keeps the role), which the command recovers.

### ADR-026. Dependabot keeps dependencies up to date

Accepted, Andrei, 2026-12-18. For all requirements.
- **Why:** nobody watches the npm packages and GitHub Actions for new versions or security fixes.
- **Decision:** GitHub's Dependabot (`.github/dependabot.yml`) opens update pull requests every Monday: npm minor and patch updates in one group, npm major updates in another, GitHub Actions in a third, with at most two npm and one Actions pull request open. Dependabot alerts and security updates are switched on in the repo settings. Its pull requests go through the same checks and are merged by Andrei like any other (AGENTS.md, Git).
- **Trade-off:** no cost and nothing to run, but someone has to review and merge the pull requests; a major update may need code changes on its own branch.

### ADR-030. Claude Code enforces the rules that have no exceptions

Accepted, Andrei, 2026-12-20. For all requirements.
- **Why:** AGENTS.md is read by the model, which follows it nearly always but not every time. Claude Code best practices put rules with no exceptions in settings the tool enforces.
- **Decision:** `.claude/settings.json` denies reading `.env`, `.env.local`, `.env.*.local` and `data/` (a `Read` rule also stops the Edit and Write tools there), and runs a `PreToolUse` hook (`scripts/claude-guard.ts`) that refuses a push to `main`, a force-push, deleting a remote branch, and an edit to a migration already on `main`. A session that needs `.env.local` for `npm run test:db` makes it with `npm run env:local`, which writes the local stack values from `supabase status` and leaves an existing file alone. Branch protection on `main` waits for the move to the BAN GitHub organisation.
- **Trade-off:** small, tested and free; it binds only Claude Code, so Grok, Cursor and Gemini still rely on AGENTS.md and the checks of ADR-007; a script that opens a file directly is not covered by a deny rule; a Bash edit of a merged migration (`sed -i`) and a push inside `bash -c` are not caught; if the hook itself crashes, Claude Code lets the call run.

## Production decisions

### ADR-016. Names stored as first name and surname

Accepted, 2026-12-18, with Phase 1 (Andrei). For R26.
- **Options:** keep one full name; add two fields next to it; replace it with the two.
- **Decision:** replace it with the two and compute the full name for display: one source of truth.
- **Trade-off:** sorting and greeting work; the one-time split is wrong for some names, so admins correct them.
- **Built as:** `first_name` and `surname` columns; `full_name` is a column the database generates from them, so the pages that only show a name did not change. A one-word name from before the split keeps an empty surname; new names need both.

### ADR-017. Admin pages find a person by ID, not email

Accepted, 2026-12-18, with Phase 1 (Andrei). For R31.
- **Decision:** `/admin/members/<id>` instead of a search by email in the URL, which lands in browser history and server logs.

### ADR-018. A new email is proved by our own link

Accepted, 2026-12-18, with Phase 1 (Andrei). For R33.
- **Options:** Supabase Auth's change-of-email flow; our own one-use token, stored hashed, sent by our SMTP.
- **Decision:** our own token: Supabase's flow puts the real address on the Auth user, which ADR-013 rules out.
- **Trade-off:** one more table and flow to test.
- **Built as:** `email_confirmations` keeps the waiting address with the sha-256 hash of a random token, for 24 hours. The link opens a page with a button, so a mail scanner that only opens links does not use it up. The page answers the same whether or not the address is free, and the link is sent after the answer, as for sign-in (ADR-013). At most 5 waiting links per member per day. Since the security review (2026-12-20), `member_request_email` is for the service role only: the server checks the session, makes the token and passes the person, so a member can never choose a token or see "taken".

### ADR-019. Event images in Supabase Storage

Proposed, 2026-12-18. For R34.
- **Proposal:** Supabase Storage, with a size limit and image types only: in the stack and free up to 1 GB. Links to images elsewhere break and can track readers.

### ADR-020. Privacy enforced in the database

Proposed, 2026-12-18. For R37, R38.
- **Proposal:** a database function returns only the fields each member made visible, as in ADR-008, so a hidden number never reaches another member's browser whatever a page does.
- **Trade-off:** a little more SQL; a much smaller risk of a leak.

### ADR-021. Hosting and backups for production

Proposed to the board, 2026-12-09. Options and costs: [go-live-decisions.md](go-live-decisions.md), questions 3 and 4.
- **Proposal:** free hosting on Google Cloud Run in BAN's Google Workspace at members.bestalumni.net (the steps are in [deploy.md](deploy.md), "Going live"), Supabase's free plan and a nightly copy of the data on BAN's Google Drive; the paid database (about €280 a year) is the fallback. The code runs on either by configuration only.
- **Update, 2026-12-23:** ADR-032 (proposed) keeps the free database only until real data goes in, then Supabase Pro.
- **Risk of the free database:** it pauses after 7 days without activity until someone restores it; the demo did (2026-12-18). Production on Free needs a small daily job that keeps it active, or the paid plan.

### ADR-023. A daily database job deletes what is kept too long

Proposed, 2026-12-18. For R41.
- **Options:** a daily job inside the database (Supabase's `pg_cron`); a scheduled GitHub Actions workflow calling a function, as in ADR-022; an admin button.
- **Proposal:** `pg_cron` runs one `security definer` function each night, which reuses the account deletion code (ADR-014) and the periods R41 sets. It needs no secret outside the database and runs wherever the database runs.
- **Trade-off:** `pg_cron` must be turned on in each Supabase project, and the job is tested only on the local stack; an admin button would forget to run.

### ADR-032. Supabase stays for the database and sign-in; everything else on Google

Proposed, 2026-12-23, after the stakeholders' call. For go-live, R48, R54, R55, R57. If accepted, it replaces the free-database part of ADR-021; the hosting part (Cloud Run) stays.
- **Why decide now:** whatever runs at go-live holds real members and payments afterwards, and every page built until then adds to what a later move rewrites. A move after go-live also means moving live data and payments. So the choice is made before go-live, not revisited after it.
- **Options:** (a) all on Google: Cloud Run, Cloud SQL and Google's sign-in service; (b) Cloud Run for hosting, Supabase for the database and sign-in, Google Workspace for accounts, email, Drive and groups.
- **Proposal:** (b). The live database stays on Supabase's free plan until real data goes in, then moves to the Pro plan; the upgrade takes minutes and changes no code. The test environment is a free Supabase project (ADR-033).
- **What Pro buys:** daily backups kept 7 days, no pausing after 7 days without use, and support. Free with our own nightly backup and a keep-awake job (ADR-021, ADR-022) also works at this size; the risk is that those homemade parts fail without anyone noticing while real data depends on them. The BAN treasurer chooses.
- **Why not (a):** the smallest Cloud SQL database costs about €110 a year with backups, about €170 less than Supabase Pro, but rewrites the sign-in (ADR-013, ADR-028) and the access rules, which use Supabase's sign-in in the database (ADR-008): the most security-sensitive code, before go-live. Google's sign-in service has no emailed code, which ADR-028 chose because email scanners open links. Sign in with Google (R55) works through Supabase, so it is no reason to move.
- **Costs, per year, at about 130 members paying €10:**

  | Part | Cost |
  |---|---|
  | Supabase Pro, live database with daily backups | about €280 ($25 a month, one project included) |
  | Supabase free project, test environment | €0 (pauses after 7 days unused; synthetic data only) |
  | Cloud Run, live and test | probably €0 within the free tier, but needs a billing account with a card |
  | Google Workspace for Nonprofits | €0, up to 2,000 users; suspended accounts may count (R48, PR 89) |
  | Stripe | 1.5% + €0.25 per European card payment: €0.40 per €10 fee, about €50 |

  A second Pro project for the test environment would add about $10 a month; it is not proposed, since the test environment holds no real data.
- **Trade-off:** two providers and two bills instead of one, and about €280 a year out of about €1,300 of fees. The database is standard PostgreSQL, so moving it later stays possible if the costs ever justify it. If the board makes a rule that all data must be with Google, (a) is the answer and this is reopened.

### ADR-033. The test environment is a second copy on free plans

Proposed, 2026-12-23. For R57.
- **Proposal:** a second Cloud Run service at its own address, for example test.members.bestalumni.net, built from `main`, with its own free Supabase project, BAN's Stripe test keys, the synthetic seed, and `SEND_EMAILS` limited to Mailpit or the team's test addresses. The live service is updated only after a change has been tried there.
- **The free project pauses** after 7 days without use. It is restored before a test round, or kept awake as the demo is (ADR-022).
- **It replaces the online demo** (ADR-022, [deploy.md](deploy.md)) once it runs: it reuses the demo's free Supabase project, and Vercel is no longer used. Until then the demo stays as it is.
- **Real data never goes in.** The test with real data is a rehearsal on the live platform before it opens (R57). That keeps one copy of the members' data to protect, not two.
- **Trade-off:** €0 and no real data at risk, but the test copy can lag behind the live one in size, and a paused project costs a few minutes before testing.

### ADR-027. The board mock-up sets the visual design, in plain CSS

Accepted, Andrei, 2026-12-19. For every page.
- **Why:** the board has a mock-up of the members area in BEST's colours ("BAN members area – redesign demo", by Marco, December 2026), and the plain pages of the MVP look unfinished to members and testers.
- **Decision:** the mock-up is the design reference: its colours, fonts, spacing, cards, buttons, status chips and page layout. It is rebuilt in our own pages, not copied: the mock-up is a simulated prototype. Styles live in plain CSS (`app/globals.css`), with no styling library. The fonts (Hanken Grotesk, Bricolage Grotesque) are served from our own site with `next/font`, so no visitor's browser calls Google. Text keeps readable contrast (WCAG AA). The BAN logo is used once the board provides the file. Where the mock-up differs from a requirement, the PRD wins until Andrei changes it; each difference Andrei decides is noted in the PRD next to the requirement it keeps.
- **Trade-off:** one look across the platform that the board recognises, at the cost of CSS to maintain and end-to-end tests to update when labels move; no component library means every component is written by hand.

### ADR-028. The sign-in code comes from the same Supabase call as the link

Accepted, Andrei, 2026-12-19. For R7, R9a, R45. Supersedes the "magic link only" part of ADR-013; the rest of ADR-013 stands: our own email, Auth users at `@users.invalid`, the send limits.
- **Why:** links break when they open in another browser or app, or when a mail scanner opens them first.
- **Decision:** `auth.admin.generateLink` already returns a one-time code (`email_otp`) beside the link; our own sign-in email (ADR-013) shows both. The page checks the code with Supabase's `verifyOtp` for the hidden `@users.invalid` address of that email row, found on the server, so the browser never sees it. Tries are counted per email row for the R45 limit, like the sends of R9a: one database function locks the email row, counts the tries since the latest sign-in email (and within 15 minutes) and reserves one before the code is checked, so requests sent at the same time cannot pass the limit together; a right code deletes its try. An unknown address has no row: it gets the same answer for every code and nothing about it is stored. The check answers after a fixed minimum time, so a known address, which waits for Supabase, is usually not slower than an unknown one; a check slower than that minimum still shows.
- **One token, so a button:** the code and the link's `hashed_token` are the same Supabase one-time token (the hash of the hidden address and the code), so whatever uses one uses the other. The link therefore opens a page with a "Sign in" button, and the token is checked only when the button posts the form, as for a new email (ADR-018). A GET of the link never calls `verifyOtp`.
- **Code length:** Supabase's `otp_length` setting, 6 in `supabase/config.jsonc` and set to 6 on the hosted projects (demo and production), so the code is always 6 digits.
- **Trade-off:** one more page, one more click on the link and a counter; no new service, and Auth users still hold no real address.

### ADR-029. The application form is limited in the database, with no outside service

Accepted, Andrei, 2026-12-20, from the security review. For R47.
- **Options:** a CAPTCHA service (Cloudflare Turnstile, hCaptcha); a rate-limit service (Upstash); our own counter in Postgres.
- **Decision:** our own counter, like the sign-in limits (ADR-013): `reserve_apply_try`, a service-role function, locks the table, counts the tries of the last hour for the connection and in all, and of the last day in all, and counts one before the form is saved. A hidden field catches simple scripts. The "already applied" email is skipped when the outbox already has one to that address from the last 24 hours.
- **The connection:** on Vercel, `x-real-ip`, which Vercel sets; elsewhere (Cloud Run), the last `x-forwarded-for` entry, the one the host adds. Only its sha-256 hash is stored, and rows are deleted after a day. If the host puts a load balancer in front, every visitor may share one key; the overall limit still holds.
- **Trade-off:** no new account, service or cookie banner, and it works the same on every host; but a spread-out attack from many connections can still fill the overall limits and block real applicants for up to a day. If that happens, add a CAPTCHA (needs Andrei's OK, AGENTS.md).

## System reference

What is built today, for anyone changing it. The decisions above explain why.

### Stack (confirmed by Andrei, 2026-12-05)

- **Next.js** (App Router, TypeScript), hosted on **Vercel** (free plan, `*.vercel.app` address). The free plan is for personal, non-commercial use: it fits the demo only. Production hosting: ADR-021.
- **Supabase**: Postgres and Auth (magic link), project in the **EU (Frankfurt)** region. Row-level security on every table.
- **Stripe** in test mode: Checkout in subscription mode, the Customer Portal, a webhook.
- **Vitest** for tests.
- **GitHub Actions** for the checks on every pull request (free minutes of a private repo).

#### Where the database runs

- **While building (M1 onwards): the Supabase local stack** on Andrei's Mac. The Supabase CLI is an npm dev dependency (`npx supabase …`), and it runs in Docker. No Supabase account is needed for this.
- **For the online demo: a hosted Supabase project** on the free plan, in Frankfurt, set up in step D ([deploy.md](deploy.md)). It sends sign-in emails through our own SMTP sender, not Supabase's built-in mail (see D).
- The CI checks stay as they are: no database and no services. Tests that need the database run locally (ADR-007).
- **Sign-in emails while building** land in the local stack's mail catcher (Mailpit, `local_smtp` in `supabase/config.jsonc`, at `http://127.0.0.1:54324`), not in a real inbox. Nothing is really sent.

#### Environment variables

`.env.example` lists every name below with an empty value. The values live only in `.env.local` (gitignored) and in Vercel's settings, in the Production environment only ([deploy.md](deploy.md)). For the local stack they come from `npx supabase status`. A secret is read only in server code and never gets a `NEXT_PUBLIC_` prefix.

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
| `people` | One row per person: member number (sequential, kept from BAN's list on import), first name and surname (ADR-016), city and country, birthday as day and month with no year (R27), WhatsApp number (E.164), LinkedIn URL, BEST Private Area link, BEST alumnus (yes or no), how they are connected (anyone may answer, R1), comments from the form, the Stripe customer ID (stored at the first Pay click). The unused admin note and the old login column were dropped on 2026-12-18 (R13); sign-ins are in `person_auth_users` |
| `person_auth_users` | Which Supabase Auth user belongs to which person and which of their emails (`email_id`): one Auth user per email row, at an internal `@users.invalid` address (since M7, ADR-013) |
| `email_confirmations` | An address a member asked to add, waiting for its link to be opened: the hash of the link token and when it expires (R33, ADR-018). Deleted when used or past its 24 hours |
| `sign_in_link_sends` | When a sign-in link was sent to each email row, for the limit of one a minute and five an hour (since M7) |
| `sign_in_code_tries` | When a sign-in code was typed for each email row and was wrong, for the limit of five (R45, ADR-028) |
| `apply_form_tries` | When the application form was sent, with the sha-256 hash of the connection, for the limits of R47 (ADR-029). Deleted after a day |
| `applications` | The application: date, status, which admin reviewed it and when. The rejection reason is only in `audit_log`, which only admins read |
| `emails` | Several per person, one primary; the sign-in identity. Each has a kind: `personal` or `ban` (an @bestalumni.net address) |
| `memberships` | Status (PRD, "Statuses"), start date, end date, source (`stripe`, `manual`, `import`), Stripe customer and subscription IDs, a replaced subscription still to cancel in Stripe |
| `payments` | Method (`stripe`, `bank_transfer`, `cash`, `waived`, `manual`), amount (any, such as 9.79 or 20; always 0 for `waived`), currency, date, the Stripe invoice ID (required for `stripe`) or bank reference (never for `cash` or `waived`, R44) |
| `local_groups`, `person_local_groups` | Local BEST groups, with their other spellings, several per person. A typed name the platform does not know is added (R1) |
| `roles` | Who is an admin; the last one can't be removed (ADR-025) |
| `consents` | What the person agreed to, the text version, when; for a person added by hand, the admin who recorded their consent (R28) |
| `mailing_lists`, `list_subscriptions` | The lists; per person and list: wants it, is in the group, dates |
| `whatsapp` | Per person: invite opened (date), in the community (date, ticked by which admin) |
| `pending_removals` | What a deleted account is still in (since M5): the mailing list (empty for the WhatsApp community) and the one email or number to remove. No link to the person. Admins read it; only the database functions write it |
| `outbox` | Every email the platform writes: to, template, subject, body, date, and its delivery (pending, sent, failed or skipped) with the time it was sent (R22) |
| `audit_log` | Every admin action |
| `stripe_events` | IDs of processed webhook events, so a repeated event is ignored |
| `posts` | Posts from the board: title, message, when, which admin (R46). Active members and admins read them; only `admin_publish_post` and `admin_delete_post` write them |
| `renewal_retries` | Failed renewal invoices while Stripe retries them, and when they stopped; an empty invoice marks an ended subscription (R43). The member reads their own; in the data download and removed with the account (R13) |

**Table privileges (since M2).** `anon` may only read; row-level security decides which rows. `authenticated` gets only the writes a policy allows: in M2, update `applications` and insert into `outbox` and `audit_log`. A table created later gets only `select` for both. A migration that adds a policy for a new write also grants that write, or the write fails with "permission denied".

**Database functions (since M3).** A write that touches several tables goes through one `security definer` function. The admin ones (set the end date, record a payment, add a member, and since M5 suspend, reactivate and the three ticks) check `is_admin()` themselves and write `audit_log`; `authenticated` may call them. The ones only server code calls (`apply_stripe_event`, `clear_pending_subscription_cancel`, `link_auth_user`, `remember_stripe_customer`, since R42 `grant_admin`, since R47 `reserve_apply_try`, and since the security review (R33) `member_request_email`) are for the service role only. A new function revokes `execute` from `public` and `anon`, since Supabase grants it by default.
