# Test cases

Which tests check each Built or Agreed requirement in [PRD.md](PRD.md), and the manual cases that testers run on the demo where automation doesn't fit. Proposed and Deferred requirements get test cases when Andrei agrees them. When a requirement or a test changes, update its row here in the same pull request.

- **Automated:** `npm test` (unit tests, `lib/*.test.ts`, `app/**/*.test.ts`) and `npm run test:db` (`lib/*.db.test.ts`, on the local Supabase stack). File names below drop the `lib/` prefix.
- **Manual:** the cases under [Manual cases](#manual-cases), run on `https://ban-platform.vercel.app` with Stripe test card 4242 4242 4242 4242.
- **Coverage:** Full = every "Done when" or rule has an automated test. Partly = some parts are manual only or untested (see Gaps).

## Traceability

| Req | What is checked | Automated tests | Manual | Coverage |
|---|---|---|---|---|
| R1 | Required fields, alumnus rules, LinkedIn, local groups, consents, @bestalumni.net refused | `application.test.ts`, `m2.db.test.ts` | MT-01 | Full |
| R2 | Status `applied`, thank-you page, received email | `m2.db.test.ts`, `messages.test.ts` | MT-01 | Full |
| R3 | One person per email, same page, already-applied email per state | `m2.db.test.ts`, `messages.test.ts` | MT-02 | Full |
| R4 | Accept and reject, reason kept from the applicant | `m2.db.test.ts`, `messages.test.ts` | MT-03 | Partly |
| R5 | Checkout only for accepted and expired, no second payment, member number | `checkout.test.ts`, `m3.db.test.ts` | MT-04 | Full |
| R6 | Note required, payment fields, emails, audit, @bestalumni.net refused | `m3.db.test.ts`, `p1-member-pages.db.test.ts` | MT-09 | Full |
| R7 | Link to any email, rule applied on every request, yesterday refused | `m3.db.test.ts`, `person-state.test.ts`, `membership.test.ts`, `membership.db.test.ts` | MT-04 | Full |
| R8 | Each state gets one page | `person-state.test.ts` | MT-05 | Partly |
| R9 | Admin role separate from membership | `m2.db.test.ts`, `membership.db.test.ts` | | Partly |
| R9a | Same answer and timing, link limits, no real address in Auth, two sessions | `m7.db.test.ts`, `sign-in.test.ts`, `app/sign-in/actions.test.ts`, `messages.test.ts` | | Full |
| R10 | Profile edits, primary email, removal rules, Customer Portal | `m4.db.test.ts`, `member-area.test.ts` | MT-06 | Full |
| R11 | Lists on and off, all off at once | `m4.db.test.ts` | MT-06 | Full |
| R12 | Invite only for active members, first opening recorded | `m4.db.test.ts`, `member-area.test.ts` | MT-06 | Full |
| R13 | Download, delete (Stripe first, data gone, payments kept), admin can't delete self, "to remove" rows | `m4-my-data.db.test.ts`, `my-data.test.ts`, `admin-todo.test.ts`, `m5-todo.db.test.ts` | MT-07 | Full |
| R14 | Renewal moves the end date, never backwards, other subscription cancelled, ended email | `m3.db.test.ts` | | Full |
| R15 | Same event twice, foreign event, no email to deleted person | `m3.db.test.ts`, `stripe.test.ts`, `m4-my-data.db.test.ts` | | Full |
| R16 | Counts, joined, left, expiring, UTC month | `admin-dashboard.test.ts` | MT-08 | Partly |
| R17 | Search, filter, sort, row data | `admin-members.test.ts`, `m5.db.test.ts` | MT-08 | Full |
| R18 | To add and to remove, WhatsApp rules, ticks, CSV with audit | `admin-todo.test.ts`, `m5-todo.db.test.ts`, `admin-export.test.ts`, `csv.test.ts` | MT-10 | Full |
| R19 | Reason required, Stripe first, same end date back, admin can't be suspended | `m5-todo.db.test.ts` | MT-10 | Full |
| R20 | Active members CSV, audit row with count | `admin-members.test.ts`, `admin-export.test.ts`, `csv.test.ts` | MT-08 | Full |
| R21 | Admin actions write audit rows | `m3.db.test.ts`, `m5-todo.db.test.ts`, `p1-member-pages.db.test.ts`, `m6-import.db.test.ts` | MT-10 | Partly |
| R22 | Outbox, sending switch, synthetic never sent, texts as in emails.md | `outbox-send.test.ts`, `messages.test.ts`, `site.test.ts` | MT-01 | Full |
| R23 | Columns, mapping, refusals, report without personal data, local only, re-run | `member-import.test.ts`, `m6-import.db.test.ts` | | Full |
| R26 | First name and surname stored, empty refused, admin correction | `application.test.ts`, `member-area.test.ts`, `m2.db.test.ts`, `p1-member-pages.db.test.ts`, `member-import.test.ts` | MT-01, MT-09 | Full |
| R27 | Required, impossible date refused, 29 Feb kept, no year, in my-data, cleared on delete | `location-birthday.test.ts`, `m3.db.test.ts`, `m4-my-data.db.test.ts` | MT-01 | Full |
| R28 | Add member refused without the tick, consent and audit rows | `p1-member-pages.db.test.ts` | MT-09 | Full |
| R29 | Menu order, every link exists | `admin-menu.test.ts` | MT-08 | Partly |
| R30 | Filter by state with board words, 50 a page | `admin-members.test.ts` | MT-08 | Partly |
| R31 | Payment on payments page shows on member page, audited | `p1-member-pages.db.test.ts` | MT-09 | Partly |
| R32 | Fields validated, saved, in my-data | `member-area.test.ts`, `m4.db.test.ts`, `m4-my-data.db.test.ts` | MT-06 | Partly |
| R33 | Signs in only after the link, 24 h, one use, same answer for a taken address | `add-email.test.ts`, `p1-add-email.db.test.ts` | MT-11 | Full |

## Gaps

- **R4:** that the queue shows every field and a clickable LinkedIn link is checked only by hand (MT-03).
- **R8:** the page texts and the board's contact address are checked only by hand (MT-05).
- **R9:** "the first admin is created by a command" has no test and no command: the demo's admin was added in the SQL editor (deploy.md). Either add a command or change R9's wording.
- **R16, R29, R30:** the counts link to the right filter, every admin page shows the menu, and a row opens its member page: by hand only (MT-08).
- **R21:** the `/admin/audit` page itself has no test (MT-10).
- **R31:** "an email address never appears in an admin URL" and "the member page has no payment form" have no test (MT-09).
- **R32:** "shows after a reload" is checked only by hand (MT-06).

## Manual cases

Use your own address with `+` aliases (for example `you+t1@…`) so each case starts with a new person. An admin address is made admin by Andrei.

| ID | Steps | Expected |
|---|---|---|
| MT-01 | Open Apply. Fill every field, with a birthday of 29 February, and send. Then try again with no surname, and with 31 April. | First send: "Thank you, an admin will review your application." and an "application received" email. No surname or 31 April: refused with a clear message. |
| MT-02 | Apply again with the address from MT-01. | The same thank-you page; an email saying the application is under review. No second application in the admin queue. |
| MT-03 | As admin, open Applications. Open the MT-01 application, check every field, click LinkedIn. Accept it. Apply with a second address and reject it with a reason. | Every field shown, LinkedIn opens. Accepted: "accepted" email with a pay link. Rejected: a polite email without the reason. |
| MT-04 | With the accepted address, sign in from the email link. Click Pay, pay with 4242 4242 4242 4242. Click Pay again in another tab before it confirms. | Only the Pay page before paying. After paying: member area, end date a year on, welcome email, a member number. The second click opens no second payment. |
| MT-05 | Sign in with the rejected address from MT-03. | One page saying the application was rejected, with the board's contact address, and nothing else. |
| MT-06 | As member, open My Account (top right). Change every field, save, reload. Turn a mailing list off and on. Open the WhatsApp invite. Remove a second email. | Every change still shown after the reload. The list choice is kept. You can't remove the email you are signed in with. |
| MT-07 | As member, download My data. Then delete the account (use a throwaway address). | The JSON holds your fields, location and birthday included. After deleting, the address gets no sign-in link and the admin members list shows "Deleted member". |
| MT-08 | As admin, open each menu link. On Dashboard, click each count. On Members, filter by each state, go to page 2, open a row. Export active members. | Every page shows the left menu. Each count opens the matching filtered list. 50 people a page; the row opens that person's page. The CSV opens in a spreadsheet with first name and surname. |
| MT-09 | As admin, Add member without the consent box, then with it. Open that member's page, correct the surname, then record a bank transfer on the payments page. Look at the address bar each time. | Refused without the box. The name change and the payment show on the member page and in Audit. No payment form on the member page; no email address in any URL. |
| MT-10 | As admin, suspend a member with a reason, then reactivate them. Open To do and tick "Added" on a row. Open Audit. | Suspended: the member sees only the suspended page and appears under "to remove". Reactivated: same end date. Audit lists the suspend, reactivate and tick with your name and the time. |
| MT-11 | As member, add a new email in My Account. Try to sign in with it before opening the link. Open the link. Open it a second time. Try to add an address of another person. | Not signed in before the link; signed in after. The second opening is refused. Another person's address gets the same answer as a new one. |
