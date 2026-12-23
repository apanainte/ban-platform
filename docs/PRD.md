# BAN members platform: product requirements (PRD)

Every requirement of the platform, the MVP and production, in one place. The architecture decisions behind them, with their trade-offs, are in [ADR.md](ADR.md). The [README](../README.md) is the short overview, and [AGENTS.md](../AGENTS.md) holds the rules for agents.

Owner: Andrei Panainte. Older code comments and migrations that say "README, R…" mean the requirement of that number in this file.

## Rules for this file

- **What, not how.** This file says what the platform does. How it is built, and why, is in [ADR.md](ADR.md). Neither repeats the other; they point to each other by number.
- **Numbers are never reused.** Statuses: Built, Agreed, Proposed, Deferred (agreed in principle, postponed; the index says why and until when), Removed. Only Andrei moves a requirement to Agreed, and only Agreed ones are built.
- **Depends on** names the requirements that must be built first, or an outside need such as an account.
- **Change with care.** A new requirement says which existing one it changes, and the index shows it under "Changed by". A removed one keeps its number with one line: date, reason, pull request. A pull request lists the numbers it adds, changes or removes.

## Requirements index

| Number | Requirement | Status | Milestone | Depends on | Changed by |
|---|---|---|---|---|---|
| R1 | Application form | Built | M2, PR 50 | none | R26, R27; R50, R51, R56 (proposed) |
| R2 | After sending | Built | M2 | R1, R22 | |
| R3 | Applying twice | Built | M2 | R1, R2 | R47 |
| R4 | Review queue | Built | M2 | R1, R9, R22 | R27, R29; R50, R51 (proposed) |
| R5 | Payment | Built | M3 | R4, R7 | R43; R52 (proposed) |
| R6 | Add or extend by hand | Built | M3 | R9, R21 | R26, R27, R28, R31, R44 |
| R7 | Sign-in | Built | M3 | none | R45; R55 (proposed) |
| R8 | Not active | Built | M3 | R7 | R43 |
| R9 | Admins | Built | M2 | none | R42 |
| R9a | Who gets a sign-in link | Built | M7 | R7 | R45; R55 (proposed) |
| R10 | Profile | Built | M4 | R7 | R26, R32, R33; R54 (proposed) |
| R11 | Mailing lists | Built | M4; home card, mock-up merge | R7 | R39 (proposed) |
| R12 | WhatsApp community | Built | M4; home card, mock-up merge | R7 | |
| R13 | My data (GDPR) | Built | M4, M5 | R7 | R27, R32; R37, R41 (proposed); admin note dropped, 2026-12-18 |
| R14 | Yearly renewal | Built | M3 | R5 | R53 (proposed) |
| R15 | Payment events are safe to repeat | Built | M3 | R5 | |
| R16 | Dashboard | Built | M5; income, mock-up merge | R9 | R29; R34 (proposed) |
| R17 | Members table | Built | M5 | R9 | R26, R30; R40 (proposed) |
| R18 | Lists and WhatsApp to-do | Built | M5 | R11, R12, R17 | R29, R31 |
| R19 | Suspend and reactivate | Built | M5 | R9, R21 | R31 |
| R20 | Export of active members | Built | M5 | R17, R21 | R26 |
| R21 | Audit | Built | M5 | R9 | R29 |
| R22 | Emails | Built | M2, PR 42 | none | R26; R51, R53 (proposed) |
| R23 | Import | Built | M6 | R6 | |
| R24 | Link Stripe customers to people | Deferred | Later | R5, R23, BAN's Stripe account | Removed on 2026-12-09 (PR 49), now Deferred: waits for the switch to BAN's Stripe account and the real database. The text is in PR 48 |
| R25 | Past payments from Stripe | Deferred | Later | R24 | As R24 |
| R26 | First name and surname | Built | Phase 1, PR 56, PR 59 | none | |
| R27 | Location and birthday | Built | Phase 1, PR 57, PR 61 | none | R56 (proposed) |
| R28 | Consent on Add member | Built | Phase 1, PR 60 | R6 | |
| R29 | Admin side menu | Built | Phase 1, PR 58; mock-up menu, step 3 | none | |
| R30 | Members list with pages and a page per member | Built | Phase 1, PR 60; state chips and five columns, mock-up merge | R17, R29 | |
| R31 | Member page and payments page | Built | Phase 1, PR 59; tabs, mock-up step 4 | R30 | |
| R32 | My Account | Built | Phase 1, PR 61; three tabs, mock-up merge | R10 | R54, R56 (proposed) |
| R33 | Add an email | Built | Phase 1, PR 62 | R32 | |
| R34 | Events for admins | Proposed | Phase 2 | R29 | |
| R35 | Events for members | Proposed | Phase 2 | R34 | |
| R36 | My Events | Proposed | Phase 2 | R35 | |
| R37 | Privacy settings | Proposed | Phase 3 | R32 | |
| R38 | Members directory | Proposed | Phase 3 | R27, R37 | |
| R39 | Interest groups | Proposed | Phase 3 | R37, R35 | |
| R40 | Channels overview for admins | Proposed | Phase 3 | R30, R39 | |
| R41 | Keep personal data only as long as needed | Proposed | Phase 1 | R13; the board sets the periods | |
| R42 | Never without an admin | Built | Phase 1, PR 69 | R9, R21 | |
| R43 | Payment failed: update your card | Built | Phase 1b | R5, R14 | |
| R44 | Cash and waived payments | Built | Phase 1b | R6, R21 | |
| R45 | Sign-in code in the same email | Built | Phase 1b | R7, R9a | |
| R46 | Posts from the board | Built | Phase 1b | R21, R29 | |
| R47 | Limits on the application form | Built | Security review | R1, R3 | |
| R50 | Proof of BEST, three ways | Proposed | From the call | R1, R4, R33 | |
| R51 | Vouching by three BAN members | Proposed | From the call | R50, R22 | |
| R52 | Card saved when applying, charged on approval | Proposed | From the call | R5, BAN's Stripe test mode | |
| R53 | Email before each yearly charge | Proposed | From the call | R14, R22; a scheduled call (ADR-031, PR 89) | |
| R54 | Forwarding of the BAN account is the member's choice | Proposed | From the call | R48 (PR 89) | |
| R55 | Sign in with Google, with the BAN account | Proposed | From the call | R48 (PR 89), R9a | |
| R56 | Only what is needed at sign-up | Proposed | From the call | R50, R52 | |
| R57 | A test environment for acceptance testing | Proposed | From the call | a Google Cloud project with billing; BAN's Stripe test keys | |


