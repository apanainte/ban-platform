# Decisions before go-live

## Executive summary

**The board's main concern is keeping each member's status in line with their fees.** Handing accounts to a new board is already solved: BAN's Stripe is an organisation account with a master user, and BAN has a password manager. The platform exists for the fees concern: a Stripe payment sets the member's end date, a bank transfer is recorded by an admin, and the status follows the end date.

| | What | Where it stands |
|---|---|---|
| Done | The sign-in fix (decision 2, M7): nobody can find out from the platform whether an email belongs to a member | Merged and on the demo since 2026-12-09 |
| Next, for fees | Link the subscriptions members already pay in BAN's Stripe to the right person, so their renewals move their end date (README R23, "Known gap, for go-live") | To plan as the next milestone |
| Next, for fees | Bring in past payments from BAN's Stripe, so each imported member starts with the right end date | Needs a Stripe export from the president (README, "What needs other people") |
| Next, for fees | Clean up the members list with the secretary and the treasurer: members marked Active whose end date has passed, member numbers and emails used twice | Before any real import (README R23) |
| For the board, later | Decisions 1 and 3 to 8: accounts, statuses and access, consent, domain and sender, fee plans, backups, hosting | Proposals below, not part of the MVP. Of these, only the grace period in decision 3 ("active, fees due") touches fees |

Decisions 7 and 8 together would keep the platform at no cost: Supabase Free with our own backup, and the app on Google Cloud Run under BAN's Workspace.

## About this document

The MVP is complete. These are the decisions that are cheap now and expensive once real members use the platform. Each one keeps a later idea possible (see "What the later ideas need" below). Raised in a review on 2026-12-09 and gone through with Andrei the same day:

