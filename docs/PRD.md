# BAN members platform: product requirements (PRD)

Every requirement of the platform, the MVP and production, in one place. The architecture decisions behind them, with their trade-offs, are in [ADR.md](ADR.md). The [README](../README.md) is the short overview, and [AGENTS.md](../AGENTS.md) holds the rules for agents.

Owner: Andrei Panainte. Older code comments and migrations that say "README, R…" mean the requirement of that number in this file.

## How requirements change

A requirement is written once, here, under its number. Other files (code comments, `docs/emails.md`, `docs/deploy.md`, the ADRs) point to it by number and never restate it.

- **Numbers are never reused or renumbered.** A new requirement takes the next free number. A removed one keeps its number, with its status and the reason, so old pull requests and comments still make sense.
- **Statuses:**
  - **Built:** merged on `main`, with tests.
  - **Agreed:** Andrei agreed the text; not built yet.
  - **Proposed:** written for discussion; nobody builds it until Andrei agrees it.
  - **Removed:** taken out, with the date and the reason.
- **Adding.** A new requirement starts as Proposed, in its section and in the index below. If it changes an existing requirement, its own text says which line it replaces, and the index lists it under "Changed by" on the existing one. When the new one is built, the old text is updated in the same pull request, so the two never disagree.
- **Changing.** The text changes in place, with the date and who decided ("Andrei's decision, 2026-12-09"). A change to a Built requirement comes with the code and tests that make it true, or the requirement says what is not built yet.
- **Removing.** The text is replaced by one line: removed, the date, the reason and the pull request. Code that only served it is removed too.
- **Before a pull request that touches requirements:** search this file and ADR.md for the same subject (a page, a table, a field) to find conflicts and duplicates. The pull request lists what it added, changed and removed, by number.
- **Only Andrei** moves a requirement from Proposed to Agreed, and merges.

## Requirements index

| Number | Requirement | Status | Milestone | Changed by |
|---|---|---|---|---|
| R1 | Application form | Built | M2, PR 50 | R26, R27 (proposed) |
| R2 | After sending | Built | M2 | |
| R3 | Applying twice | Built | M2 | |
| R4 | Review queue | Built | M2 | R29 (proposed) |
| R5 | Payment | Built | M3 | |
| R6 | Add or extend by hand | Built | M3 | R26, R28, R31 (proposed) |
| R7 | Sign-in | Built | M3 | |
| R8 | Not active | Built | M3 | |
| R9 | Admins | Built | M2 | |
| R9a | Who gets a sign-in link | Built | M7 | |
| R10 | Profile | Built | M4 | R32, R33 (proposed) |
| R11 | Mailing lists | Built | M4 | R39 (proposed) |
| R12 | WhatsApp community | Built | M4 | |
| R13 | My data (GDPR) | Built | M4, M5 | R27, R32, R37 (proposed) |
| R14 | Yearly renewal | Built | M3 | |
| R15 | Webhooks are safe to repeat | Built | M3 | |
| R16 | Dashboard | Built | M5 | R34 (proposed) |
| R17 | Members table | Built | M5 | R30, R40 (proposed) |
| R18 | Lists and WhatsApp to-do | Built | M5 | R31 (proposed) |
| R19 | Suspend and reactivate | Built | M5 | R31 (proposed) |
| R20 | Exports | Built | M5 | R26 (proposed) |
| R21 | Audit | Built | M5 | |
| R22 | Outbox, and sending when it is on | Built | M2, PR 42 | R26 (proposed) |
| R23 | Import | Built | M6 | |
| R24 | Link Stripe customers to people | Removed | | Removed on 2026-12-09 (PR 49), to come back after the testers' feedback; the text is in PR 48 |
| R25 | Past payments from Stripe | Removed | | As R24 |
| R26 | First name and surname | Proposed | Phase 1 | |
| R27 | Location, nationality and birth date | Proposed | Phase 1 | |
| R28 | Consent on Add member | Proposed | Phase 1 | |
| R29 | Admin side menu | Proposed | Phase 1 | |
| R30 | Members list with pages and a page per member | Proposed | Phase 1 | |
| R31 | Member page and payments page | Proposed | Phase 1 | |
| R32 | My Account | Proposed | Phase 1 | |
| R33 | Add an email | Proposed | Phase 1 | |
| R34 | Events for admins | Proposed | Phase 2 | |
| R35 | Events for members | Proposed | Phase 2 | |
| R36 | My Events | Proposed | Phase 2 | |
| R37 | Privacy settings | Proposed | Phase 3 | |
| R38 | Members directory | Proposed | Phase 3 | |
| R39 | Interest groups | Proposed | Phase 3 | |
| R40 | Channels overview for admins | Proposed | Phase 3 | |


## The problem

Today BAN has no platform and no sign-in:

- Members are kept in a spreadsheet. Payments are copied into it by hand, some people appear twice, and the list has not been updated for about six months.
- The script that handles payments is broken and only reports who paid.
- Nobody gets an email after paying, so people don't know whether they are members.
- There is no GDPR process yet.
- The board spends its time on admin instead of events.

## What the current data looks like

The only real data seen so far is the 2026 reunion registration form, exported to a Google Sheet with two tabs. **The real data never enters this repo** (see AGENTS.md). What follows is its structure, and the problems the platform has to solve.

### Tab 1: "Info collected" (the form export, 36 columns)

One row per registration, as the form tool exports it: submission and respondent IDs, a timestamp, the price breakdown (base price, membership fee and surcharge for participant 1 and 2, totals), the registrant (name, email, WhatsApp number, local BEST groups, BAN membership status), an optional second participant or guest, the package, extra hotel nights, free-text comments, the Stripe payment (amount, currency, payer name, payer email, dashboard link) and the confirmation email status.

The exact header is in [samples/registration-form-synthetic.csv](../samples/registration-form-synthetic.csv), with made-up rows.

### Tab 2: "Clean participant list" (cleaned by hand, 7 columns)

`Full name`, `Preferred email`, `WhatsApp number`, `LBG(s)`, `WhatsApp invite` (In / Not invited), `Email sent` (Not sent), `Notes`. See [samples/clean-participant-list-synthetic.csv](../samples/clean-participant-list-synthetic.csv).

### What the data shows (17 registrations, 23 September to 4 October 2026)

| Finding | What the platform needs |
|---|---|
| Membership status is **self-declared** ("I am already an active BAN member"): 13 said so, nobody checked, and one registrant wrote they weren't sure they were a member. | Membership comes from the platform's own records (paid until a date), never from what someone ticks. |
| Joining BAN is a **€10 add-on inside an event payment** (4 of 17 joined this way). Nothing records when that membership ends. | A membership is its own record: start date, end date, status, linked to the payment. |
| In **5 of 17 rows the payer email differs** from the registrant email, and payer names are spelled differently (initials, missing diacritics, capitals). | People are matched by a stable ID; a member can have several emails; never match on names. |
| Phone numbers come without `+` and were fixed by hand in tab 2. | Store phones in E.164 (`+34…`), normalised on input. |
| Local groups are free text (`Iasi`, `BEST Iasi`, trailing spaces, two cities in one cell). | Local groups are typed, one or a list ("Bucharest, Athens, Lisbon"), and each name is matched to a known group or one of its other spellings; several per person (R1). |
| Every confirmation email is a **draft that was never sent**; in tab 2 every row is "Not sent". | An email at each step (application received, accepted, welcome after payment), with its status tracked. |
| Diet and room wishes sit in free-text comments next to everything else. | Event data stays separate from member data (events come later). |
| The second-participant and guest columns are empty in all 17 rows. | Guests are out of scope for now. |