## The problem

Today BAN has no platform and no sign-in:

- Members are kept in a spreadsheet. Payments are copied into it by hand, some people appear twice, and the list has not been updated for about six months.
- The script that handles payments is broken and only reports who paid.
- Nobody gets an email after paying, so people don't know whether they are members.
- There is no GDPR process yet.
- The board spends its time on admin instead of events.

## What the current data looks like

Real data never enters this repo (AGENTS.md). Its structure is in the synthetic samples: [registration form](../samples/registration-form-synthetic.csv), [clean participant list](../samples/clean-participant-list-synthetic.csv), [members list](../samples/members-list-synthetic.csv).

### What the data shows (17 registrations, 23 September to 4 October 2026)

| Finding | What the platform needs |
|---|---|
| Membership status is **self-declared** ("I am already an active BAN member"): 13 said so, nobody checked, and one registrant wrote they weren't sure they were a member. | Membership comes from the platform's own records (paid until a date), never from what someone ticks. |
| Joining BAN is a **€10 add-on inside an event payment** (4 of 17 joined this way). Nothing records when that membership ends. | A membership is its own record: start date, end date, status, linked to the payment. |
| In **5 of 17 rows the payer email differs** from the registrant email, and payer names are spelled differently (initials, missing diacritics, capitals). | People are matched by a stable ID; a member can have several emails; never match on names. |
| Phone numbers come without `+` and were fixed by hand in the cleaned list. | Store phones in E.164 (`+34…`), normalised on input. |
| Local groups are free text (`Iasi`, `BEST Iasi`, trailing spaces, two cities in one cell). | Local groups are typed, one or a list ("Bucharest, Athens, Lisbon"), and each name is matched to a known group or one of its other spellings; several per person (R1). |
| Every confirmation email is a **draft that was never sent**; in the cleaned list every row is "Not sent". | An email at each step (application received, accepted, welcome after payment), with its status tracked. |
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