- **Decision 2, the sign-in fix, is done:** built as M7 (#46, #47), merged and on the demo since 2026-12-09.
- **Decisions 1 and 3 to 8 are proposals for the BAN board,** outside the MVP. Each one says what the MVP has now, what the board's own documents say where they say something, the proposal and the questions to ask. Nothing in them is agreed until the board says so; each agreed one is then built in its own pull request before go-live.

## The decisions

### 2. The sign-in fix comes before real members

**Decide:** build the fix in R9a (each Auth user gets an internal address, the server sends the link) before any real member signs in.

**Why now:** the fix changes how Auth users are created. Done before go-live it touches synthetic users only; done after, it means migrating every member's Auth user. Until then the public Auth API tells anyone whether an email belongs to a member, which is personal data.

**Status:** done. Agreed by Andrei on 2026-12-09, specified as M7 (#46), built and tested on the local stack (#47), and its migration pushed to the demo the same day. Every demo user signs in once more after the push.

## Proposals for the board

Not part of the MVP. Andrei takes these to the current BAN board; nothing here is agreed until the board says so.

### 1. BAN owns every account

**Decide:** the repo, the Stripe account, the Supabase project, the Vercel project and the domain belong to BAN, not to one person, with at least two admins each.

**Why now:** BAN is the data controller for its members, and one owner at about 2 hours a week is a single point of failure. The demo stays on Andrei's test accounts; go-live uses BAN's own.

**What BAN already has (confirmed with the board, 2026-12-09):** BAN's Stripe account is an organisation account. Board members reach it with their own `@bestalumni.net` addresses, and their access rights come from those addresses. It is handed to a new board through a master user, and BAN already keeps its credentials in a private, secure password manager. The board considers the Stripe handover solved, so it needs no new account and no new tool.

**Proposal:** the platform follows the same pattern for its other accounts, so one handover covers everything.

- **GitHub, Supabase and the app host** (decision 8) are reached with `@bestalumni.net` addresses and have a master user, whose credentials go into BAN's existing password manager, next to Stripe's. The repository moves to a free BAN organisation on GitHub.
- **Secrets the platform adds** (the Supabase service key, the SMTP password, the backup key from decision 7) go into the same password manager.
- **At a new board:** the new board members get access with their `@bestalumni.net` addresses, the people who left lose it, and any secret they saw is rotated.

**The board's main concern is not the handover but keeping each member's status in line with their fees.** That is what the platform is for: a Stripe payment sets the end date through the webhook, a bank transfer is recorded by an admin (R6), and the status follows the end date. Two points still matter for that:

- **The members who already pay through BAN's Stripe.** Each member made their own Stripe subscription, and those subscriptions carry no link to a person on the platform, so their renewals don't reach anyone yet (R23, "Known gap, for go-live"). Matching them is the first step before go-live: by the customer email, checked by an admin.
- **What happens between the end date and the payment:** see decision 3 (option 2, a grace period, "active, fees due").

### 3. Access is more than "active member or nothing"

**Decide:** model what a person may see as a level plus roles and groups, separate from the membership status. At go-live only `member` and `admin` need to exist.

**Why now:** the one rule ("status `member` and an end date in the future") is in the core, in one shared function. Observers or supporters (a board question still open), members-only spaces per community and community moderators all need more than one gate. Adding the structure now is a small change; adding it with thousands of members is a migration.

**What the platform has now:** much of the structure already exists. A `roles` table (only `admin` is allowed today), each person's local groups, and the one gate in `is_active_member`. Adding a role later means relaxing one constraint and changing that function, with no data migration, so this is not urgent. The missing piece is the board's decision on who may see what.

#### What the board's own documents define

The admin spreadsheet ("Members administration") and the application form, read for their definitions only:

- **The form** promises a member "a bestalumni.net email address, access to all online documents, members information" and a vote at the general assembly, and says their data "will be visible to other BAN members in the BAN directory". The platform has no directory yet (see decision 4).
- **The spreadsheet** has an old set of statuses and a proposed one, below. The secretary or other members of the executive board verify applications; disputed cases go to the advisory board, and only the general assembly rejects.
- **The statutes** (README, "What the current data looks like"): Active, Active (fees due), Suspended (did not pay), Excluded (by the general assembly), Resigned.

Nothing defines access levels beyond member and not member, or admin rights by board role.

#### Statuses: the spreadsheet compared with the MVP

| Spreadsheet (proposed) | What it means there | In the MVP today |
|---|---|---|
| Application in progress | Applied, being checked | `applied` |
| Verified | BEST membership proven **and** the fee paid | Split in two: `accepted` (proven, not paid), then `member` once paid |
| Active | Verified; gets a bestalumni.net Google account, the mailing list and Slack | `member` with an end date in the future. Lists and WhatsApp through the admin to-do list (R18). No Google account and no Slack |
| Active waiting for fee | Fee not checked or not paid yet; stays active until an admin acts | **Missing.** The day after the end date the member is expired and sees only Renew |
| Paused | Did not renew; the email account is deactivated, not deleted | Expired (computed from the date); can renew at any time; appears under "to remove" |
| Withdrawn | Withdrew the application, or cancelled the membership; data deleted when no longer needed | `cancelled`, when the member deletes their account (R13). No status for withdrawing an application |
| Rejected | Rejected by the general assembly after a dispute; data deleted when no longer needed | `rejected`, by one admin, with no dispute step. Data is kept |

The spreadsheet's old statuses also had **Disputed** (redundant, not verified, or no fee received), sent to the advisory board. The MVP has no disputed status: a second application from a known email never creates a second person (R3), and the rest stay `applied` until an admin decides.

**`suspended` means something else in each place.** In the statutes it means "did not pay", which the MVP calls expired. In the MVP it means an admin stopped someone (R19), which is closest to the statutes' Excluded.

#### Options

1. **Keep the MVP's statuses and two levels** (member, admin), and write the mapping above into the admin guide. Recommended for go-live: it works today and nothing blocks adding more later.
2. **A grace period ("active, fees due"):** the member keeps access for a set time after the end date, for example 30 days, while a reminder goes out. Both the statutes and the spreadsheet have it, so this is the most likely gap. A small change in the one shared function.
3. **A disputed path for applications:** the admin marks an application disputed with a reason, the case goes to the advisory board, and only the general assembly's decision makes it `rejected`.
4. **Data retention:** how long the data of rejected and withdrawn people is kept, then deleted automatically. Needs the person responsible for GDPR (README, "What needs other people").
5. **Admin rights by board role:** for example the secretary handles applications and members, the treasurer payments and manual fees, the rest of the board reads only. Follows the permissions matrix the secretary is asked for.
6. **More levels:** a free guest or supporter level, moderators per local group or community. Only once the board wants them.

#### Questions for the board

- Should a member whose end date passed keep access for a while? How long?
- Does a rejection need the dispute path and the general assembly, as the old process had?
- Which board roles need which admin rights?
- Does every member still get a bestalumni.net account (the form promises one)? Is it deactivated when they don't renew?
- How long is the data of rejected and withdrawn people kept?

### 4. Consent per purpose

**Decide:** separate consents for membership, for being listed in a members directory, and for communications, each with the version of its text (`consents` already keeps the version).

**Why now:** asking thousands of people for a new consent later is slow, and some never answer. A directory can't list anyone without its own consent.

**What the platform has now:** one consent, given when applying (R1): a checkbox in plain words on what BAN keeps, why and who sees it. There is no application without it. The `consents` table stores the wording and its version for each person, so a consent for another purpose is a new row, not a new structure. **Members brought in by the import (R23) have no consent row** on the platform: their consent was given on the old form.

**What the board's documents say:** the old application form told people their data "will be visible to other BAN members in the BAN directory", and asked for a separate consent to check their profile in BEST's Private Area. The platform has no directory, and the directory wording is not a consent it holds.

**Options:**

1. **Keep the one membership consent for go-live.** Membership emails (accepted, welcome, renewal) are part of the membership and need no other consent. Recommended.
2. **A directory consent, when the directory is built:** opt-in, field by field, members only. Nobody is listed without it, the imported members included.
3. **A communications consent** before anything beyond the membership emails, such as a newsletter or invitations to events.
4. **The imported members:** ask them to confirm the current consent the first time they sign in, or rely on the consent from the old form. A question for whoever is responsible for GDPR.

**Questions for the board:** who in BAN is responsible for GDPR (README, "What needs other people")? Do imported members confirm the consent again? Is a directory wanted, and with which fields?

### 5. The final domain and email sender

**Decide:** the address of the members area (for example `members.bestalumni.net`) and the sender on BAN's domain, with its SPF, DKIM and DMARC records.

**Why now:** every sign-in link, Stripe return page and email is built from `NEXT_PUBLIC_SITE_URL`. Changing the domain later breaks the links already sent and the Auth redirect settings, and a new sender domain starts with no reputation, so emails land in spam. Real sending works since #42 (on the demo, from a Gmail made for it); this decides where it sends from.

**What the platform has now:** the demo runs at `ban-platform.vercel.app` and sends from a Gmail made for it (R22). Moving to another address later is configuration, not code: `NEXT_PUBLIC_SITE_URL`, the Supabase Auth redirect URL and a DNS record. The cost is the links in emails already sent.

**What the board's documents show:** `bestalumni.net` is BAN's domain, with the public website at `www.bestalumni.net`. BAN runs Google Workspace on it: the old process gave every new member a bestalumni.net Google account. Three role mailboxes are in use: `contactus@` for questions, `admin@` for GDPR requests, `board@` for referral checks. Nothing says who manages the DNS, or whether SPF, DKIM and DMARC are set (not checked from here).

**Proposal:**

- The members area at `members.bestalumni.net`, a DNS record pointing to the host (decision 8).
- Emails sent from a new Workspace role mailbox, for example `members@bestalumni.net`, with replies to `contactus@` and `admin@` as the GDPR contact in the emails. A Workspace mailbox already sends from the domain, so SPF and DKIM only need checking, plus a DMARC record if there is none.
- It replaces the demo Gmail at go-live. The mailbox belongs to BAN, like the accounts in decision 1.

**Questions for the board:** who manages the `bestalumni.net` DNS and the Workspace admin? Is `members.bestalumni.net` fine, and who creates the sending mailbox?

### 6. Each membership records its plan

**Decide:** a membership row says which plan it was paid on (today only `ban_yearly`).

**Why now:** reduced fees, two-year memberships or a supporter level are likely. Without the plan on each row, old and new memberships can't be told apart or counted correctly later.

**What the platform has now (MVP):**

- One fee: €10 a year, as a Stripe subscription that renews by itself (R5). Checkout finds the price by its lookup key `ban_yearly`, never by a hard-coded ID.
- The year runs from the payment: the end date is the end of the paid Stripe period. A renewal moves it on by a year; an expired member can renew at any time without applying again (R8).
- Payments outside Stripe (bank transfer, manual) are recorded by an admin with the method, amount, date and bank reference (R6).
- Each payment row keeps its amount and currency. A membership row has no plan: while there is only one fee, every membership is `ban_yearly`.
- To check: one Checkout on the demo showed $11.30 instead of €10, so the currency of the Stripe price should be confirmed before go-live.

**What the board's documents say:** the old form says "Membership fee is 10 € per year, payable via bank transfer", and the spreadsheet says a member "becomes a member starting with the day the membership fee arrived on the bank account". Nothing mentions other fee levels.

**Proposal:** the board decides whether BAN wants more than one fee. If it does, each fee becomes a plan with its own Stripe price (a lookup key like `ban_yearly`), every membership row records its plan, and an admin picks the plan when recording a payment by hand. While there is only one fee, nothing needs to change: the plan column can be added the day a second fee arrives, with `ban_yearly` for every existing row.

**Questions for the board:**

- One fee for everyone, or also a reduced fee (for example for recent graduates), a two- or three-year membership, or a supporter level that pays more?
- Does a membership run 12 months from the payment, as in the MVP, or by calendar year?
- Do the statutes or the general assembly have to approve a new fee?

### 7. The database on a paid plan, for backups

**Decide:** BAN's Supabase project runs on the Pro plan (about $25 a month) from go-live.

**Why now:** on the Free plan a project with little database activity over a week is paused, and there are no automatic backups. Pro is never paused and keeps daily backups for 7 days. The member records are the one thing BAN can't rebuild. ([Supabase: project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing), [pricing](https://supabase.com/pricing))

**What the platform has now (MVP):** the demo runs on Supabase's Free plan (Frankfurt). Free projects pause after 7 days without enough database activity (a warning email comes first, and a paused project can be resumed from the dashboard for up to a year), and have no automatic backups. Pro starts at $25 a month (about €280 a year), is never paused and keeps daily backups for 7 days; no nonprofit discount is listed ([Supabase pricing](https://supabase.com/pricing), [project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)). BAN's data is small (a few hundred people), far below any free storage limit.

**Moving away from Supabase is more than moving the database.** The app uses Supabase Auth for sign-in (`auth.users`, `auth.uid()` in every row-level rule), the Supabase client and its CLI for the local stack and migrations. Another Postgres host means replacing sign-in and the access rules too: weeks of work, not a setting.

**Alternatives (checked 2026-12-09):**

| Option | Cost | Backups | Pausing | Effort and risk |
|---|---|---|---|---|
| **A. Supabase Pro** | about €280 a year | Daily, kept 7 days | Never | None: a plan change in the dashboard. Recommended |
| **B. Supabase Free plus our own backup** | Free | A nightly encrypted `pg_dump`, for example by a scheduled GitHub Action into BAN's Google Drive | Avoided by real daily use or a small scheduled request | One small pull request. BAN then holds copies of personal data and the key to them; the keep-alive is a workaround Supabase may change; no support |
| **C. Neon Free** ([plan](https://neon.com/docs/introduction/free-plan)) | Free | Restore up to 6 hours back only | Sleeps after 5 minutes idle, wakes on the next request | Replacing Supabase Auth (Neon offers Better Auth) and the access rules: a rewrite |
| **D. Aiven Free Postgres** ([free tier](https://aiven.io/docs/products/postgresql/concepts/pg-free-tier)) | Free | Included | May be powered off when idle; Aiven may change the region at any time | Same rewrite as C, and the region matters for GDPR |
| **E. Supabase on BAN's own server** | about €5 a month for a small EU server | Ours to set up | Never | Someone must install, update and back it up: hard for volunteers |

**Proposal (Andrei, 2026-12-09): B, Supabase Free plus our own backup,** with the backup key in BAN's existing password manager (decision 1). A stays the fallback if the board prefers to pay for it. Before choosing, it is worth asking Supabase whether it gives nonprofits credits.

How the backup works:

1. **Every night** a scheduled GitHub Action connects to the database with an address kept as a GitHub secret, never in the code, and makes a full copy with `pg_dump` (the tables and the data).
2. **It encrypts the copy at once** with a public key. The Action can lock the file but never open it. The private key is kept in BAN's existing password manager, reachable by two people, so neither GitHub nor Google can read the backups.
3. **It uploads the file to a BAN shared drive** on Google Workspace, through a Google service account that may write only there, and deletes old copies: for example 30 daily and 12 monthly.
4. **The same nightly job keeps the project awake:** the copy is database activity every day; a small extra request can be added to be safe.
5. **The same job writes the active members into a Google Sheet** on that drive, shared only with the board: a copy anyone can read without tools. It reuses the CSV of active members (R20). The sheet is not encrypted, so Drive sharing is what protects it.
6. **If it fails,** GitHub emails whoever watches the repo. **To restore,** someone downloads a file, unlocks it with the private key and loads it into a fresh Supabase project. A restore is tested now and then.

**Effort:** about one and a half days of agent work in one or two pull requests (about 300 lines: the workflow, a short script, a restore guide in `docs/`), tested first on the demo with synthetic data. Adding a workflow needs Andrei's OK in the pull request (AGENTS.md). Once, by people: a Workspace admin creates the shared drive and the service account (about 30 minutes); the secretary or Andrei creates the key pair and stores the private key in BAN's password manager (about 15 minutes); Andrei adds three GitHub secrets (about 10 minutes); a first restore test (about an hour). Then no cost: a look once a month that it runs, and a restore test every few months.

**The catches:** if the private key is lost, the backups are useless, so two people hold it. A member who deletes their account stays in the old copies until they are rotated out (30 days in this example), which the privacy notice must say; Supabase Pro has the same with its 7 days. The keep-alive is a workaround that Supabase may change.

**Expected question: why not a Google Sheet as the database?** A sheet is a good copy for the board (step 5), not a database for the platform:

- **It stops nothing wrong.** The real members list today has member numbers given to two people and emails used twice; a database refuses both.
- **No safe writes at the same moment.** A Stripe payment, an admin and a member can write in the same second; a database does each completely or not at all, a sheet can lose one or keep half.
- **No rules per row.** Each member sees only their own data and admins see everything; a sheet is shared as a whole, so anyone with access sees every member.
- **Sign-in and payments are built on the database.** Moving to a sheet is a rewrite, and Google's API limits and speed are not made for a website.

**Questions for the board:** B at no cost, or A at about €280 a year? Who are the two people holding the backup key? Who on the board may open the members sheet?

### 8. Hosting that allows BAN's use, at a cost that fits

**Decide:** either a written OK from Vercel that the Hobby plan covers a nonprofit collecting membership fees, or the Pro plan (about $20 per seat a month), or a cheaper host for the Next.js app.

**Why now:** Vercel's Hobby plan is for non-commercial personal use only ([fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines)), and whether membership fees count as commercial isn't clear. Supabase Pro plus Vercel Pro is about 500 euros a year, close to 40% of the fees of 130 members at 10 euros. At 1,000 members it is small. The app uses nothing that only Vercel offers, so moving it is a deploy change, not a rewrite.

**What the platform has now (MVP):** the demo runs on Vercel's Hobby plan (free, `ban-platform.vercel.app`, functions in Frankfurt), which deploys `main` after every merge and gives each pull request a preview. Hobby is for personal, non-commercial use and has no teams, so it can't have the two owners of decision 1. Pro is $20 a month per developer seat ([Vercel Hobby](https://vercel.com/docs/plans/hobby)).

**Where BAN is today:** `www.bestalumni.net` is a Google Sites site on BAN's Google Workspace (checked 2026-12-09). Google Sites only serves simple pages and Workspace includes no app hosting, so the members area needs a host of its own; `members.bestalumni.net` can point to it with one DNS record while the site at `www` stays as it is.

**Alternatives (checked 2026-12-09):** asking Vercel in writing whether Hobby covers a nonprofit collecting fees (free, but a "no" brings us back here); Vercel Pro (about €220 a year for one seat); Netlify Free (aimed at individual developers, as unclear as Vercel); Cloudflare Workers Free (does not support our `proxy.ts` yet, and SMTP sending may not work there).

**Proposal (Andrei, 2026-12-09): move the app from Vercel to Google Cloud Run, under BAN's Google Workspace.** Commercial use is allowed, the free tier (2 million requests a month) is far above BAN's use, it runs the app as it is (sign-in, Stripe, SMTP), and the Cloud project belongs to the `bestalumni.net` organisation, so its Workspace admins are the owners (decision 1). Together with decision 7, the platform costs nothing ([Cloud Run pricing](https://cloud.google.com/run/pricing)).

The migration:

1. **Set up, by a Workspace admin** (about an hour): a Google Cloud project in the `bestalumni.net` organisation, a billing account (a card is required even within the free tier) with a budget alert at a few euros, and the Frankfurt region (`europe-west3`), next to the database.
2. **The app, one pull request** (about one to two days of agent work): a container build (`output: "standalone"` and a `Dockerfile`), a GitHub Actions workflow that deploys `main` to Cloud Run after each merge without any key file (Workload Identity Federation), and the secrets in Google Secret Manager, copied by a person from Vercel, never into the repo. `vercel.json` goes. Adding a workflow needs Andrei's OK in the pull request (AGENTS.md).
3. **Point the services at the new address:** `NEXT_PUBLIC_SITE_URL`, the Supabase Auth site and redirect URL, and the Stripe webhook endpoint.
4. **Test before switching:** the test steps of milestone D, on the Cloud Run address.
5. **Switch:** `members.bestalumni.net` points to Cloud Run (decision 5). Vercel keeps running for a week as a fallback, then the project is removed.

**What changes:** pull requests no longer get a preview link (can be added later); the first request after a quiet spell takes a few seconds while the app starts; a bad release is rolled back to the previous Cloud Run revision instead of in Vercel. To check during the migration: whether the free tier applies in full in Frankfurt, and how the custom domain is connected in that region.

**Questions for the board:** may BAN's Workspace hold a Google Cloud project, with a card on file for a free tier? Which Workspace admin sets it up?

## What the later ideas need

None of these blocks go-live. They are here so the decisions above keep them possible.

| Idea | Needs |
|---|---|
| Members-only documents and meetings, per community, gated by payment | A sync with BAN's Google Workspace (shared drives, Groups, Meet): super-admin rights on `bestalumni.net` from the board, and a check of the nonprofit plan: it is free for up to 2,000 users (new accounts start at 300), so access goes through Groups that hold members' own Google accounts, not one `@bestalumni.net` account per member. Decisions 1, 3 |
| Finding strangers and non-paying people in the WhatsApp community | A reconciliation page: an admin pastes the community's numbers and sees which are not an active member. Needs correct E.164 numbers on members; numbers the import can't read show up as false strangers until the member adds theirs |
| A members directory: who someone is, what they do, their skills, whether they are open to questions (LinkedIn-style, no feed) | Opt-in, field by field, members only, no bulk export, no visible emails. Contacting someone through the platform can use the real sending added in #42. Decisions 3, 4 |
| Elections | BAN already buys election software, so the platform only exports the voter roll. Needs the vendor's import format, one agreed email per voter (personal or `@bestalumni.net`), and the eligibility rule in the statutes (for example paid by a date before the general assembly), so the roll answers "who was active on date X" |
| A designed UI | The brand guidelines (logo as SVG, colours, web fonts) and two or three key screens from the members working on the UI. The "keep the UI plain" rule in AGENTS.md is relaxed for that milestone, by Andrei |
| Growing from about 130 to thousands of members | The stack scales; the manual steps don't. In order: the Workspace sync, matching bank transfers (or steering people to Stripe), and the automatic check against BEST's member database |
