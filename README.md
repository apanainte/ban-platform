# BAN members platform (MVP)

A members platform for the BEST Alumni Network (BAN). BEST alumni apply on the website. An admin reviews each application. If it is accepted, the applicant pays a yearly membership through Stripe and becomes a member. Only members with a paid, current membership can sign in. Members choose their mailing lists and join the WhatsApp community. Admins see who is a member, until when, and who is on which list.

**Agents working in this repo (Claude Code, Grok Build, Grok Bot, Cursor, Gemini or any other) read [AGENTS.md](AGENTS.md) first.** It holds the git rules and the data rules.

Owner: Andrei Panainte. Time: about 2 hours a week, as a hobby. Status: M0 (project skeleton), M1 (data model and synthetic data), M2 (apply and review), M3 (pay and the sign-in gate), the online demo (D) and M4 (member area) merged; M4 tested on the demo in two parts: profile, lists, WhatsApp and Customer Portal, then my data and account deletion (2026-12-06). M5 (admin area) merged: part 1 (members table, active members CSV, audit view) and part 2 (suspend and reactivate, the to-add and to-remove lists) on 2026-12-07, part 3 (the dashboard) on 2026-12-09; part 2 tested on the demo (2026-12-09). M6 (import) merged in two parts on 2026-12-09: the dry run, then `--write` to the local stack. The MVP is complete. M7 (the R9a sign-in fix) merged and its migration pushed to the demo on 2026-12-09. The demo runs at https://ban-platform.vercel.app, with Stripe in test mode ([docs/deploy.md](docs/deploy.md)).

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
| Today an expired member stays active for a week, is deactivated after three months, and must then apply again. | Not copied: see "No grace period" in the decisions. |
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

- **R22. Outbox, and sending when it is on.** Every email is written to an `outbox` table, with its subject and body, and admins see it in the admin area. The texts are in [docs/emails.md](docs/emails.md), word for word, in BAN's voice. Since the MVP is complete, the server also sends each new outbox email by SMTP, right after the action that wrote it, when `SEND_EMAILS` is `true` and the SMTP settings are there (Andrei's decision, 2026-12-09). Each row shows its delivery: pending, sent, failed or skipped. Rows written before sending was added, rows left pending for more than an hour, and addresses on reserved domains (`example.com`, `.invalid`, `.test` and the like, used by the synthetic people) are skipped, never sent. A failed send is not retried and never undoes the action. Locally the emails land in Mailpit (`SMTP_HOST=127.0.0.1`, `SMTP_PORT=54325`, no login); on the demo they go through the demo Gmail sender, to Andrei's test addresses only. The emails:
  - application received;
  - already applied: where you are, with the right link (R3);
  - accepted: congratulations, one step left, the payment, with the link (R4);
  - rejected, polite and without the admins' reason;
  - welcome, after the payment: how to sign in, what membership gives, the mailing lists, the WhatsApp community, and a LinkedIn link left as a placeholder;
  - renewed;
  - membership ended.

### Existing members

- **R23. Import.** A script reads a CSV export of the "List of members" sheet in BAN's members list and creates people, emails and memberships. The header and the mess are in [samples/members-list-synthetic.csv](samples/members-list-synthetic.csv), with made-up rows. Andrei's decisions (2026-12-09):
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
  - **Known gap, for go-live:** subscriptions already in BAN's Stripe account carry no `person_id`, so their renewals don't reach the right person yet. Linking them, and importing past payments, is R24 and R25 (M8).

### Stripe and the members list (M8)

BAN's members already pay a yearly subscription in **BAN's own Stripe account** (an organisation account; board members sign in with their `@bestalumni.net` addresses). The platform so far uses Andrei's personal Stripe sandbox. These rules connect the two, so that each member's status follows their fees. They are built and tested in test mode on synthetic data and Andrei's sandbox, like everything else; running them on BAN's account and the real list is planned with the move to the real database.