- **R1. Application form** (public page, no payment). Address, citizenship and a split first name and surname are not asked: the review does not need them (R26 and R27 change this). Fields, all required unless marked (Andrei's decisions, 2026-12-09):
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
- **R9. Admins.** The admin role is separate from membership: an admin always reaches the admin area. Admins, the first one included, are added by a command (R42), never through the website.
- **R9a. Who gets a sign-in link.** (ADR-013 says how.)
  - The sign-in page always answers the same, "If this email can sign in, a link is on its way", and as fast for a known address as for an unknown one, so neither the words nor the timing show whether an address is known.
  - A link goes only to an email of a person who may sign in: anyone known except a cancelled person. After sign-in, the page follows their state (R8).
  - Nothing else that answers a stranger, including the sign-in service behind the page, may show whether an address is known.
  - Two emails of one person can be signed in at the same time; removing one signs out only that one.
  - At most one link a minute and five an hour per email; past that, nothing is sent and the page says the same.
  - If a link can't be sent, the page still answers the same, and the error is logged without the address.
  - A sign-in link is never in the outbox, so admins can't read it. It is sent even when outbox sending (R22) is off, since it only goes to the address that asked.
  - Done when: the public sign-in API of the auth service answers exactly the same for an active member, an admin, a cancelled person and an unknown address; no sign-in account holds a real address; each of the rules above has a test.

### Member area

- **R10. Profile** (R32 and R33 change this). The member edits their name, WhatsApp number and local groups; picks a primary email and removes others (never the last one, or the one they are signed in with; a removed email can no longer sign in); sees their end date and payments; and changes their card or cancels the renewal in the Stripe Customer Portal. BEST alumnus, member number, status and end date are set by admins. Adding an email: see R33 (until Phase 1 the page said to write to the board).
- **R11. Mailing lists.** On the member home page, the member sees BAN's mailing lists (name, address, description) and turns each on or off (all lists off at once: R13). The platform records the choice; admins add and remove people in Google Groups (R18).
- **R12. WhatsApp community.** Only active members see the invite, as a card on the member home page. Opening it records "invite opened" with the date.
- **R13. My data (GDPR).** The member can:
  - download everything stored about them as a JSON file, emails written to them included, but not the audit log or the payment events;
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
  - **Income in the last 12 months:** the sum of every payment recorded in the last 365 days, from the day after the same day a year ago to today, so a yearly renewal counts once; by Stripe or by hand, per currency, with the number of payments; payments of people who later deleted their account count too; waived years (R44) do not. Refunds made in Stripe are not recorded, so they are not taken off, and the page says so (board mock-up; Andrei, 2026-12-19).
  - **To do:** the lists of R18, below the counts (R29).
- **R17. Members table** on `/admin/members` (R30 changes this; R40 proposes a change). One row per person: name, emails, WhatsApp, local groups, state, end date, last payment (date and amount), each mailing list (wants it / is in the group), WhatsApp (invite opened / in the community). Sort by end date, filter by state, search by name or email.
- **R18. Lists and WhatsApp to-do,** on the dashboard (R16). Group and community membership can't be read automatically, so admins tick "in the group" or "in the community" after adding or removing someone by hand.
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
- **R21. Audit.** Every admin action is recorded: who, what, on whom, when. Admins see it under Activity (R29).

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
  - **Not imported, with the reason in the report:** no member number, or one that is twice in the file or already in the database; no name, or a first name or surname over 100 characters (R26); no usable email; the same email twice in the file, in any case; an @bestalumni.net address under E-Mail, or another domain under BAN email; a start or end date that is missing or can't be read; an unknown status; Suspended with an end date in the future.
  - **Running it again:** a row with an email already in the database is skipped and reported as already there, so the script can run again after the sheet is fixed.
  - **Safety:** without `--write` it only prints the report. With `--write` it writes one person at a time, all or nothing for each, and in the MVP only to the local stack (a `localhost` or `127.0.0.1` URL); writing to BAN's own project is decided at go-live. The report gives counts, and row numbers with reasons, never a name, an email or a phone number, so it can be pasted into a chat.
  - Imported members sign in with either email: they don't apply or pay again until their end date. The real export is only ever run by Andrei, on his machine, from outside the repo, and never reaches the demo.
  - **Nobody is contacted.** The import writes nothing to the outbox and sends nothing. An imported member sees the platform only if they ask for a sign-in link themselves. Whether the real list is imported at all, and how members are told, is the board's decision at go-live. Each imported person gets one `audit_log` row (action `import`).
  - **Known gap, for go-live:** subscriptions already in BAN's Stripe account carry no `person_id`, so their renewals don't reach the right person yet. Linking them belongs with the payments step, planned after the testers' feedback.

## Production requirements

From the board testers' feedback (Andrei's notes, 2026-12-18). Phase 1 (R26 to R33) was **Agreed** (Andrei, 2026-12-18) and is built; in Phase 1b, R44 and R45 are **Agreed** (Andrei, 2026-12-19) and R43 and R46 too (Andrei, 2026-12-20, "let's finish Phase 1"); all four are built. The rest are **Proposed**, and nobody builds them until Andrei agrees the text. They come in phases, by what each depends on. Phase 1 needs nothing from anyone else. Items that need an API, an account or a board decision are under "Later" below.

Every requirement that adds personal data also covers the data download and account deletion (R13). The import (R23) does not change: it reads none of the new fields, and imported members fill them in themselves.

### Phase 1: profile data and admin pages