### BAN's membership admin files (read on 2026-12-05)

The board's own files: a members list (about 330 rows since 2019), the application form answers (about 520 rows since 2018), a payments log (about 1,000 rows), the secretary and treasurer procedures and a GDPR policy. Only their structure is written here.

| Finding | What the platform needs |
|---|---|
| Members are checked as BEST alumni with a **link to their BEST Private Area profile** and their consent to check it; people without one name three referrals. LinkedIn is used nowhere, and the local-group answer is mostly empty. | An optional Private Area link on the form, next to LinkedIn (R1). |
| Today people **pay first and are checked afterwards**. | Confirms "approval first, then payment". |
| About half the payments are **bank transfers** to BAN's bank; amounts vary (9.79 after bank fees, 20 for two years). BAN has used **its own Stripe account** since 2019. | A payment records its method and bank reference, not only Stripe IDs (R6). The demo stays on Andrei's test account; going live means BAN's account. |
| Each member has a **@bestalumni.net Google account** next to their personal email. Payments are linked to members through that address. | An email has a kind (personal or BAN); the importer joins payments on the BAN address. |
| Every member has a **sequential member number**. | Kept as the member number. |
| The members list (330 rows, read on 2026-12-09) also holds **postal addresses and nationalities**, but no local group, no BEST alumnus field and only one phone column. A dry check of R23 on it (2026-12-09, counts only): 245 of 330 rows pass; 74 fail on 37 member numbers each given to two people, and 8 on 4 emails used twice; 100 phones have no `+` or `00`, 67 of them starting with the code of the row's country; 47 people marked Active have an end date that has passed. | The import takes only what the platform needs (R23). The board fixes the duplicates before a real import. |
| BAN's statuses come from its statutes: Active, Active (fees due), **Suspended (= did not pay)**, Excluded (by the general assembly), Resigned. | Mapped to the platform's statuses (see "Statuses"). |
| Today an expired member stays active for a week, is deactivated after three months, and must then apply again. | Not copied: see ADR-004 in [ADR.md](ADR.md). |
| The data is messy: four date formats, phones with `00`, `(+34)`, spaces or no prefix, "Not Available" instead of an address, first name and surname swapped, duplicate rows. | The seed (M1) and the importer (R23) reproduce and handle this mess. |

## MVP requirements

The MVP is built and shown on **synthetic data**, with **Stripe in test mode on Andrei's own Stripe account**, on free hosting. Nothing in it waits for anyone else.

### The one rule behind everything

**A person is an active member when their status is `member` and the end date of their paid membership is in the future.** "Expired" is never stored: it is computed from the end date on every request. So access ends by itself the moment the date passes, with no nightly job and no one having to click anything.

### Statuses

| Status | Meaning | Can sign in to the member area |
|---|---|---|
| `applied` | Sent the application, waiting for an admin | No |
| `rejected` | An admin said no | No |
| `accepted` | An admin said yes; the last step is the payment | No (sees only the Pay page) |
| `member` | Paid; **active** while the end date is in the future, **expired** after | Only while active |
| `suspended` | Stopped by an admin; can be reactivated, never deleted | No |
| `cancelled` | The member deleted their account | No |

The flow: **apply → an admin reviews → accepted → pay → member.** Nobody pays before they are accepted.

How BAN's current statuses map, for the import (R23):

| BAN today | Platform |
|---|---|
| Active, Active (fees due) | `member`, with their end date (active or expired follows from the date) |
| Suspended (did not pay) | `member` with an end date in the past, so **expired**. Not `suspended`: on the platform that word means an admin stopped someone. |
| Excluded (by the general assembly) | `suspended`, with the reason |
| Resigned | `cancelled` |

### Applicant: apply