- **R24. Linking Stripe customers to people.** A person can have several Stripe customers: the one our Checkout creates (`people.stripe_customer_id`, R5) and any number found in BAN's account. A new table `stripe_customer_links` holds the extra ones: Stripe customer ID (unique: one customer belongs to one person), person, how it was linked (`script` or `admin`), by whom and when.
  - **The webhook finds the person** from the `person_id` metadata as today, and when there is none, from the event's customer: `people.stripe_customer_id` or `stripe_customer_links`. Everything in R14 and R15 then applies unchanged: the end date never moves backwards, a repeated event changes nothing, a payment for a suspended or cancelled person is recorded and changes nothing else. A customer that is linked to nobody is still an event that isn't ours (stored, logged, 200).
  - **Only membership payments count.** BAN's account may hold other products. An `invoice.paid` found through a link counts only if one of its lines is a membership price: the price with lookup key `ban_yearly`, or a price ID listed in `STRIPE_MEMBERSHIP_PRICE_IDS` (comma-separated, not a secret), for the prices BAN used before. Any other invoice is stored and logged like an event that isn't ours.
  - **Linked customers count everywhere stored customers count:** a live subscription of a linked customer blocks a second Checkout (R5), and suspending (R19) or deleting the account (R13) cancels it.
  - **The script.** `npm run stripe:link -- <subscriptions.csv>` reads a subscriptions export from the Stripe dashboard. It never calls the Stripe API. It matches the export's customer email, in lower case, against `emails`:
    - one person: linked;
    - no person, two or more people, a customer already linked to someone else, or a person who already has a live subscription on another customer: not linked, with the reason in the report.
  - The header comes from a real export of the sandbox, which has the same columns as BAN's account; the synthetic sample is `samples/stripe-subscriptions-synthetic.csv`, made-up rows only.
  - **By hand.** On the person's page (`/admin/people`) an admin sees every linked customer, adds one by its ID with a required note, and removes one. Each writes `audit_log`. This is how the rows the script left out are settled.
  - **Safety, as in R23:** without `--write` it only prints the report; with `--write` it writes only to the local stack in M8. The report gives counts, and export row numbers with reasons, never a name, an email or a Stripe ID. Linking writes nothing to the outbox and nothing to Stripe.
- **R25. Past payments.** `npm run stripe:payments -- <invoices.csv>` reads an invoices export (with its line items) from the Stripe dashboard. For each paid invoice of a linked customer that has a membership line (R24):
  - a `payments` row: method `stripe`, amount, currency, paid date and the invoice ID. An invoice ID already in `payments` is skipped, so it can run again;
  - the end date becomes the **end of the membership line's period** (`lines[].period.end`), never the invoice's own `period_end`, which for a renewal is the period before. It only moves forward, as in R14;
  - the live subscription (status `active`, `trialing` or `past_due` in the export) is stored on the membership, so R5, R13 and R19 see it;
  - a person who has no membership row yet (in the platform, never imported) gets none from this script: they are reported, and an admin decides.
  - **The report, for the treasurer:** counts of payments added and skipped, end dates moved forward, and people whose end date in the members list and in Stripe differ by more than a month, either way; plus export row numbers and reasons, never a name, an email or a Stripe ID. Same safety as R24: dry run by default, `--write` only to the local stack in M8, nothing in the outbox, nothing to Stripe.

### Decisions behind the MVP (2026-12-05)

- **Approval first, then payment.** Nobody pays before an admin accepts them, so a rejection never needs a refund.
- **No guest level in the MVP.** Only active members sign in. A free guest level that invites people to upgrade can come later.
- **A Stripe subscription**, not a one-off payment, so renewals and failed cards follow from Stripe.
- **No grace period.** Access ends on the end date, and an expired member can renew at any time without applying again. If BAN's board wants a grace period, it is one setting added later.
- **Lists and WhatsApp are recorded and reconciled by hand**, not synced. Syncing with Google Groups needs BAN's Google admin rights; WhatsApp has no API for this.

## Stack (confirmed by Andrei, 2026-12-05)

- **Next.js** (App Router, TypeScript), hosted on **Vercel** (free plan, `*.vercel.app` address). The free plan is for personal, non-commercial use: it fits the demo, and hosting for going live is decided then (After the MVP).
- **Supabase**: Postgres and Auth (magic link), project in the **EU (Frankfurt)** region. Row-level security on every table.
- **Stripe** in test mode: Checkout in subscription mode, the Customer Portal, a webhook.
- **Vitest** for tests.
- **GitHub Actions** for the checks on every pull request (free minutes of a private repo).

### Where the database runs

- **While building (M1 onwards): the Supabase local stack** on Andrei's Mac. The Supabase CLI is an npm dev dependency (`npx supabase …`), and it runs in Docker. No Supabase account is needed for this.
- **For the online demo: a hosted Supabase project** on the free plan, in Frankfurt, set up in step D. It sends sign-in emails through our own SMTP sender, not Supabase's built-in mail (see D).
- The CI checks stay as they are: no database and no services. Tests that need the database run locally (see M1).
- **Sign-in emails while building** land in the local stack's mail catcher (Mailpit, `local_smtp` in `supabase/config.jsonc`, at `http://127.0.0.1:54324`), not in a real inbox. Nothing is really sent.