- **R26. First name and surname.** The apply form (R1), Add member (R6), the profile (R10), the admin pages, the CSV exports (R20) and the emails (R22) use a first name and a surname in place of one full name. Existing people are split once by the migration, the last word becoming the surname, and an admin can correct it (Andrei, 2026-12-18). Emails greet by first name. The import (R23) already reads "First names" and "Surname" separately. Replaces the line in R1 that leaves the split out.
  - Done when: an application with first name and surname stores both, admins see "First Surname", the CSV exports have both, my-data has both, and an empty first name or surname is refused.
  - Decided: a first name and a surname are required for everyone (Andrei, 2026-12-19). A person whose old name was one word keeps an empty surname until they next save My Account (R32), which asks for one; an admin can also add it on the member page (R31).
- **R27. Current location and birthday.** Asked on the apply form and on Add member, shown in the review queue, editable by the member (R32). The import (R23) leaves them empty. Both are required (Andrei, 2026-12-18). Location is a city and a country. The birthday is a day and a month; no year is asked or stored. Nationality is not asked: BAN has no use for it (BAN president, via Andrei, 2026-12-18). The consent text (R1) says why each is kept; for the birthday: "to send you a birthday greeting"; for the location: "so members can find BAN members near them" (wording to confirm with the board). Adds to the fields of R1. The greeting email itself is not a requirement yet. The board mock-up asks nationality, a full birth date and Instagram; none of them is adopted (Andrei, 2026-12-19; Instagram: R32).
  - Done when: an application without location, day or month is refused, and an impossible date (31 April) too; 29 February is accepted; no year is stored; the fields are shown to admins, in my-data, and cleared when the account is deleted (R13).
- **R28. Consent on Add member.** Add member (R6) has a required checkbox: "I have this person's written consent to add them." Ticking it writes a consent row naming the admin, and the audit log (R21).
  - Done when: Add member is refused without the tick; with it, the consent row and the audit row exist.
- **R29. Admin side menu.** The admin pages share one menu on the left: Dashboard, with the to-do lists (R16, R18); Applications (the review queue, R4), with the number waiting; Members; Posts (R46); and Activity, whose two tabs are the outbox (R22) and the audit log (R21). The current page is marked. Events joins it in Phase 2. The old addresses of To do, Outbox and Audit lead to their new place. (Menu of the board mock-up, Andrei, 2026-12-19; it replaces To do, Outbox and Audit as menu items.)
  - Done when: every admin page shows the menu with its own item marked, each link opens its page, the number beside Applications is the number in the review queue, and the old addresses redirect.
- **R30. Members list.** The members table (R17) gets a filter by status, with the board's words next to the platform's (`accepted` is "payment pending", Andrei, 2026-12-18), and shows 50 people a page. The filter is a row of chips above the list, one per state plus All, each with the number of people it lists; the search keeps the chosen state (board mock-up, Andrei, 2026-12-19). The table shows five columns, as in the mock-up: name, emails, local groups, end date and state (Andrei, 2026-12-19). The other R17 columns move off the list: WhatsApp and the last payment are on the member page and its Payments tab (R31), and the mailing lists and WhatsApp community are its group ticks and the to-do lists (R18). It stays a list: each row opens the member's page (R31), where all editing happens.
  - Done when: each filter returns only people in that state, and its chip shows that number; with 500 synthetic people the list loads 50 at a time; a row opens that person's page.
  - "Paused" and other new statuses wait for the board (see Later; Andrei, 2026-12-18).
- **R31. Member page and payments page.** Each person has a page at `/admin/members/<id>`, opened from the members list: details, emails, local groups, the group and community ticks (R18), suspend and reactivate (R19). Recording a payment and setting the end date (R6) move to `/admin/members/<id>/payments`. The search by email on `/admin/people` is replaced by these pages. As in the board mock-up (Andrei, 2026-12-19), both pages share a top with the name, member number, end date and state, and are two tabs: Profile (the member page) and Payments (the payment history and the two forms).
  - Done when: a payment recorded on the Payments tab shows in its payment history and in the audit log; the Profile tab has no payment form; an email address never appears in an admin URL.
- **R32. My Account.** A button at the top right, with the member's first name, opens My Account. It replaces the Profile page (R10) and adds: location and birthday (R27), a LinkedIn profile URL and the BEST Private Area link, all editable. No Instagram URL: no requirement uses it (data minimisation, Andrei, 2026-12-18). As in the board mock-up (Andrei, 2026-12-19), My Account has three tabs: **Personal details** (these fields); **Membership and payments** (the end date, member number, payments and the Stripe Customer Portal of R10); **Login, email and data** (the emails of R10 and R33, and the download, lists off and delete of R13). The old My data address leads to the third tab.
  - Done when: each field saves and shows after a reload, and appears in my-data (R13).