- **R1. Application form** (public page). No payment here. Compared with the old Google Form on 2026-12-09 (Andrei's decisions that day): LinkedIn became optional, "How are you connected?" is open to everyone, local groups are typed, and a comments box and the agreement to the Statutes and the fee were added. Address, citizenship and the split first name and surname stay out: the review does not need them. Fields, all required unless marked:
  - full name;
  - email;
  - WhatsApp number, stored in E.164;
  - **Are you a BEST alumnus?** (yes / no). "No" does not stop the application: there are exceptions, and the admin decides;
  - **How are you connected to BEST or BAN?**, shown to everyone: required with "no", optional with "yes". Its hint asks people without access to the BEST Private Area to say why, or to name three BAN members who know them from BEST, as the old form did;
  - **local BEST group(s) (LBG)** where they were active, typed: one name, or several separated by commas ("Bucharest, Athens, Lisbon"), at most 10 of up to 80 characters; required with "yes", optional with "no". Each name is matched to a known group by its name or one of its other spellings, case aside; a name the platform does not know becomes a new group, shown to admins as typed;
  - **LinkedIn profile URL** (optional), checked to be a `linkedin.com/in/…` address. The admin opens it while reviewing; the platform doesn't fetch it;
  - **BEST Private Area profile link** (optional), the way BAN checks alumni today. Same rule: shown to the admin, never fetched;
  - **comments** (optional), up to 2,000 characters, shown to the admin;
  - a consent checkbox in plain words: what we keep, why, and who sees it. There is no application without consent;
  - a second checkbox, as on the old form: they apply to become a member, agree to the Statutes and Internal Regulations (linked to bestalumni.net/about-us), and pay the yearly fee of €10 if accepted. Both texts are stored in the consent row.
- **R2. After sending.** The status is `applied`. The applicant sees a page: "Thank you, an admin will review your application." The same text goes to the outbox (R22).
- **R3. Applying twice.** The same email never creates a second person or a second application. The page after sending is always the R2 page, whether the email is new or not, so it never tells a stranger whether someone applied or is a member. When the email is already known, the platform writes an email to that address instead (R22, "already applied"), saying where they are: under review, accepted with the link to pay, member until a date, expired with the link to renew. Only the owner of the address learns it.

### Admin: review

- **R4. Review queue.** Admins see every `applied` application with all its fields, the LinkedIn link clickable. Applications from people who are not BEST alumni are marked clearly, with their answer on how they are connected; the platform never rejects them by itself. Until there is an automatic check against BEST's member database (after the MVP), the admin checks by hand.
  - **Accept:** the status becomes `accepted`. The "accepted" email goes to the outbox (R22): congratulations, there is one step left to become a member, the payment, with a link to the website.
  - **Reject** (with a reason, for the admins only): the status becomes `rejected` and a polite email goes to the outbox. No money is involved.

### Accepted applicant: pay

- **R5. Payment.** The link in the "accepted" email leads to sign-in (R7). An `accepted` person who signs in sees only a Pay page, which opens Stripe Checkout: a yearly subscription of €10. The price is found by its lookup key `ban_yearly`, never by a hard-coded ID. When the webhook confirms the payment, the status becomes `member`, the end date is the end of the paid Stripe period, and the welcome email goes to the outbox (R22). Only `accepted` people (Pay) and expired members (Renew, R8) can reach Checkout, checked in the server action.
  - **Paying twice.** The first click creates the Stripe customer and stores it on the person (`people.stripe_customer_id`), since there is no membership row before the first payment. A later click opens no second Checkout if that customer has an open Checkout session (it reopens it) or a subscription that is `active`, `trialing` or `incomplete` (it shows "the payment is being confirmed"). A `past_due` subscription does not block Renew: the new subscription replaces it and the webhook cancels the old one.
  - **The success page** only says the payment is being confirmed. Only the webhook makes someone a member.
  - **The first time someone becomes a member** (through Stripe, a recorded payment or an admin adding them), they get the next member number from `member_number_seq`.
- **R6. Add or extend by hand.** For special cases, such as someone who paid by bank transfer, an admin can add a member or set their end date, with a required note. A payment made outside Stripe is recorded with its method (`bank_transfer` or `manual`), amount, date and bank reference.
  - Emails: welcome when someone becomes a member for the first time; renewed when a recorded payment moves the end date forward; none when an admin only corrects a date. Every action writes `audit_log`.
  - Setting a date changes only our database. A live Stripe subscription keeps renewing at the end of its own period, and that payment moves the end date on again; Renew is refused (R5) while it is live.
  - An address `@bestalumni.net` can't be the email of a member added by hand, as in R1.

### Sign-in: only for active members

- **R7. Sign-in** by email magic link; a member can use any of their emails. The member area checks the rule above on the server, on every request, in one shared function covered by tests. A member whose end date was yesterday is refused today.
- **R8. Not active.** Someone who signs in but isn't active sees only one page, which says why: application under review, rejected, expired on a given date, suspended or cancelled. Rejected, suspended and cancelled people also get the board's contact address. An `accepted` person gets the **Pay** page (R5). An expired member gets a **Renew** button to Stripe Checkout; after the payment their end date moves one year on. Nothing else is visible to them.
- **R9. Admins.** The `admin` role is separate from membership. An admin always reaches the admin area. The first admin is created by the seed or by a command, never through the website. Admins sign in the same way (R7), from M2 on, before members can (M3).
- **R9a. Who gets a sign-in link.** The sign-in page always answers the same: "If this email can sign in, a link is on its way." The answer does not wait on the lookup or the send, so the response time does not show whether an address is known. The server sends a link only to an email that belongs to a person who may sign in: since M3, any known person except a cancelled one, and the page after sign-in follows their state (R8). Each email row that has signed in has its own Auth user at `<emails.id>@users.invalid`, linked in `person_auth_users` by `email_id`, so two emails of one person can both stay signed in. The real address is never stored on the Auth user. The server builds the link with `generateLink` and sends it by the app's own SMTP (`SMTP_*`, `EMAIL_FROM`) to that real address. It is not written to the outbox, and it is not gated by `SEND_EMAILS`. No real address has an Auth user, so the public Auth API answers the same for every real email. At most one link a minute and five an hour per email row. `people.user_id` is no longer written at sign-in. Built in M7.

### Member area

- **R10. Profile.** The member can:
  - edit their name, WhatsApp number and local groups (typed, as in R1); whether they are a BEST alumnus, their member number, status and end date stay as the admins set them;
  - choose their primary email and remove one, never the last one or the one they are signed in with. A removed email can no longer sign in: its Supabase Auth user is deleted too;
  - **not add an email** in the MVP: it sends no real email, so nothing would prove a new address is theirs, and a mistyped one could then sign in to their account. The page says to write to the board (Andrei's decision, 2026-12-06);
  - see their end date and their payments;
  - change their card or cancel their renewal in the Stripe Customer Portal (test mode).
- **R11. Mailing lists.** A page lists BAN's mailing lists (Google Groups; a table with name, group address and description, seeded with made-up lists). The member turns each list on or off. The MVP records the member's choice and does not call Google.
- **R12. WhatsApp community.** Only active members see the invite link. Clicking it records "invite opened" with the date. The link comes from an environment variable and is never in git; the demo uses a made-up one.
- **R13. My data (GDPR).** The member can:
  - download all their data as a JSON file: everything stored about them, the admin notes and the emails written to them included, but not the audit log or the Stripe events;
  - turn off every mailing list with one click;
  - delete their account. This cancels the renewal and removes their personal data. Payment records stay for accounting, without name, email or phone. Andrei's decisions (2026-12-06):
    - **Stripe first.** Every live subscription of their stored Stripe customers is cancelled at once, with no refund. If Stripe fails, nothing changes and the page asks them to try again later. The customer stays in Stripe, which keeps its invoices; we forget its ID.
    - **The person row stays, emptied,** so the payments keep a row to point to. The name becomes "Deleted member"; the member number, contact data, links and notes are cleared; their emails, local groups, consents, list choices, WhatsApp row and the outbox emails written to them are deleted; their memberships become `cancelled`. Payments keep the amount, the date and the Stripe invoice ID; a bank reference becomes "Removed". Audit rows about them keep the action and the date, without details, and one "account deleted" row is added. Their Supabase Auth users are deleted in the same database transaction, so none of their addresses can sign in.
    - **An admin can't delete their own account,** so the platform never loses its last admin. The page asks them to have another admin remove the role first.
    - **What they are still in stays on "to remove"** (Andrei's decision, 2026-12-07, which amends the one above). For each mailing list group the person is in, the deletion keeps their primary email; for the WhatsApp community, their WhatsApp number. Nothing else is kept, and the row has no link to the person. Someone in the community with no number stored leaves nothing: there is nothing to find them by. It is deleted when an admin ticks "removed" (R18), and the audit row of that tick names the list, never the address or the number. The page says so before the member deletes. Known limit: if the member changed their primary email after they were added to a group, the kept address is not the one in the group.

### Renewal and expiry

- **R14. Yearly renewal** through the Stripe subscription. On `invoice.paid` the webhook moves the end date to the end of the new period. If the payment fails or the member cancels, the end date doesn't move, and access ends on that date by the rule above.
  - `invoice.paid` is the source of truth; the person comes from the subscription's `person_id` metadata. The end date never moves backwards. A later payment that moves it forward writes the "renewed" email. A payment for a suspended or cancelled person is recorded, with an `audit_log` row, and changes nothing else.
  - When a new subscription is paid, any other stored subscription of that person is cancelled in Stripe (unless it is already gone).
  - **Known gap, kept in the MVP.** That cancelled subscription's payment is not refunded, and the end date follows the newer subscription's period, so a second payment buys no extra time; it also writes a second "renewed" email (seen in D, step 5). Our Checkout refuses a second subscription (R5), so this needs a subscription made outside it. A refund is done by hand in Stripe.
  - `customer.subscription.deleted` writes "membership ended" only if the person is no longer active at that moment. A subscription cancelled at once in the Stripe dashboard while the person is still active sends no email, now or later.
  - Stripe API `2026-11-18` puts no payment intent on the invoice: a Stripe payment is identified by its invoice ID.
- **R15. Webhooks are safe to repeat.** The same Stripe event received twice changes nothing the second time. The handler verifies the Stripe signature (400 if it's wrong) and makes every change, with the `stripe_events` row, in one database transaction. An event that isn't ours (no valid `person_id`, or one that is not in `people`) is stored, logged and answered 200, so Stripe stops retrying it. No event writes an email for a cancelled person, a deleted account included. Tests sign events locally (`generateTestHeaderString`); the end-to-end test uses `stripe listen` or a webhook endpoint on the hosted site.

### Admin area

- **R16. Dashboard.**
  - The number of people by state: applications to review, accepted but not paid yet, active, expired, suspended.
  - Who joined this month, and who left (expired, cancelled or suspended).
  - Who expires in the next 30 days.
  - The dashboard is on `/admin/dashboard`, first in the admin menu; the review queue stays on `/admin`. Each count links to the review queue or to the members table filtered by that state.
  - "This month" is the calendar month in UTC, like every date in the admin area.
  - **Joined:** the start of the person's first membership. A renewal is not joining.
  - **Left**, listed only while the person is still in that state, so a member suspended and then reactivated is not listed:
    - expired, dated by the end date;
    - suspended, dated by the latest suspension in the audit log;
    - account deleted, dated by the deletion in the audit log, as "Deleted member".
  - **Expiring:** active members whose end date is within 30 days, soonest first, including those whose Stripe subscription will renew.
- **R17. Members table.** One row per person, on `/admin/members`. Sort by end date, filter by state, search by name or email. Each row shows:
  - name, emails, WhatsApp number, local groups;
  - state and end date;
  - the date and amount of the last payment;
  - each mailing list (wants it / is in the group);
  - WhatsApp (invite opened / in the community).
- **R18. Lists and WhatsApp to-do.** Membership of the Google Groups and of the WhatsApp community can't be read automatically in the MVP, so after adding or removing someone by hand an admin ticks "in the group" or "in the community". The platform shows two lists, for each mailing list and for WhatsApp:
  - **to add:** active members who want in and aren't in;
  - **to remove:** people who are in but are no longer active or no longer want it.

  Each list exports to CSV (emails for the groups, numbers for WhatsApp).
  - The lists are on `/admin/todo`, one section per mailing list and one for WhatsApp. A row shows the name, the primary email or the WhatsApp number and, under "to remove", why: no longer wants it, account deleted, or the person's state when they are not active (expired, suspended or cancelled; applied, accepted or rejected for someone ticked in who never became a member).
  - WhatsApp has no choice to turn off. "Wants in" means the member opened the invite (R12), and it counts for "to add" only. An active member who is in the community stays in it, also one who never opened the invite on the platform. So WhatsApp's "to remove" holds only people who are no longer active.
  - Each row has one button, "Added" or "Removed": the tick. It records which admin and when, and writes the audit log. The person's page (`/admin/people`) shows the same ticks in both directions, so a tick set by mistake is put right there. A tick records what is true in the group; it doesn't check the person's state.
  - A deleted account appears under "to remove" as "Deleted member", with the one address or number that was kept (R13), until an admin ticks it.
  - The CSV is at `/admin/todo/export?list=<mailing list id or whatsapp>&kind=add|remove`: name and email, or name and WhatsApp number. A row with no number is left out. Each export is recorded in the audit log, with the list and the number of rows.
- **R19. Suspend and reactivate**, with a required reason, on the person's page (`/admin/people`). A suspended member can't use the member area: after signing in they see only that their membership is suspended (R8). They appear under "to remove". Members are never deleted by an admin. Andrei's decisions (2026-12-07):
  - **Suspending cancels the Stripe renewal.** Every live subscription of the person's stored Stripe customers is cancelled at once, with no refund, before anything changes in the database: the same order and the same code as account deletion (R13). If Stripe fails, nothing changes and the admin is asked to try again later.
  - **Reactivating brings back the same end date** and makes no Stripe subscription. A person whose end date has passed is expired again, and renews themselves (R8).
  - **An admin can't be suspended:** the admin role is separate from membership (R9), so a suspended admin would keep the admin area. The role is removed first.
- **R20. Exports.** A CSV of active members at `/admin/members/active.csv`: name, email, WhatsApp, local groups, end date. Each export is recorded in the audit log, with the number of rows.
- **R21. Audit.** Every admin action is recorded: who, what, on whom and when. Admins can see the record on `/admin/audit`.

### Emails

- **R22. Outbox, and sending when it is on.** Every email is written to an `outbox` table, with its subject and body, and admins see it in the admin area. The texts are in [docs/emails.md](emails.md), word for word, in BAN's voice. Since the MVP is complete, the server also sends each new outbox email by SMTP, right after the action that wrote it, when `SEND_EMAILS` is `true` and the SMTP settings are there (Andrei's decision, 2026-12-09). Each row shows its delivery: pending, sent, failed or skipped. Rows written before sending was added, rows left pending for more than an hour, and addresses on reserved domains (`example.com`, `.invalid`, `.test` and the like, used by the synthetic people) are skipped, never sent. A failed send is not retried and never undoes the action. Locally the emails land in Mailpit (`SMTP_HOST=127.0.0.1`, `SMTP_PORT=54325`, no login); on the demo they go through the demo Gmail sender, to Andrei's test addresses only. The emails:
  - application received;
  - already applied: where you are, with the right link (R3);
  - accepted: congratulations, one step left, the payment, with the link (R4);
  - rejected, polite and without the admins' reason;
  - welcome, after the payment: how to sign in, what membership gives, the mailing lists and the WhatsApp community. No LinkedIn step until BAN has a confirmed LinkedIn page (2026-12-09);
  - renewed;
  - membership ended.

### Existing members

- **R23. Import.** A script reads a CSV export of the "List of members" sheet in BAN's members list and creates people, emails and memberships. The header and the mess are in [samples/members-list-synthetic.csv](../samples/members-list-synthetic.csv), with made-up rows. Andrei's decisions (2026-12-09):
  - **Columns read:** the first column (headed "F": the member number), BAN email, E-Mail, Surname, First names, Phone number, Country, Membership Start Date, Date of End of Membership, Membership status and Bestalumni alias. The script stops if one of these headers is missing. Country is used only to read the phone and is not stored. Every other column is ignored: nationality, the rest of the postal address, Last method of Payment, Added to ML, Notes, Wants to keep in touch, and any column without a header. The platform has no use for them, and the sheet stays the board's archive.
  - **The person:** the name is "First names Surname", as written. BEST alumnus is yes, since they were checked when they joined. No local groups: the list has none, and members add them in their profile. The member number comes from the first column; after the import, new member numbers continue after the highest one.
  - **Emails:** BAN email (kind `ban`) and E-Mail (kind `personal`), in lower case; "Not Available" or empty means none. The personal address is the primary one when there is one. A valid Bestalumni alias is a second `ban` address.
  - **Phone:** it becomes the WhatsApp number, with the rule of the form (R1): spaces and brackets go, `00` becomes `+`. A number of digits only that starts with the calling code of the row's Country gets a `+` in front; the country names and their codes are a fixed table in the code. Any other number without `+` or `00` is not guessed: the person is imported without a number, with a warning.
  - **Dates:** day first, in the forms found: `08/01/2019`, `28.01.2019`, `1/2/2027`. A date is stored as 00:00 UTC of that day, like an end date set by hand (R6).
  - **Membership:** source `import`, with the start and end dates. The status maps as in "Statuses": Active, Active (membership fees due) and Suspended become `member`, and the end date decides active or expired; Excluded becomes `suspended`, with the note "Excluded by the general assembly"; Resigned becomes `cancelled`. No payment rows yet: the payments log is a second step.
  - **Not imported, with the reason in the report:** no member number, or one that is twice in the file or already in the database; no usable email; the same email twice in the file, in any case; an @bestalumni.net address under E-Mail, or another domain under BAN email; a start or end date that is missing or can't be read; an unknown status; Suspended with an end date in the future.
  - **Running it again:** a row with an email already in the database is skipped and reported as already there, so the script can run again after the sheet is fixed.
  - **Safety:** without `--write` it only prints the report. With `--write` it writes one person at a time, all or nothing for each, and in the MVP only to the local stack (a `localhost` or `127.0.0.1` URL); writing to BAN's own project is decided at go-live. The report gives counts, and row numbers with reasons, never a name, an email or a phone number, so it can be pasted into a chat.
  - Imported members sign in with either email: they don't apply or pay again until their end date. The real export is only ever run by Andrei, on his machine, from outside the repo, and never reaches the demo.
  - **Nobody is contacted.** The import writes nothing to the outbox and sends nothing. An imported member sees the platform only if they ask for a sign-in link themselves. Whether the real list is imported at all, and how members are told, is the board's decision at go-live. Each imported person gets one `audit_log` row (action `import`).
  - **Known gap, for go-live:** subscriptions already in BAN's Stripe account carry no `person_id`, so their renewals don't reach the right person yet. Linking them belongs with the payments step, planned after the testers' feedback.

## Production requirements (proposed)

From the board testers' feedback (Andrei's notes, 2026-12-18). All are **Proposed**: nobody builds them until Andrei agrees the text. They come in phases, by what each depends on. Phase 1 needs nothing from anyone else. Items that need an API, an account or a board decision are under "Later" below.

Every requirement that adds personal data also covers the data download and account deletion (R13), and the import (R23) where the members list has that column.

### Phase 1: profile data and admin pages

- **R26. First name and surname.** The apply form (R1), Add member (R6), the profile (R10), the admin pages, the CSV exports (R20) and the emails (R22) use a first name and a surname in place of one full name. Existing people are split once by the migration, the last word becoming the surname, and an admin can correct it (Andrei, 2026-12-18). Emails greet by first name. The import (R23) already reads "First names" and "Surname" separately. Replaces the line in R1 that leaves the split out.
  - Done when: an application with first name and surname stores both, admins and the CSV exports show "First Surname", my-data has both, and an empty first name or surname is refused.
  - Open: is a surname required for everyone? Some people have one name.
- **R27. Current location, nationality and birth date.** Asked on the apply form and on Add member, shown in the review queue, editable by the member (R32). All three are required (Andrei, 2026-12-18). Location is a city and a country; nationality is a country from a list. For the birth date the year and month are required and the day is optional. The consent text (R1) says why each is kept. Replaces the line in R1 that leaves citizenship out.
  - Done when: an application without location, nationality, or birth year and month is refused; one without a day is accepted; the fields are shown to admins, in my-data, and cleared when the account is deleted (R13).
  - Open: what BAN uses nationality and birth date for, which the consent text must say. Andrei is asking the president. Until then the consent text uses this placeholder, word for word (Andrei, 2026-12-18): "[PLACEHOLDER: reason to be confirmed by the board] BAN keeps your nationality and birth date to know its members better." The placeholder is replaced before real members see it: the pull request that builds R27 adds to the go-live steps in docs/deploy.md that no consent text may contain "PLACEHOLDER".
- **R28. Consent on Add member.** Add member (R6) has a required checkbox: "I have this person's written consent to add them." Ticking it writes a consent row naming the admin, and the audit log (R21).
  - Done when: Add member is refused without the tick; with it, the consent row and the audit row exist.
- **R29. Admin side menu.** The admin pages share one menu on the left: Dashboard, Applications (the review queue, R4), Members, To do, Outbox, Audit. Events joins it in Phase 2.
  - Done when: every admin page shows the menu, and each link opens its page.
- **R30. Members list.** The members table (R17) gets a filter by status, with the board's words next to the platform's (`accepted` is "payment pending", Andrei, 2026-12-18), and shows 50 people a page. It stays a list: each row opens the member's page (R31), where all editing happens.
  - Done when: each filter returns only people in that state; with 500 synthetic people the list loads 50 at a time; a row opens that person's page.
  - "Paused" and other new statuses wait for the board (see Later; Andrei, 2026-12-18).
- **R31. Member page and payments page.** Each person has a page at `/admin/members/<id>`, opened from the members list: details, emails, local groups, the group and community ticks (R18), suspend and reactivate (R19). Recording a payment and setting the end date (R6) move to `/admin/members/<id>/payments`. The search by email on `/admin/people` is replaced by these pages.
  - Done when: a payment recorded on the payments page shows on the member page and in the audit log; the member page has no payment form; an email address never appears in an admin URL.
- **R32. My Account.** A button at the top right, with the member's first name, opens My Account. It replaces the Profile page (R10) and adds: location, nationality and birth date (R27), a LinkedIn profile URL, an Instagram profile URL and the BEST Private Area link, all editable. The membership, its end date and the payments stay on the Membership page.
  - Done when: each field saves and shows after a reload, and appears in my-data (R13).
- **R33. Add an email.** A member adds an email in My Account. It can sign in only after the member opens a link sent to that address, valid for 24 hours. Replaces the R10 rule that a member can't add an email, which held only because the platform sent no email then.
  - Done when: a new email can't sign in before its link is opened, can after, and an expired or reused link is refused; an address that belongs to another person is refused with the same answer as a new one, so it reveals nothing.

### Phase 2: events

Free events only. Paid events wait for BAN's Stripe (Later).

- **R34. Events for admins.** An Events page in the admin menu. An admin creates an event with a title, a start and an end, where, a description and a cover image, keeps it as a draft and publishes it. The dashboard (R16) lists the published events still to come.
- **R35. Events for members.** Active members see the published events still to come and open each event's page, with its cover image and description. They register, or cancel their registration, with one click.
- **R36. My Events.** A tab of the members' Events page: the events the member registered for that are still to come, and the past events they attended. An admin marks who attended, after the event.
- Done when (Phase 2): a published event shows to members and on the dashboard and a draft does not; a registration shows under My Events; once the admin marks attendance it shows under past events; a person who is not an active member sees no event.
- Open: members only at first? Event emails (registered, reminder)?

### Phase 3: members directory and interest groups

Depends on Phase 1 (the fields to show) and Phase 2 (a group's meetings are events).

- **R37. Privacy settings.** In My Account: appear in the members directory; show my WhatsApp number; show my email. All three off until the member turns them on.
- **R38. Members directory.** Active members search the members who chose to appear, by name, and filter by local group, country and interest group, 25 a page. It shows only what each member made visible.
- **R39. Interest groups.** Admins create interest groups. Members see them, join or leave, see who else is in them (by the rules of R37) and their events still to come.
  - Open: are interest groups the mailing lists of R11, or separate groups that may have a mailing list or WhatsApp group?
- **R40. Channels overview for admins.** The members list (R17, R30) also shows each person's interest groups, next to the mailing lists and WhatsApp it shows today. This is the overview Andrei preferred to a "Needs you" ticket box.
- Done when (Phase 3): a member who has not turned on R37 never appears in the directory or in a group's member list, and a hidden number or email is never in a page sent to another member.

### Later: needs an account, an API or a board decision

Not numbered until they are specified.

- **Sign-in with LinkedIn or Facebook.** Needs developer apps owned by BAN, and a design that keeps R9a: sign-in accounts never hold a real address. See ADR-013.
- **New statuses** such as paused or fees due: after the board answers on a grace period ([go-live-decisions.md](go-live-decisions.md), question 1) and says what "paused" means.
- **BAN's Stripe account, linking Stripe customers and past payments** (R24 and R25, text in PR 48), with the move to the real database. Paid events follow.
- **Connecting the BEST Private Area:** BEST has no known API. Until it has one, the optional link (R1) stays.
- **Vouching by three members:** each named member gets a link to confirm. Low priority (Andrei, 2026-12-18); needs the directory (R38). WhatsApp messages need the WhatsApp Business API, so email first.
- **Dropped: a "Needs you" ticket box** on the dashboard (Andrei, 2026-12-18): hard to build robustly and to extend as automations grow. R40 and the to-do lists (R18) cover it.

## Milestones

Each milestone is small enough for one or two sessions and ends with something that can be shown. Work them in order; every milestone lists the requirements it covers. The production phases (R26 to R40) become milestones M8 onwards once Andrei agrees their requirements.

**M0. Project skeleton**
- Next.js app, Supabase client, `.env.example` with every variable name and no values, Vitest set up, one passing test.
- A GitHub Actions workflow (`.github/workflows/checks.yml`) that runs on every pull request and every push, with no secrets and no services, five steps:
  1. **Lint:** `npm run lint`.
  2. **Types:** `npm run typecheck` (`tsc --noEmit`).
  3. **Tests:** `npm test`.
  4. **Build:** `npm run build`, with placeholder environment values.
  5. **Secret scan:** fails if anything in the repo looks like a key: `sk_live_`, `sk_test_`, `rk_live_`, `rk_test_`, `whsec_`, or a Supabase service-role key. Use gitleaks (free for personal repos) or a plain `grep` step, whichever is lighter; `.env.example` with empty values must pass.
- Done when: `npm run dev`, `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` all work on a fresh clone; the workflow is green on the M0 pull request; the secret scan, run locally (`npm run scan:secrets`) on a temporary untracked file with a fake `sk_test_` key, fails, and the output is pasted in the pull request; the file is never committed and no extra branch is created.

**M1. Data model and synthetic data**
- The tables of the data model ([ADR.md](ADR.md), "System reference"), with row-level security, as SQL migrations in `supabase/migrations/`, run on the Supabase local stack (ADR.md, "Where the database runs").
- A seed that creates about 50 synthetic people with the mess found in BAN's files (see "BAN's membership admin files"): a personal and a BAN email for one person, phones without `+` or with `00`, local groups spelled two ways, payments by Stripe and by bank transfer, one of 9.79 and one of 20 covering two years. It covers every status, including an expired member, a suspended one and one who expires tomorrow. It also creates one admin, the made-up mailing lists and the local groups. The seed is `supabase/seed.sql`; if a script generates it, the generated file is committed.
- `npm run db:reset` is the one command: it runs `supabase db reset`, which recreates the database from the migrations and loads the seed.
- The "is active" rule lives in two places, kept identical: a SQL function that the row-level security policies use, and a TypeScript function that the app uses. Both are tested against the same list of cases: every row of the Statuses table, the day the end date passes, and an end date exactly now.
  - The TypeScript tests run in `npm test`, so they run in CI.
  - The SQL tests (the function and a few row-level security checks: a member can't read another member's row, an admin can) run with `npm run test:db`, locally against the local stack. They are not in CI yet.
- Housekeeping from M0:
  - fill `.env.example` with every name from "Environment variables" (ADR.md);
  - rename `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
  - add `sb_secret_` to the secret scan, with a test. As in M0, a prefix counts only when key material follows it, so the names written in these docs pass.
- Done when: on a fresh clone with Docker running, `npm ci` then `npm run db:reset` creates the tables and loads the seed with no errors; `npm test` and `npm run test:db` pass; the CI checks are green; the pull request pastes the output of `npm run test:db` and the row counts per table after the seed.

**M2. Apply and review** (R1–R4, R9, R9a, R22)
- The application form, the review queue with accept and reject, the outbox and its view for admins.
- Magic-link sign-in for admins only (R9, R9a), so the queue and the outbox have a real login. Turn on the local mail catcher (`local_smtp`) in `supabase/config.jsonc`. Every admin page and every admin action checks on the server, on each request, that the signed-in person has the `admin` role. No test login, no bypass and no "dev mode" switch: tests sign in through the real flow or call the server functions with a signed-in admin. Members' sign-in and the status pages (R7, R8) stay in M3.
- Fixes from the M1 review (2026-12-05). Each goes in a new migration; never edit M1's migration.
  - **Helper functions are not public.** Revoke `execute` from `anon` on `current_person_id`, `is_admin` and `person_is_active`. Today anyone without a login can ask the API whether a person ID belongs to an active member. `authenticated` keeps `execute`, because the row-level security policies call these functions.
  - **The rejection reason is for admins only (R4).** A person can read their own application row, and row-level security can't hide one column. Drop `applications.rejection_reason`; the reason goes only in `audit_log`, with the reject action, which only admins read.
  - **Workflow housekeeping.** In `.github/workflows/checks.yml`, rename the build's `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and move `actions/checkout` and `actions/setup-node` to versions that run on Node.js 24 (GitHub warns that v4 targets Node.js 20). Andrei approved this workflow change on 2026-12-05; say so in the pull request. Nothing else in the workflow changes: no services, no secrets, the same five steps.
- Done when: a new application appears in the queue; "no" to "BEST alumnus" still sends the application, marked for the admin, but only with the "how are you connected" answer; a non-LinkedIn URL stops the form; applying twice with one email creates one person, shows the same page as the first time and puts the "already applied" email in the outbox; accepting and rejecting each put the right email in the outbox; the seeded admin asks for a link, finds it in the mail catcher, signs in and sees the queue; someone not signed in, or signed in without the `admin` role, can't open the queue, the outbox or an admin action; asking for a link for an unknown email shows the same page and sends nothing; `npm run test:db` shows that `anon` can't call the three helper functions and that an applicant can't read the reason they were rejected; the CI checks are green with the renamed key and without the Node.js 20 warning.

**M3. Pay and the sign-in gate** (R5–R9, R14, R15)
- Magic-link sign-in for everyone who may sign in (admins have it since M2), the Pay page, Stripe Checkout, the webhook, the "not active" page with Renew, add or extend by hand.
- Done when: an `accepted` person pays with a test card and becomes an active member with the right end date; nobody else can reach Checkout; the same member with yesterday's end date is refused and can renew; applied, rejected and suspended people see only their status page; a repeated webhook event changes nothing; the welcome email is in the outbox.

**D. Online demo** (the deploy; no new requirements)
- The site on Vercel at a `vercel.app` address, its database in a hosted Supabase project, payments in Stripe's test mode. The board can try it, and the Stripe test left over from M3 runs against real Stripe.
- Grok does the setup through the Supabase, Vercel and Stripe connections Andrei signed in to in Grok Build. It creates projects inside those accounts and no new account. A secret goes from one service's settings straight into another's, never into the repo, a pull request, a commit or a chat. The one secret Grok can't reach, the mail sender's password, Andrei types into Supabase himself.
- **Supabase** (free plan, Frankfurt):
  - The migrations and the seed, pushed once: `npx supabase link`, then `npx supabase db push --include-seed`. The demo holds synthetic people only, plus Andrei's test addresses (below); never real BAN data.
  - Auth, as in `supabase/config.jsonc`: the Site URL is the `vercel.app` address; the one redirect URL is `<site>/auth/confirm`; new sign-ups are off. Sign-in mail does not use Supabase's mailer (M7). `supabase/templates/magic_link.html` and `smtp_max_frequency` (`max_frequency` in `supabase/config.jsonc`) were for the old path, which called `generateLink` and then `signInWithOtp`. That path is gone, so neither applies to sign-in.
  - **Sign-in mail uses the app's SMTP settings** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`), the same ones as the outbox (R22). It is not gated by `SEND_EMAILS`. Mailpit locally, the demo Gmail on the demo. The text is in `docs/emails.md`. For the demo: a Gmail account with an app password (`smtp.gmail.com`, port 587), sender name "BAN members (test)", 30 emails an hour. A Gmail made only for the demo is safer than Andrei's own, because an app password opens the whole mailbox. Andrei creates it.
  - The first admin is added by a command, never through the website (R9): in the SQL editor, Andrei adds an address he receives to the seeded admin (person 1, `20000000-0000-4000-8000-000000000001`) as an `emails` row of kind `personal`. Gmail's plus addresses (`name+admin@gmail.com`, `name+pay@gmail.com`) land in one inbox, so one inbox covers the admin and the test applicant below.
- **Vercel** (free plan): a project from this repo, production branch `main`. The functions run in Frankfurt (`fra1`, set in `vercel.json`), next to the database. The environment variables go in the Production environment only, so preview builds of unmerged branches never get a secret key. Previews are public like the production site, but without the variables they can't reach the database or Stripe. `NEXT_PUBLIC_SITE_URL` is the production address. `WHATSAPP_INVITE_URL` holds a made-up link in the demo (since M4).
- **Stripe** (the "BEST Alumni Network sandbox", test mode): its `sk_test_` key in Vercel; `npm run stripe:setup` once; a webhook endpoint `<site>/api/stripe/webhook` for `checkout.session.completed`, `invoice.paid` and `customer.subscription.deleted`, with its signing secret in Vercel.
- **The real Stripe test**, in a browser, on the online site, with the test card 4242 4242 4242 4242. It covers what M3 could not test locally: the app's Pay button, cancelling a replaced subscription, and Stripe delivering to our webhook.
  1. The admin address asks for a link, gets it in the inbox, signs in, and sees the queue and the outbox.
  2. Apply with the second address; the admin accepts; the "accepted" email is in the outbox.
  3. The second address signs in, sees the Pay page and pays. The person is an active member with an end date a year on and a member number; the welcome email is in the outbox; Stripe's webhook log shows 200 for every delivery.
  4. Opening `/pay` again, from Back or a second tab, opens no second Checkout.
  5. Renew, run after step 6, when no subscription is live: R5 refuses Renew while one is, and moving the end date changes only our database. The admin moves the member's end date to yesterday. The member signs in, sees Renew and pays again: the person is active again, the end date is a year on, and "renewed" is in the outbox. Then a second subscription is made for the same customer in Stripe (`ban_yearly`, `metadata.person_id` set, charged at once). Our webhook cancels the Renew subscription in Stripe, and its `customer.subscription.deleted` changes nothing and sends no "membership ended" email, because the person is active. Last, the remaining subscription is cancelled in Stripe, so the sandbox has none live.
  6. Cancelling the new subscription in Stripe's dashboard arrives with 200; the stored subscription ID is cleared, and the person stays active until the end date.
  7. Resending one delivered event from Stripe's dashboard returns 200 and changes nothing.
- **From then on:** Vercel deploys `main` a few minutes after every merge. A pull request that adds a migration needs `npx supabase db push --remote` (without the seed) on the hosted project right after its merge, or the new code meets the old tables; whoever merges asks Grok or Claude to run it. With the Supabase CLI this repo uses (3.5.0), a plain `npx supabase db push` updates the local stack, not the demo, so `--remote` is required. Run `npx supabase db push --remote --dry-run` first: it must list only the new migration. Run by an agent, the push also needs `--yes`. The seed reaches the hosted project only once: refreshing the demo data takes `npx supabase db reset --linked`, which wipes everything, the admin address and the test payments included. A free Supabase project pauses after a week without use; Andrei restores it from the dashboard.
- Done when: the site opens at its `vercel.app` address; the admin signs in with a link from a real inbox; the seven test steps pass; no secret is in the repo, the pull request or a chat; the pull request adds `docs/deploy.md` with what was set up (project names, addresses, the settings above, never a key) and the result of each test step.

**M4. Member area** (R10–R13)
- Profile, mailing lists, the WhatsApp link, the Customer Portal, data download, account deletion.
- Done when: a member changes their lists and sees it saved; only active members see the WhatsApp link; after deletion, nothing personal of theirs is left except anonymous payments.
- From the M3 review, done in part 2: account deletion cancels the person's Stripe subscriptions first and clears the stored customer IDs. A late Stripe event for a deleted account answers 200 and writes no email; an event for a `person_id` that is not in `people` is stored and logged like an event that isn't ours, not answered 500.

**M5. Admin area** (R16–R21)

Split in three parts:
- Part 1, merged: the members table (R17), the CSV of active members (R20) and the audit view (R21).
- Part 2, merged and tested on the demo: the to-add and to-remove lists with ticks (R18), and suspend and reactivate (R19). It also changes account deletion (R13): what the person is still in stays on "to remove".
- Part 3, merged: the dashboard (R16).

- Done when: an admin can answer "who is a member today, until when, and who must be added to or removed from each list and from WhatsApp?" from the admin area alone.

**M6. Import existing members** (R23)
- Part 1, merged: the dry run (`npm run import:members -- <csv>`) reads and checks the list and prints the report; it writes nothing.
- Part 2, merged and tested on the local stack: `--write` adds the `import_member` function and writes one person at a time, only to a `localhost` or `127.0.0.1` URL. The sample creates 13 people, a second run creates none, and the member number sequence never moves backwards.

- Done when: `--write` on [samples/members-list-synthetic.csv](../samples/members-list-synthetic.csv) against the local stack creates exactly the people R23 allows, the report names the right rows and reasons, a second run creates nothing, and the tests cover every rule in R23.

**M7. The sign-in fix** (R9a; built, after the MVP, before go-live)
- Built. The migration, the send path and the tests are in the sign-in fix pull request. Andrei runs `npm run test:db` on the local stack before merge.
- Why now: before go-live the change touches only synthetic people and Andrei's test addresses. After, every member's Auth user would have to be migrated. It was waiting on real sending, which works since R22. Decided by Andrei, 2026-12-09.
- **Auth users never hold a real email.** Each `emails` row that has signed in gets its own Auth user with the internal address `<emails.id>@users.invalid`. It is one per email row, not one per person, so two emails of one person can both stay signed in (R9a). `person_auth_users` gains `email_id`, which references `emails (id)` and is deleted with it, so the app always knows which real address someone signed in with.
- **The server sends the link itself.** `requestSignInLink` keeps its checks (a known address, a person who may sign in), then creates or finds the Auth user for that email row, calls `auth.admin.generateLink({ type: "magiclink" })` for the internal address, and builds `NEXT_PUBLIC_SITE_URL` + `/auth/confirm?token_hash=<hashed_token>&type=magiclink`. `/auth/confirm` doesn't change. `signInWithOtp` is no longer called, and Supabase's magic-link template is not used.
- **How the link email goes out.** It is sent at once by SMTP with the settings in R22 (Mailpit locally, the demo Gmail on the demo). The text is in `docs/emails.md`, next to the others. It is **not** written to the outbox: admins can read the outbox, and a live link there would let them sign in as the member. It is not gated by `SEND_EMAILS` either, because it only ever goes to the address that just asked for it, as Supabase sends it today. If SMTP isn't configured or the send fails, the page still gives the same answer and the server logs the error without the address.
- **The answer never waits for the work.** The sign-in action answers at once and does the lookup, the Auth user, the link and the send afterwards (`after()` from `next/server`, as the outbox already does). Otherwise a known address answers a second later than an unknown one, and the response time alone tells whether an address is known.
- **A limit per address.** Supabase no longer limits how often an address gets a link, so the server does: at most one link per email row a minute and five an hour, for example with a `last_link_sent_at` on `emails` or a small table. Past the limit nothing is sent and the page says the same thing. Without this, anyone could flood a member's inbox from the sign-in page.
- **Everything that matched the Auth user by its email** now goes through `person_auth_users.email_id`:
  - `readPersonState` (the person, and `session.email` as the real address, which Checkout and email removal use);
  - `member_remove_email` (which address you are signed in with, and which Auth user to delete);
  - `member_delete_account`, in its latest version from M5 (which Auth users to delete).
- **Migration.** One migration adds `email_id`. It deletes every existing link and Auth user that has a real address, so everyone signs in again once, which is fine before go-live. The seed keeps working. No SQL comment uses an apostrophe (AGENTS.md).
- **Clean-up.** `supabase/templates/magic_link.html` and the `max_frequency` workaround in D are no longer needed for sign-in; say so in `docs/deploy.md` and in D. After the merge, the migration is pushed to the demo (`db push --remote`).
- Done when, on the local stack, with `test:db` passing:
  - the public API (`POST /auth/v1/otp` with the publishable key) answers exactly the same, status and body, for an address of an active member, an admin, a cancelled person and an unknown address;
  - no row in `auth.users` has an email outside `@users.invalid`, after the seed, after sign-ins, and after the migration on a database that had old Auth users;
  - an active member, an admin and an accepted applicant each get a link in Mailpit, sign in, and land on the right page (R8). A cancelled person and an unknown address get nothing, and the page says the same thing to all five;
  - two emails of one person are signed in at the same time; removing one signs out only that one and deletes only its Auth user; deleting the account deletes every Auth user of the person;
  - the sign-in action's answer doesn't wait for the lookup or the send (a unit test);
  - a second request within the limit sends nothing;
  - no sign-in link is ever in the outbox;
  - Checkout still gets the real email of the signed-in address.

## After the MVP (not yet requirements)

- An automatic check against BEST's member database instead of approval by hand.
- More real emails (the outbox ones are sent since R22): renewal reminder before the end date, a monthly digest to the board of who joined and who left.
- Syncing the Google Groups automatically.
- Inviting new BEST alumni to join as soon as they become alumni, only with their consent.
- A free guest level and a LinkedIn sync. Events are now proposed as R34 to R36.
- Visual design and logo: the board has a mock-up. Until then the UI stays plain.
- Going live: BAN's Stripe account and live mode, domain and hosting. The sign-in fix (M7) is built.
- A note for the BAN board on where the platform stands and what it must decide: [docs/go-live-decisions.md](go-live-decisions.md). The technical steps to go live are in [docs/deploy.md](deploy.md), "Going live".

## What needs other people (later)

| Needs | From | For |
|---|---|---|
| BAN's Stripe account (live keys, and an export of past payments) | the BAN president | going live, and cleaning up the real list |
| The 37 member numbers given to two people each, and the 4 emails used twice, in the members list | the BAN secretary | importing those members (R23) |
| Whether the 47 people marked Active whose end date has passed have paid | the BAN treasurer | their end dates, before a real import (R23) |
| Whether to import the real members list at all, and how members are told | the board | go-live (R23) |
| Where the BAN website and domain are hosted, and whether it can send email | the BAN president | going live, real emails |
| Which mailing list "Added to ML" in the members list means, and the real list names | the board | the lists and the to-do (R11, R18) |
| The permissions matrix (who may see what) | the BAN secretary | who becomes admin |
| Admin rights on BAN's Google Groups | the board | syncing mailing lists |
| Whether BEST's member database has an API or an export | someone technical at BEST | the automatic membership check |
| Who in BAN is responsible for GDPR | the board | consent texts, data retention |
| A `@bestalumni.net` mailbox that may send the demo's emails | the board | sign-in emails from BAN instead of a Gmail made for the demo |