### Environment variables

`.env.example` lists every name below with an empty value. The values live only in `.env.local` (gitignored) and in Vercel's settings, in the Production environment only (see D). For the local stack they come from `npx supabase status`. A secret is read only in server code and never gets a `NEXT_PUBLIC_` prefix.

| Name | What it holds | Secret | First read in |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project URL | No | M0 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The Supabase publishable key (`sb_publishable_…`). It replaces `NEXT_PUBLIC_SUPABASE_ANON_KEY` from M0. | No | M1 |
| `SUPABASE_SECRET_KEY` | The Supabase secret key (`sb_secret_…`). It bypasses row-level security, so only trusted server code uses it. | Yes | M2 |
| `NEXT_PUBLIC_SITE_URL` | The site's address (`http://127.0.0.1:3000` locally, the `vercel.app` address online). Required: every link in an email and every Stripe return page is built from it, never from the request's `Host` header, and the server fails if it is missing. | No | M2 |
| `STRIPE_SECRET_KEY` | Stripe test secret key (`sk_test_…`, never `sk_live_`) | Yes | M3 |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret (`whsec_…`) | Yes | M3 |
| `STRIPE_MEMBERSHIP_PRICE_IDS` | Older Stripe price IDs that are also BAN membership, comma-separated; empty in the sandbox (R24) | No | M8 |
| `WHATSAPP_INVITE_URL` | The WhatsApp community invite link; a made-up one in the demo | Yes | M4 |
| `SEND_EMAILS` | `true` turns on real sending of outbox emails (R22); anything else keeps them in the outbox only | No | R22 |
| `SMTP_HOST`, `SMTP_PORT` | The SMTP server: `127.0.0.1` and `54325` for Mailpit locally, `smtp.gmail.com` and `587` on the demo | No | R22 |
| `SMTP_USER`, `SMTP_PASSWORD` | The SMTP login; empty for Mailpit. On the demo, the demo Gmail address and its app password | Yes (password) | R22 |
| `EMAIL_FROM` | The sender, such as `BAN members (test) <address>`. Gmail sends only from its own address | No | R22 |

The Stripe price is found by its lookup key, `ban_yearly`, written in the code: it is not a secret. `npm run stripe:setup` (reads `.env.local`) creates the product "BAN membership" and that yearly €10 price if they are missing, and since M4 the Customer Portal configuration the profile page opens: card update, cancel at the end of the period and invoice history on, plan changes off. It finds that configuration by its metadata (`ban: member_portal`), so it is safe to run twice. Every Stripe call, the setup included, refuses a key that doesn't start with `sk_test_`. The build needs no Stripe variables.

`npm run test:db` reads `.env.local` for the local stack's keys and `NEXT_PUBLIC_SITE_URL`; without that file every database test fails. They expect the data as `npm run db:reset` leaves it, on any later day too: run the reset again after using the local site by hand, because sign-ins and exports add rows the seed test counts.

### Data model