- **R33. Add an email.** A member adds an email in My Account. It can sign in only after the member opens a link sent to that address, valid for 24 hours. Replaces the R10 rule that a member can't add an email, which held only because the platform sent no email then.
  - Done when: a new email can't sign in before its link is opened, can after, and an expired or reused link is refused; an address that belongs to another person is refused with the same answer as a new one, so it reveals nothing. Only the server asks for the link (security review, 2026-12-20): a member who calls the database from their browser can neither add an address nor learn whether it is taken.

- **R41. Keep personal data only as long as needed** (GDPR data minimisation, Andrei, 2026-12-18). Changes R13, which today only lets an active member delete themselves.
  - **People who never became or stopped being members** are emptied, as account deletion does it (R13, without the Stripe step when nothing is live), after a period in that state: rejected, applied and never reviewed, accepted and never paid, expired, cancelled. Each emptying is in the audit log, without details. Suspended people are kept until an admin decides. Admins are never emptied (R42).
  - **Emails in the outbox** are deleted 12 months after they were sent, failed or skipped.
  - **Sign-in link times** and **wrong sign-in code times** are deleted once they no longer count for their limits (R9a, R45).
  - **Local groups** that no person uses and that have no other spellings are deleted.
  - **Payments** keep amount, date and invoice, without personal data (R13), for the period the board sets for accounting.
  - Open, for the board: the period for each state (proposed: 12 months after rejection, expiry or the last unanswered step) and for payments. The board's GDPR person signs these off before real data goes in.
  - Done when: a synthetic person past the period in each state above is emptied and one before it is not; an active or suspended member is never touched; outbox rows and sign-in times past their period are gone; payments stay.

- **R42. Never without an admin** (Andrei, 2026-12-19). Changes R9. Without an admin, members still sign in and pay, but nobody can review applications or edit members.
  - **The last admin stays.** Removing the admin role of the last admin is refused, whatever the path: the website, SQL, or deleting the person.
  - **A recovery command.** `npm run admin:grant -- <email>` makes the person with that email an admin, and says so in the audit log (R21). It needs database access only, so it adds the first admin of a new database and recovers when the admins are gone. The person must exist (applied or imported) and not be cancelled or suspended. It also recovers an admin who can no longer sign in, for example one whose emails were removed. How to run it: [deploy.md](deploy.md), "Admins".
  - **Recommended, not enforced:** keep at least two admins, for example the secretary and the treasurer.
  - **The board holds database access,** through BAN's role account and the password manager, so recovery never depends on one person (a go-live step in [deploy.md](deploy.md)).
  - Done when: deleting the last admin's role or person fails; the command grants once, says so on a second run, refuses an unknown email, a cancelled and a suspended person, writes an audit row, and can't be called from the website; each with a test.

### Phase 1b: from the board mock-up

What Andrei took from the board mock-up (ADR-027) on 2026-12-19. It comes after Phase 1 and before Phase 2, and needs nothing from anyone else. The mock-up points that were not adopted are noted next to the requirement they keep (R27, Later).

