# Decisions before go-live

The MVP is complete. These are the decisions that are cheap now and expensive once real members use the platform. Each one keeps a later idea possible (see "What the later ideas need" below). Raised in a review on 2026-12-09; Andrei agreed they are all valid the same day. None of them is decided yet: each one is settled in its own pull request before go-live.

## The decisions

### 1. BAN owns every account

**Decide:** the repo, the Stripe account, the Supabase project, the Vercel project and the domain belong to BAN, not to one person, with at least two admins each.

**Why now:** BAN is the data controller for its members, and one owner at about 2 hours a week is a single point of failure. Moving later is possible but messy, and Stripe is the hard case: subscriptions can't move between Stripe accounts, so members would have to subscribe again. Go-live already means BAN's Stripe account (see "After the MVP" in the README); the demo stays on Andrei's test account.

### 2. The sign-in fix comes before real members

**Decide:** build the fix in R9a (each Auth user gets an internal address, the server sends the link) before any real member signs in.

**Why now:** the fix changes how Auth users are created. Done before go-live it touches synthetic users only; done after, it means migrating every member's Auth user. Until then the public Auth API tells anyone whether an email belongs to a member, which is personal data.

### 3. Access is more than "active member or nothing"

**Decide:** model what a person may see as a level plus roles and groups, separate from the membership status. At go-live only `member` and `admin` need to exist.

**Why now:** the one rule ("status `member` and an end date in the future") is in the core, in one shared function. Observers or supporters (a board question still open), members-only spaces per community and community moderators all need more than one gate. Adding the structure now is a small change; adding it with thousands of members is a migration.

### 4. Consent per purpose

**Decide:** separate consents for membership, for being listed in a members directory, and for communications, each with the version of its text (`consents` already keeps the version).

**Why now:** asking thousands of people for a new consent later is slow, and some never answer. A directory can't list anyone without its own consent.

### 5. The final domain and email sender

**Decide:** the address of the members area (for example `members.bestalumni.net`) and the sender on BAN's domain, with its SPF, DKIM and DMARC records.

**Why now:** every sign-in link, Stripe return page and email is built from `NEXT_PUBLIC_SITE_URL`. Changing the domain later breaks the links already sent and the Auth redirect settings, and a new sender domain starts with no reputation, so emails land in spam. Real sending is under way (#42); this decides where it sends from.

### 6. Each membership records its plan

**Decide:** a membership row says which plan it was paid on (today only `ban_yearly`).

**Why now:** reduced fees, two-year memberships or a supporter level are likely. Without the plan on each row, old and new memberships can't be told apart or counted correctly later.

## Raised after the review, not yet agreed

Two more points, from a look at the hosting plans on 2026-12-09. Andrei hasn't reviewed them yet.

### 7. The database on a paid plan, for backups

**Decide:** BAN's Supabase project runs on the Pro plan (about $25 a month) from go-live.

**Why now:** on the Free plan a project with little database activity over a week is paused, and there are no automatic backups. Pro is never paused and keeps daily backups for 7 days. The member records are the one thing BAN can't rebuild. ([Supabase: project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing), [pricing](https://supabase.com/pricing))

### 8. Hosting that allows BAN's use, at a cost that fits

**Decide:** either a written OK from Vercel that the Hobby plan covers a nonprofit collecting membership fees, or the Pro plan (about $20 per seat a month), or a cheaper host for the Next.js app.

**Why now:** Vercel's Hobby plan is for non-commercial personal use only ([fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines)), and whether membership fees count as commercial isn't clear. Supabase Pro plus Vercel Pro is about 500 euros a year, close to 40% of the fees of 130 members at 10 euros. At 1,000 members it is small. The app uses nothing that only Vercel offers, so moving it is a deploy change, not a rewrite.

## What the later ideas need

None of these blocks go-live. They are here so the decisions above keep them possible.

| Idea | Needs |
|---|---|
| Members-only documents and meetings, per community, gated by payment | A sync with BAN's Google Workspace (shared drives, Groups, Meet): super-admin rights on `bestalumni.net` from the board, and a check of the nonprofit plan: it is free for up to 2,000 users (new accounts start at 300), so access goes through Groups that hold members' own Google accounts, not one `@bestalumni.net` account per member. Decisions 1, 3 |
| Finding strangers and non-paying people in the WhatsApp community | A reconciliation page: an admin pastes the community's numbers and sees which are not an active member. Needs correct E.164 numbers on members; numbers the import can't read show up as false strangers until the member adds theirs |
| A members directory: who someone is, what they do, their skills, whether they are open to questions (LinkedIn-style, no feed) | Opt-in, field by field, members only, no bulk export, no visible emails. Contacting someone through the platform needs real sending (#42). Decisions 3, 4 |
| Elections | BAN already buys election software, so the platform only exports the voter roll. Needs the vendor's import format, one agreed email per voter (personal or `@bestalumni.net`), and the eligibility rule in the statutes (for example paid by a date before the general assembly), so the roll answers "who was active on date X" |
| A designed UI | The brand guidelines (logo as SVG, colours, web fonts) and two or three key screens from the members working on the UI. The "keep the UI plain" rule in AGENTS.md is relaxed for that milestone, by Andrei |
| Growing from about 130 to thousands of members | The stack scales; the manual steps don't. In order: the Workspace sync, matching bank transfers (or steering people to Stripe), and the automatic check against BEST's member database |