| Table | What it holds |
|---|---|
| `people` | One row per person: member number (sequential, kept from BAN's list on import), name, WhatsApp number (E.164), LinkedIn URL, BEST Private Area link, BEST alumnus (yes or no), how they are connected (if not an alumnus), admin note, the Stripe customer ID (stored at the first Pay click) |
| `person_auth_users` | Which Supabase Auth user belongs to which person: one Auth user per email (since M3) |
| `applications` | The application: date, status, which admin reviewed it and when. The rejection reason is only in `audit_log`, which only admins read |
| `emails` | Several per person, one primary; the sign-in identity. Each has a kind: `personal` or `ban` (an @bestalumni.net address) |
| `memberships` | Status (see Statuses), start date, end date, source (`stripe`, `manual`, `import`), Stripe customer and subscription IDs, a replaced subscription still to cancel in Stripe |
| `payments` | Method (`stripe`, `bank_transfer`, `manual`), amount (any, such as 9.79 or 20), currency, date, the Stripe invoice ID (required for `stripe`) or bank reference |
| `local_groups`, `person_local_groups` | Local BEST groups, with their other spellings, several per person. A typed name the platform does not know is added (R1) |
| `roles` | Who is an admin |
| `consents` | What the person agreed to, the text version, when |
| `mailing_lists`, `list_subscriptions` | The lists; per person and list: wants it, is in the group, dates |
| `whatsapp` | Per person: invite opened (date), in the community (date, ticked by which admin) |
| `pending_removals` | What a deleted account is still in (since M5): the mailing list (empty for the WhatsApp community) and the one email or number to remove. No link to the person. Admins read it; only the database functions write it |
| `outbox` | Every email the platform would send: to, template, subject, body, date |
| `audit_log` | Every admin action |
| `stripe_events` | IDs of processed webhook events, so a repeated event is ignored |

**Table privileges (since M2).** `anon` may only read; row-level security decides which rows. `authenticated` gets only the writes a policy allows: in M2, update `applications` and insert into `outbox` and `audit_log`. A table created later gets only `select` for both. A migration that adds a policy for a new write also grants that write, or the write fails with "permission denied".

**Database functions (since M3).** A write that touches several tables goes through one `security definer` function. The admin ones (set the end date, record a payment, add a member, and since M5 suspend, reactivate and the three ticks) check `is_admin()` themselves and write `audit_log`; `authenticated` may call them. The ones only server code calls (`apply_stripe_event`, `clear_pending_subscription_cancel`, `link_auth_user`, `remember_stripe_customer`) are for the service role only. A new function revokes `execute` from `public` and `anon`, since Supabase grants it by default.

## Milestones

Each milestone is small enough for one or two sessions and ends with something that can be shown. Work them in order; every milestone lists the requirements it covers.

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
- The tables above, with row-level security, as SQL migrations in `supabase/migrations/`, run on the Supabase local stack (see "Where the database runs").
- A seed that creates about 50 synthetic people with the mess found in BAN's files (see "BAN's membership admin files"): a personal and a BAN email for one person, phones without `+` or with `00`, local groups spelled two ways, payments by Stripe and by bank transfer, one of 9.79 and one of 20 covering two years. It covers every status, including an expired member, a suspended one and one who expires tomorrow. It also creates one admin, the made-up mailing lists and the local groups. The seed is `supabase/seed.sql`; if a script generates it, the generated file is committed.
- `npm run db:reset` is the one command: it runs `supabase db reset`, which recreates the database from the migrations and loads the seed.
- The "is active" rule lives in two places, kept identical: a SQL function that the row-level security policies use, and a TypeScript function that the app uses. Both are tested against the same list of cases: every row of the Statuses table, the day the end date passes, and an end date exactly now.
  - The TypeScript tests run in `npm test`, so they run in CI.
  - The SQL tests (the function and a few row-level security checks: a member can't read another member's row, an admin can) run with `npm run test:db`, locally against the local stack. They are not in CI yet.
- Housekeeping from M0:
  - fill `.env.example` with every name from "Environment variables";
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

- Done when: `--write` on [samples/members-list-synthetic.csv](samples/members-list-synthetic.csv) against the local stack creates exactly the people R23 allows, the report names the right rows and reasons, a second run creates nothing, and the tests cover every rule in R23.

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

**M8. Stripe and the members list aligned** (R24, R25; after the MVP, before go-live)
- Why: the board's concern is that each member's status follows their fees. Today BAN's existing subscriptions renew in Stripe and reach nobody on the platform (R23, known gap). Decided by Andrei, 2026-12-09.
- **Part 1, code: linking** (R24). The `stripe_customer_links` table and its database function (service role for the script, `is_admin()` for the admin page), the webhook's lookup by customer, the membership-price check, R5, R13 and R19 counting linked customers, `npm run stripe:link`, the linked customers on `/admin/people`, the synthetic sample, `STRIPE_MEMBERSHIP_PRICE_IDS` in `.env.example`. One migration; no SQL comment uses an apostrophe.
- **Part 2, code: past payments** (R25). `npm run stripe:payments`, its synthetic sample, the report.
- **Part 3, not code: cleaning up the members list**, which can start now, with the BAN secretary and treasurer, from [docs/members-list-cleanup.md](docs/members-list-cleanup.md). It holds counts only.
- **Out of scope for M8: BAN's Stripe account and real data** (Andrei's decision, 2026-12-09). M8 is built and tested only on synthetic people and Andrei's own Stripe sandbox, on the local stack and the demo. Moving to BAN's organisation Stripe account, live mode and running R23 to R25 on the real list are planned together with the move to the real database. Notes for that plan:
  - only board members reach BAN's Stripe account, so a board member with admin rights adds Andrei as a team member with the Developer role; nobody shares a password or a key in a chat;
  - the price BAN uses today gets the lookup key `ban_yearly`, so Checkout and the existing subscriptions share it, and older membership prices go in `STRIPE_MEMBERSHIP_PRICE_IDS`;
  - BAN's test mode (a sandbox) holds no real customers, so the D test steps run there first; live mode needs its own pull request, because AGENTS.md forbids live keys and the code refuses them today;
  - the exports (customers, subscriptions, invoices with line items) come from a board member to Andrei only, never into the repo, a pull request, a chat or the demo.