- **R43. Payment failed: update your card** (from the board mock-up's "Payment retrying"; Andrei, 2026-12-19; agreed 2026-12-20). When a yearly renewal fails, Stripe retries the card for a few weeks while the end date stays where it is (R14, ADR-004). During those retries the member's page says "Your renewal payment failed" and links to the Stripe Customer Portal to update the card, instead of offering a new payment. If a retry succeeds, the end date moves on as for any renewal. Changes R5 and R8 for this case only: while Stripe retries, the member gets the notice and the portal link, not the Renew that R5 and R8 offer today; once Stripe stops retrying, R5 and R8 hold again. No new status and no grace period.
  - No email of our own: Stripe's failed-payment email to the member is enough (Andrei, 2026-12-19). It must be switched on in Stripe's settings, in test mode now and in BAN's account at go-live.
  - Done when: a member whose renewal failed and is being retried sees the notice and the portal link, not Renew; after a successful retry the notice is gone and the end date has moved; after the last failed retry they see Renew as today.

- **R44. Cash and waived payments** (from the board mock-up; Andrei, 2026-12-19). Changes R6. On the payments page (R31) an admin can also record a payment **in cash**, for example at an event, or **waive** the fee for a year, for example for an honorary member: a €0 payment marked "waived by the board". Both need an end date and a note, move the end date like any recorded payment, and take no bank reference. They write the "renewed" or welcome email as R6 says, and are in the audit log (R21). The methods are then bank transfer, cash, waived and manual; manual stays for any other case.
  - Done when: a cash payment and a waived year each save with their method, note and end date, show on the member page and in the audit log; a waiver without a note is refused; a waived year shows as €0 on the payments page, the member page and the members table (last payment, R17).

- **R45. Sign-in code in the same email** (from the board mock-up; Andrei, 2026-12-19). Changes R7 and R9a. The sign-in email carries the link and a 6-digit code.
  - **The link opens a page with a "Sign in" button,** and only the button signs in. Some email systems, often company ones, open every link in an email to check it before the person sees it; with the button, that check uses up neither the link nor the code (Andrei, 2026-12-19).
  - **The code:** once the member has given their email, the sign-in page also takes the code, so a member who reads the email on another device, or whose link opens in the wrong browser or app, types the code where they want to be signed in. The link and the code are one sign-in: whichever is used first signs in, once, within the link's lifetime, and the other then no longer works.
  - Every rule of R9a holds for the code too: the page answers the same for any address, and a wrong or expired code gets one answer, "That code is not right or has expired", whatever the address.
  - At most 5 wrong codes per email in 15 minutes, counted from the latest sign-in email; then that code no longer works and the member asks for a new email, whose code gets 5 fresh tries. A code stopped by the limit gets the same answer as a wrong one, and an unknown address gets that answer for every code, as fast, so the limit itself shows nothing.
  - Done when: opening the link without pressing the button signs nobody in and leaves the link and the code working; pressing the button signs in; the code alone signs in; a used, expired or sixth-tried code is refused with the same answer, also when the tries are sent at the same time; after a new email its code signs in; an unknown address gets the same answer, as fast, for its first and its sixth code; the R9a tests still pass, with the code added.

- **R46. Posts from the board** (from the board mock-up; Andrei, 2026-12-20, "let's finish Phase 1"). Changes R29 (the menu gains Posts).
  - **Posts page for admins:** an admin writes a post, a title of up to 120 characters and a message of up to 4,000, and publishes it. Published posts are listed newest first. A post published by mistake can be taken down. Publishing and taking down are in the audit log (R21) with the title.
  - **On the member home page:** active members see the five newest posts under "From the board", above the WhatsApp and mailing-list cards, with the date and the line breaks the admin typed. Nobody else sees them: not an expired, suspended or cancelled member, an applicant or a visitor.
  - **WhatsApp:** WhatsApp lets no software post in a community, so each published post has a "Copy for WhatsApp" button; the admin pastes the text into the community's announcements.
  - Not in this requirement: emailing a post to members, a teaser on the public site, polls and attached documents, all shown in the mock-up. Each needs its own decision.
  - Done when: an admin publishes a post and an active member sees it on the home page; an expired member, a non-admin writing one and an empty or too long post are refused; taking a post down hides it; both are audited.

### Security review (2026-12-20)

- **R47. Limits on the application form** (from the security review; agreed by Andrei, 2026-12-20). Changes R3. The form is public and every sent form writes an email, so a script could send many emails from BAN's mailbox and use up its daily sending limit, which would also stop sign-in emails. So:
  - At most **5 sent forms an hour from one connection**, **50 an hour in all** and **150 a day in all**. Over a limit, the page says "Too many applications were sent recently. Please try again later." and nothing is saved or sent. A form with errors does not count.
  - For a known address (R3), at most **one "already applied" email a day**; the page still answers as R3 says.
  - A **hidden field** people never see; a form that fills it in gets the normal page, and nothing is saved or sent.
  - Done when: the sixth form in an hour from one connection and the fifty-first in an hour or the hundred-and-fifty-first in a day in all are refused, also when sent at the same time; a known address sent twice in a day gets one email; a filled-in hidden field saves nothing; only a hash of the connection is stored, for a day; each with a test.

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

### From the stakeholders' call (proposed, 2026-12-23)

From the call of the BAN IT team with the BAN president, BAN's first president (who set up most of BAN's current tools) and an advisor, 2026-12-23. All **Proposed**: nobody builds them until the text is agreed and the BAN president signs off. Some change requirements that are already built, or move items out of "Later" below; each says which. R48 and R49 (the @bestalumni.net account and the Google Groups sync) are proposed separately in PR 89; R54 and R55 assume them.

**Assumption:** every member gets a @bestalumni.net account (R48), and chooses whether its mail is forwarded to their personal email (R54). If the board later decides on less, R54 and R55 fall away; nothing else here depends on them.

