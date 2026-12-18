# BAN members platform: product requirements (PRD)

Every requirement of the platform, the MVP and production, in one place. The architecture decisions behind them, with their trade-offs, are in [ADR.md](ADR.md). The [README](../README.md) is the short overview, and [AGENTS.md](../AGENTS.md) holds the rules for agents.

Owner: Andrei Panainte. Older code comments and migrations that say "README, R…" mean the requirement of that number in this file.

## What goes here, and what goes in ADR.md

This file says **what** the platform does for the people who use it: pages, rules, emails, who sees what, each requirement with how to tell it is done. [ADR.md](ADR.md) says **how** it is built and **why**: technology, tables, services, and the trade-offs of each choice. A requirement may name the decision behind it (ADR-013) but never describes tables, APIs or code; a decision may name the requirements it serves (R9a) but never restates them. If a sentence would still be true after a rewrite in another technology, it belongs here; if not, it belongs in ADR.md.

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

- **R1. Application form** (public page, no payment). Address, citizenship and a split first name and surname are not asked: the review does not need them (R26 and R27 propose changes). Fields, all required unless marked (Andrei's decisions, 2026-12-09):
  - full name; email; WhatsApp number, stored in international form (`+34…`);
  - **Are you a BEST alumnus?** (yes / no). "No" does not stop the application: the admin decides;
  - **How are you connected to BEST or BAN?**, shown to everyone: required with "no", optional with "yes". Its hint asks people without access to the BEST Private Area to say why, or to name three BAN members who know them from BEST;
  - **local BEST group(s)**, typed: one name or several separated by commas, at most 10 of up to 80 characters; required with "yes", optional with "no". Each name is matched to a known group or one of its other spellings, case aside; an unknown name becomes a new group, shown to admins as typed;
  - **LinkedIn profile URL** (optional), a `linkedin.com/in/…` address; **BEST Private Area profile link** (optional). Both are shown to the admin and never fetched;
  - **comments** (optional), up to 2,000 characters;
  - a consent checkbox in plain words: what we keep, why, and who sees it. No application without consent;
  - a second checkbox: they apply to become a member, agree to the Statutes and Internal Regulations (linked to bestalumni.net/about-us), and pay €10 a year if accepted. Both texts are stored with the consent.
- **R2. After sending.** The status is `applied`. The page says: "Thank you, an admin will review your application." The "application received" email is written (R22).
- **R3. Applying twice.** The same email never creates a second person or application. The page after sending is always the R2 page, so it never tells a stranger whether someone applied or is a member. For a known email, the platform instead emails that address where they are: under review, accepted with the link to pay, member until a date, expired with the link to renew.

### Admin: review

- **R4. Review queue.** Admins see every `applied` application with all its fields, the LinkedIn link clickable. Applicants who are not BEST alumni are marked clearly, with their answer on how they are connected; the platform never rejects anyone by itself.
  - **Accept:** the status becomes `accepted` and the "accepted" email is written: one step left, the payment, with a link.
  - **Reject**, with a reason that only admins see: the status becomes `rejected` and a polite email is written, without the reason.

### Accepted applicant: pay

- **R5. Payment.** The link in the "accepted" email leads to sign-in (R7). An `accepted` person sees only a Pay page, which opens Stripe Checkout for a yearly subscription of €10. Once Stripe confirms the payment (never the success page), the status becomes `member`, the end date is the end of the paid period, and the welcome email is written. Only `accepted` people (Pay) and expired members (Renew, R8) can reach Checkout.
  - **Paying twice:** a second click opens no second payment while one is open or being confirmed; it reopens the open one or says "the payment is being confirmed". A subscription whose card failed doesn't block Renew: the new one replaces it.
  - **Member number:** the first time someone becomes a member, by any route, they get the next member number.
- **R6. Add or extend by hand.** For special cases such as a bank transfer, an admin adds a member or sets their end date, with a required note, and records a payment made outside Stripe with its method (bank transfer or manual), amount, date and bank reference.
  - Emails: welcome the first time someone becomes a member; renewed when a recorded payment moves the end date forward; none when an admin only corrects a date. Every action is in the audit log (R21).
  - Setting a date doesn't touch Stripe: a live subscription keeps renewing on its own date, and Renew stays refused while it is live.
  - A @bestalumni.net address can't be the email of a member added by hand.

### Sign-in: only for active members

- **R7. Sign-in** by an emailed link, with any of the member's emails. The member area applies the rule above on every request: a member whose end date was yesterday is refused today.
- **R8. Not active.** Someone signed in who isn't active sees only one page, which says why: under review, rejected, expired on a given date, suspended or cancelled. Rejected, suspended and cancelled people also see the board's contact address. An `accepted` person gets the Pay page (R5); an expired member gets a Renew button, and after paying their end date moves one year on.
- **R9. Admins.** The admin role is separate from membership: an admin always reaches the admin area. The first admin is created by a command, never through the website.
- **R9a. Who gets a sign-in link.** (ADR-013 says how.)
  - The sign-in page always answers the same, "If this email can sign in, a link is on its way", and as fast for a known address as for an unknown one, so neither the words nor the timing show whether an address is known.
  - A link goes only to an email of a person who may sign in: anyone known except a cancelled person. After sign-in, the page follows their state (R8).
  - Nothing else that answers a stranger, including the sign-in service behind the page, may show whether an address is known.
  - Two emails of one person can be signed in at the same time; removing one signs out only that one.
  - At most one link a minute and five an hour per email; past that, nothing is sent and the page says the same.
  - A sign-in link is never in the outbox, so admins can't read it. It is sent even when outbox sending (R22) is off, since it only goes to the address that asked.

### Member area

- **R10. Profile** (R32 and R33 propose changes). The member edits their name, WhatsApp number and local groups; picks a primary email and removes others (never the last one, or the one they are signed in with; a removed email can no longer sign in); sees their end date and payments; and changes their card or cancels the renewal in the Stripe Customer Portal. BEST alumnus, member number, status and end date are set by admins. Adding an email is not possible: the page says to write to the board (Andrei, 2026-12-06).
- **R11. Mailing lists.** The member sees BAN's mailing lists (name, address, description) and turns each on or off. The platform records the choice; admins add and remove people in Google Groups (R18).
- **R12. WhatsApp community.** Only active members see the invite link. Opening it records "invite opened" with the date.
- **R13. My data (GDPR).** The member can:
  - download everything stored about them as a JSON file, admin notes and emails written to them included, but not the audit log or the payment events;
  - turn off every mailing list with one click;
  - delete their account (Andrei's decisions, 2026-12-06 and 2026-12-07):
    - **Stripe first.** Every live subscription is cancelled at once, with no refund. If Stripe fails, nothing changes and the page asks them to try again later.
    - **Personal data goes, payments stay.** The name becomes "Deleted member"; member number, contact data, links and notes are cleared; emails, local groups, consents, list choices, WhatsApp record and the emails written to them are deleted; memberships become `cancelled`. Payments keep amount, date and Stripe invoice; a bank reference becomes "Removed". Audit rows about them keep the action and date without details, and one "account deleted" row is added. None of their addresses can sign in any more.
    - **An admin can't delete their own account,** so the platform never loses its last admin; another admin removes the role first.
    - **What they are still in stays on "to remove"** (R18): their primary email for each mailing list they are in, their WhatsApp number for the community, with no link to the person. Someone in the community with no number leaves nothing. It is deleted when an admin ticks "removed", and that audit row names the list, never the address or number. The page says so before the member deletes. Known limit: if the member changed their primary email after being added to a group, the kept address is not the one in the group.

### Renewal and expiry

- **R14. Yearly renewal** through the Stripe subscription (ADR-012).
  - Each paid renewal moves the end date to the end of the new period and writes the "renewed" email. If a payment fails or the member cancels, the end date doesn't move and access ends on that date.
  - The end date never moves backwards. A payment for a suspended or cancelled person is recorded, in the audit log, and changes nothing else.
  - When a new subscription is paid, any other subscription of that person is cancelled in Stripe.
  - **Known gap, kept:** that cancelled subscription's payment is not refunded, a second payment buys no extra time and writes a second "renewed" email. Our Checkout refuses a second subscription (R5), so this needs one made outside it; a refund is done by hand in Stripe.
  - "Membership ended" is written when a subscription ends only if the person is no longer active then. A subscription cancelled in Stripe while the person is still active sends no email, now or later.
- **R15. Payment events are safe to repeat.** The same Stripe event received twice changes nothing the second time. An event that isn't ours is recorded and acknowledged, so Stripe stops resending it. No event writes an email to a cancelled person or a deleted account.

### Admin area

- **R16. Dashboard**, on `/admin/dashboard`, first in the admin menu; the review queue is on `/admin`. All dates are UTC; "this month" is the calendar month. Each count links to the review queue or to the members table filtered by that state.
  - Counts by state: applications to review, accepted but not paid, active, expired, suspended.
  - **Joined this month:** the start of a person's first membership; a renewal is not joining.
  - **Left this month,** only while the person is still in that state (a member suspended then reactivated is not listed): expired, dated by the end date; suspended, by the latest suspension; deleted, by the deletion, as "Deleted member".
  - **Expiring in 30 days:** active members by end date, soonest first, including those who will renew.
- **R17. Members table** on `/admin/members` (R30 and R40 propose changes). One row per person: name, emails, WhatsApp, local groups, state, end date, last payment (date and amount), each mailing list (wants it / is in the group), WhatsApp (invite opened / in the community). Sort by end date, filter by state, search by name or email.
- **R18. Lists and WhatsApp to-do,** on `/admin/todo`. Group and community membership can't be read automatically, so admins tick "in the group" or "in the community" after adding or removing someone by hand.
  - For each mailing list and for WhatsApp: **to add** (active members who want in and aren't in) and **to remove** (people who are in but are no longer active or no longer want it).
  - A row shows the name, the primary email or WhatsApp number and, under "to remove", why: no longer wants it, account deleted, or the person's state (expired, suspended, cancelled; applied, accepted or rejected for someone ticked in who never became a member).
  - WhatsApp has no choice to turn off: "wants in" means the member opened the invite (R12) and counts only for "to add". An active member in the community stays in it, even one who never opened the invite here. So WhatsApp's "to remove" holds only people who are no longer active.
  - Each row has one button, "Added" or "Removed": the tick, recorded with the admin and the time, in the audit log. The person's admin page shows the same ticks both ways, to put a mistake right. A tick records what is true in the group; it doesn't check the person's state.
  - A deleted account appears under "to remove" as "Deleted member", with the one address or number kept (R13), until ticked.
  - Each list exports to CSV: name and email, or name and WhatsApp number (rows without a number left out). Each export is in the audit log, with the list and the number of rows.
- **R19. Suspend and reactivate,** with a required reason, on the person's admin page (Andrei's decisions, 2026-12-07). Admins never delete members.
  - A suspended member sees only that their membership is suspended (R8) and appears under "to remove".
  - **Suspending cancels the Stripe renewal** at once, with no refund, before anything else changes, as account deletion does (R13). If Stripe fails, nothing changes and the admin is asked to try again.
  - **Reactivating brings back the same end date** and creates no subscription; if that date has passed, the person is expired and renews themselves.
  - **An admin can't be suspended;** the role is removed first.
- **R20. Export of active members** as CSV: name, email, WhatsApp, local groups, end date. Each export is in the audit log, with the number of rows.
- **R21. Audit.** Every admin action is recorded: who, what, on whom, when. Admins see it on `/admin/audit`.

### Emails

- **R22. Emails.** Every email the platform writes is kept in an outbox that admins can read, and is sent right after the action that wrote it when sending is turned on (Andrei, 2026-12-09; ADR-011). Each shows its delivery: pending, sent, failed or skipped. Addresses of synthetic people are never sent to. A failed send is not retried and never undoes the action. The texts are in [emails.md](emails.md), word for word:
  - application received;
  - already applied, with where they are (R3);
  - accepted: one step left, the payment, with the link (R4);
  - rejected, polite, without the admins' reason;
  - welcome after the payment: how to sign in, what membership gives, the mailing lists and the WhatsApp community. No LinkedIn step until BAN has a confirmed LinkedIn page;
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

The MVP was built in these milestones, all merged. Their full plans and "Done when" lists are in the git history of README.md (before PR 51) and in each pull request; the tests in the repo are the lasting record. The production phases become milestones M8 onwards once Andrei agrees their requirements.

| Milestone | What it built | Requirements | Merged |
|---|---|---|---|
| M0 | Project skeleton and CI checks | | 2026-12-05 (PR 8) |
| M1 | Data model and synthetic seed | | 2026-12-05 (PR 11) |
| M2 | Apply and review, admin sign-in, outbox | R1 to R4, R9, R22 | 2026-12-05 (PR 14, 15) |
| M3 | Pay, the sign-in gate, the webhook | R5 to R8, R14, R15 | 2026-12-06 (PR 19) |
| D | The online demo ([deploy.md](deploy.md)) | | 2026-12-06 (PR 22) |
| M4 | Member area | R10 to R13 | 2026-12-06 (PR 27, 29) |
| M5 | Admin area | R16 to R21 | 2026-12-07 to 09 (PR 32, 34, 36) |
| M6 | Import of existing members | R23 | 2026-12-09 (PR 39, 40) |
| M7 | The sign-in fix | R9a | 2026-12-09 (PR 47) |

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