- **Works on any Stripe account by configuration only.** The M8 code must run unchanged on BAN's account and the real database later. So it hard-codes no Stripe ID, product, price, amount or currency: the price comes from the lookup key `ban_yearly` and `STRIPE_MEMBERSHIP_PRICE_IDS`, the keys and webhook secret from the environment. The scripts find export columns by their header names, not by position, stop with the list of missing columns if one is missing (Stripe lets the person exporting choose columns), and `docs/stripe-exports.md` says which columns to tick for each export. M8 adds no new test-mode check of its own: its scripts and webhook use the existing shared ones (the `sk_test_` key check, the webhook's live-event check, the local-stack-only `--write`), so the go-live pull request changes those in one place each and nothing in M8.
- **Where it runs does not matter.** The links, payments and end dates live in the database (Supabase, which stays under the go-live proposals); the scripts run on Andrei's Mac with Node.js and need no hosting; the webhook is a plain Next.js route. M8 uses nothing that only Vercel has: no Vercel cron, edge runtime, KV, `@vercel/*` package or `VERCEL_*` variable, and no new setting in `vercel.json`. The webhook makes its database changes before it answers Stripe, not in `after()`, so it doesn't depend on how a host keeps running work after a response. Moving the app from Vercel to Google Cloud Run later changes only the webhook URL in Stripe and its signing secret.
- Done when, on the local stack with `test:db` passing and in test mode:
  - `stripe:link` on the synthetic sample links exactly the unique matches, and the report names the rows left out with the right reasons; a second run links nothing new;
  - an `invoice.paid` without `person_id`, for a linked customer and a membership price, moves the end date and writes "renewed"; the same event for a non-membership price, or for an unlinked customer, changes nothing and answers 200; a repeated event changes nothing;
  - a linked customer with a live subscription blocks Renew, and suspending the person cancels it in the sandbox;
  - an admin links and removes a customer on `/admin/people`, with an `audit_log` row each time;
  - `stripe:payments` on its sample adds the right payments and end dates, never moves an end date backwards, skips everything on a second run, and the report has no name, email or Stripe ID;
  - the tests cover every rule in R24 and R25.
  - nothing in the M8 diff is specific to Vercel (no `@vercel/*`, `VERCEL_*`, edge runtime or `vercel.json` change);
  - a search of the M8 code finds no Stripe ID (`cus_`, `sub_`, `price_`, `prod_`, `in_`) outside tests and samples, and no amount or currency; the scripts accept the export columns in any order and refuse an export that lacks one, naming it;
  - on the demo, after the migration is pushed (`db push --remote`): a subscription made in the sandbox outside our Checkout, with no `person_id`, for a customer whose email is one of Andrei's test addresses, is linked by an admin on `/admin/people`; paying its next invoice in the sandbox (a test clock or "charge now") moves that person's end date; unlinking it stops that.

## After the MVP

- An automatic check against BEST's member database instead of approval by hand.
- More real emails (the outbox ones are sent since R22): renewal reminder before the end date, a monthly digest to the board of who joined and who left.
- Syncing the Google Groups automatically.
- Inviting new BEST alumni to join as soon as they become alumni, only with their consent.
- A free guest level, events and event registration, a LinkedIn sync.
- Visual design and logo: the board has a mock-up. Until then the UI stays plain.
- Going live: BAN's Stripe account and live mode (planned with the move to the real database, see M8), domain and hosting. The sign-in fix (M7) is built.
- A note for the BAN board on where the platform stands and what it must decide: [docs/go-live-decisions.md](docs/go-live-decisions.md). The technical steps to go live are in [docs/deploy.md](docs/deploy.md), "Going live".

## What needs other people (later)

| Needs | From | For |
|---|---|---|
| Developer access for Andrei to BAN's Stripe account, then its live keys and webhook set by a board member | the BAN president or a board member with Stripe admin rights | the move to BAN's Stripe account, going live |
| Which Stripe prices in BAN's account are the membership (current and older) | the BAN treasurer | `ban_yearly` and `STRIPE_MEMBERSHIP_PRICE_IDS` (R24) |
| Exports of BAN's Stripe customers, subscriptions and invoices with line items, to Andrei only | a board member with Stripe access | linking and past payments (R24, R25) |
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