- **R50. Proof of BEST, three ways** (call, 2026-12-23). Changes R1 and R4. The apply form asks for at least one of these, and the review queue shows which ones the applicant gave and whether they are confirmed:
  1. **The BEST Private Area profile link**, with a short help text on where to find it. An admin opens it and looks; the platform never fetches it and never signs in to BEST with anyone's account.
  2. **A @best.eu.org address**, confirmed by a link sent to it, valid for 24 hours, as in R33. It shows the person was in BEST, not that they are an alumnus.
  3. **Three BAN members who vouch for them** (R51).
  - **The board always looks before approving** (ADR-001 holds). No route approves anyone by itself.
  - Open: is a confirmed @best.eu.org address enough on its own, or only together with another route?
  - Done when: an application with none of the three is refused with a clear message; a @best.eu.org address shows as confirmed only after its link is opened; the review queue shows each route given and its state; nothing approves an application without an admin; confirmation links to @best.eu.org addresses are limited per address and overall, as in R47.

- **R51. Vouching by three BAN members** (call, 2026-12-23; the Statutes ask for three). Moves "Vouching by three members" out of "Later". Changes R1 and R4.
  - The applicant names three BAN members, each with a name and an email or WhatsApp number.
  - **An admin looks first**, then presses "Ask the vouchers". The platform matches each one to an active member by email or WhatsApp number, never by name alone (ADR-010), and emails each match a link to confirm or decline. WhatsApp messages are not sent (no API; "Later").
  - The review queue shows each voucher as not found, asked, confirmed or declined. A voucher who is not found or does not answer is shown to the admin, who can ask the applicant for another.
  - The vouchers see only the applicant's name and their answer to "How are you connected?". The page an applicant sees never says whether a voucher is a member (as R3).
  - Asking is limited per application and per voucher, so the form can't be used to send email to members (as R47).
  - Open: after how many days does an unanswered request count as no answer? Can the board accept one voucher, or override, when the Statutes say three? Does this need the directory (R38), as "Later" said? This proposal says no: matching is done by the platform, and the applicant sees nothing.
  - Done when: no request goes out before an admin presses the button; a voucher is matched only by email or number, and only an active member is asked; each answer shows in the review queue; a confirmed voucher can't confirm twice; the applicant's pages never show whether a voucher is a member; the limits hold.

- **R52. Card saved when applying, charged on approval** (call, 2026-12-23). Moves it out of "Later". Changes R5: the separate Pay step after acceptance goes, and with it most "accepted but never paid" people.
  - The last step of the form saves a card in Stripe (test mode until go-live) without charging it, and says when it will be charged.
  - Approving charges it and starts the yearly subscription (ADR-003, ADR-012). Rejecting removes the saved card.
  - If the charge fails or the bank asks the member to confirm, the person becomes `accepted` and gets the R5 Pay link, as today.
  - Open: how long may an application wait before the saved card is dropped?
  - Done when: applying charges nothing; approving charges once, even if pressed twice; a failed or unconfirmed charge leaves the person `accepted` with the Pay link; rejecting removes the card in Stripe; saving cards is limited per visitor and overall, as in R47, so the form can't be used to test stolen cards.

- **R53. Email before each yearly charge** (call, 2026-12-23). Moves "renewal reminder before the end date" out of "After the MVP". Changes R14.
  - A set number of days before each renewal the member gets an email with the date, the amount, and links to change the card or cancel (Stripe Customer Portal, R10).
  - Sent once per renewal, through the outbox (R22), by a scheduled call: the one of ADR-031 (PR 89), or one built with R53 if it comes first, since today the outbox is sent only after a web action (ADR-011).
  - Open: how many days before? 14 is suggested.
  - Done when: a synthetic member with a renewal due gets the email once, on the right day; a cancelled subscription gets none.

- **R54. Forwarding of the BAN account is the member's choice** (call, 2026-12-23). Changes R10 and R48 (proposed, PR 89).
  - The member turns forwarding of their @bestalumni.net mail to their personal email on or off in Gmail. My Account (R32) links there with short steps, and the email with the account's sign-in details (R48) explains it. The inbox stays usable either way.
  - Emails about payments, renewals (R53) and the end of the membership go to a personal address even when the BAN one is primary, as R48 already does for the end of the membership. Other emails follow the primary email (R10).
  - Open: the call wanted forwarding on by default. The platform can only set it with domain-wide delegation for Gmail settings, which ADR-031 (PR 89) rules out. Either members turn it on themselves, or ADR-031 changes for that one right.
  - Done when: My Account links to the forwarding setting; a member whose primary email is the BAN one still gets payment, renewal and end-of-membership emails at their personal address.

- **R55. Sign in with Google, with the BAN account** (call, 2026-12-23). Changes R7. A "Sign in with Google" button accepts only @bestalumni.net accounts that the platform created or linked (R48); the emailed link and code (R7, R45) stay for everyone.
  - Open: R9a and ADR-013 say a sign-in account never holds a real address. Google sign-in needs a design that keeps that rule, or an agreed exception for @bestalumni.net addresses, before this can be agreed.
  - Done when: a member signs in with their BAN Google account; any other Google account is refused with the same answer as an unknown email; the domain and the link to a person are checked on the server, not only by Google's hint; an expired or suspended member who signs in this way gets the R8 page; the R9a tests still pass.

- **R56. Only what is needed at sign-up** (call, 2026-12-23). Changes R1 and R27.
  - The apply form keeps only what the review and the membership need: name, personal email, WhatsApp number, local groups, proof of BEST (R50), the card (R52) and the consents.
  - Location and birthday (R27), LinkedIn and anything for networking move to My Account (R32), optional, asked after the first sign-in.
  - Open: which fields the board counts as needed; whether the form is split into steps on screen.
  - Done when: an application with only the needed fields is accepted; location and birthday can be added later in My Account.

- **R57. A test environment for acceptance testing** (call, 2026-12-23). Before go-live, every change can be tried end to end in a test copy of the platform, separate from the live one: its own address, its own database, Stripe test mode, and emails only to Mailpit or the team's test addresses.
  - It holds synthetic people only. Real member data never goes into it (AGENTS.md).
  - The test with real data is a rehearsal on the live platform before it opens: the import (R23) with sending off (R22), checked by the board, then sending on.
  - Open: the call also asked for real data in the test copy if necessary. That needs its own decision: a second copy to protect, a GDPR purpose, and a change to AGENTS.md.
  - Done when: a change merged to `main` can be tried in the test environment before it reaches the live one; the live platform is updated only with a version already tried in the test environment; the test environment has no real person in it; a payment there reaches only Stripe test mode.

### Later: needs an account, an API or a board decision

Not numbered until they are specified.

- **Sign-in with LinkedIn or Facebook.** Needs developer apps owned by BAN, and a design that keeps R9a: sign-in accounts never hold a real address. See ADR-013.
- **New statuses** such as fees due: after the board answers on a grace period ([go-live-decisions.md](go-live-decisions.md), question 1). A failed renewal is covered by R43. **"Paused"**, shown in the board mock-up, is not planned: with a yearly fee a member who takes a break lets the membership end and renews later (Andrei, 2026-12-19). It comes back only if the board asks for it.
- **BAN's Stripe account, linking Stripe customers and past payments** (R24 and R25, Deferred; text in PR 48), with the move to the real database. Paid events follow.
- **Connecting the BEST Private Area:** BEST has no known API. Until it has one, the link is one of the proofs of R50 (proposed), opened by an admin. Even with an API, the Private Area only proves someone was in BEST: an admin still reviews every application before payment (ADR-001). The board mock-up's instant join without review is not adopted (Andrei, 2026-12-19).
- **A @bestalumni.net address for every member, and Google Groups kept in sync automatically** (from the board mock-up): both need admin access to BAN's Google Workspace and a board decision on the existing @bestalumni.net accounts. Until then members use their own addresses and admins update the groups from the to-do lists (R6, R18, ADR-005; Andrei, 2026-12-19).
- **Card saved when applying, charged on approval:** now proposed as R52 (call, 2026-12-23). Earlier note (from the board mock-up): would remove "accepted but never paid", but needs more Stripe work and a saved card can fail by the time it is charged. Later; until then people pay after approval, through the link (R5; Andrei, 2026-12-19).
- **Vouching by three members:** now proposed as R51 (call, 2026-12-23). Earlier note: each named member gets a link to confirm. Low priority (Andrei, 2026-12-18); needs the directory (R38). WhatsApp messages need the WhatsApp Business API, so email first. The board mock-up has it in its first phase; it stays here, and until then the admin decides alone, helped by the answer to "How are you connected?" (R1, R4; Andrei, 2026-12-19).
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
- More real emails (the outbox ones are sent since R22): renewal reminder before the end date (now proposed as R53), a monthly digest to the board of who joined and who left.
- Syncing the Google Groups automatically.
- Inviting new BEST alumni to join as soon as they become alumni, only with their consent.
- A free guest level and a LinkedIn sync. Events are now proposed as R34 to R36.
- Visual design: the board mock-up is adopted (Andrei, 2026-12-19; ADR-027). Its screens are rebuilt in steps; where it differs from a requirement here, this file wins until Andrei changes it.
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
| Moving this repo to BAN's GitHub organisation | Andrei, with the right to create repositories there | shared ownership of the code |
| A Google Cloud project with billing, and admin access to BAN's Workspace for it | BAN's first president or the BAN president | hosting (ADR-021, ADR-032) and the BAN accounts (R48, R54) |
| Access to BAN's Stripe account in test mode | BAN's first president | R52, R57 |
| The yearly budget for hosting and the database | the BAN treasurer | ADR-032 |
