# Test cases

Which tests check each Built or Agreed requirement in [PRD.md](PRD.md), and the manual cases that testers run on the demo where automation doesn't fit. Proposed and Deferred requirements get test cases when Andrei agrees them. When a requirement or a test changes, update its row here in the same pull request.

- **Automated:** `npm test` (unit tests, `lib/*.test.ts`, `app/**/*.test.ts`) and `npm run test:db` (`lib/*.db.test.ts`, on the local Supabase stack). File names below drop the `lib/` prefix.
- **Manual:** the cases under [Manual cases](#manual-cases), run on `https://ban-platform.vercel.app` with Stripe test card 4242 4242 4242 4242. Each case is also an end-to-end test in `e2e/` on the local stack, run only on demand (`npm run test:e2e` or the "End-to-end tests" workflow; [ADR-024](ADR.md#adr-024-end-to-end-tests-run-on-demand-only)).
- **Coverage:** Full = every "Done when" and every rule of the requirement has an automated test, including what a page must show. Partly = at least one is checked only by hand or not at all (see Gaps).

## Traceability

| Req | What is checked | Automated tests | Manual | Coverage |
|---|---|---|---|---|
| R1 | Required fields, alumnus rules, LinkedIn, local groups, consents, @bestalumni.net refused | `application.test.ts`, `m2.db.test.ts` | MT-01 | Full |
| R2 | Status `applied`, thank-you page, received email | `m2.db.test.ts`, `messages.test.ts` | MT-01 | Full |
| R3 | One person per email, same page, already-applied email per state | `m2.db.test.ts`, `messages.test.ts` | MT-02 | Full |
| R4 | Accept and reject, reason kept from the applicant | `m2.db.test.ts`, `messages.test.ts` | MT-03 | Partly |
| R5 | Checkout only for accepted and expired, no second payment, member number | `checkout.test.ts`, `m3.db.test.ts` | MT-04 | Full |
| R6 | Note required, payment fields, emails, audit, @bestalumni.net refused | `m3.db.test.ts`, `p1-member-pages.db.test.ts` | MT-09 | Partly |
| R7 | Link to any email, rule applied on every request, yesterday refused | `m3.db.test.ts`, `person-state.test.ts`, `membership.test.ts`, `membership.db.test.ts` | MT-04 | Full |
| R8 | Each state gets one page | `person-state.test.ts` | MT-05 | Partly |
| R9 | Admin role separate from membership, added by a command | `m2.db.test.ts`, `membership.db.test.ts`, `r42-admins.db.test.ts` | | Full |
| R9a | Same answer and timing, link limits, no real address in Auth, two sessions | `m7.db.test.ts`, `sign-in.test.ts`, `app/sign-in/actions.test.ts`, `messages.test.ts` | | Full |
| R10 | Profile edits, primary email, removal rules, Customer Portal | `m4.db.test.ts`, `member-area.test.ts` | MT-06 | Full |
| R11 | Lists on and off, all off at once | `m4.db.test.ts` | MT-06 | Full |
| R12 | Invite only for active members, first opening recorded | `m4.db.test.ts`, `member-area.test.ts` | MT-06 | Full |
| R13 | Download, delete (Stripe first, data gone, payments kept), admin can't delete self, "to remove" rows | `m4-my-data.db.test.ts`, `my-data.test.ts`, `admin-todo.test.ts`, `m5-todo.db.test.ts` | MT-07 | Partly |
| R14 | Renewal moves the end date, never backwards, other subscription cancelled, ended email | `m3.db.test.ts` | | Full |
| R15 | Same event twice, foreign event, no email to deleted person | `m3.db.test.ts`, `stripe.test.ts`, `m4-my-data.db.test.ts` | | Full |
| R16 | Counts, joined, left, expiring, UTC month, income in the last 12 months | `admin-dashboard.test.ts`, `p1-member-pages.db.test.ts` | MT-08 | Partly |
| R17 | Search, filter, sort, row data | `admin-members.test.ts`, `m5.db.test.ts` | MT-08 | Full |
| R18 | To add and to remove, WhatsApp rules, ticks, CSV with audit | `admin-todo.test.ts`, `m5-todo.db.test.ts`, `admin-export.test.ts`, `csv.test.ts` | MT-10 | Full |
| R19 | Reason required, Stripe first, same end date back, admin can't be suspended | `m5-todo.db.test.ts` | MT-10 | Full |
| R20 | Active members CSV, audit row with count | `admin-members.test.ts`, `admin-export.test.ts`, `csv.test.ts` | MT-08 | Full |
| R21 | Admin actions write audit rows | `m3.db.test.ts`, `m5-todo.db.test.ts`, `p1-member-pages.db.test.ts`, `m6-import.db.test.ts` | MT-10 | Partly |
| R22 | Outbox, sending switch, synthetic never sent, texts as in emails.md | `outbox-send.test.ts`, `messages.test.ts`, `site.test.ts` | MT-01 | Partly |
| R23 | Columns, mapping, refusals, report without personal data, local only, re-run | `member-import.test.ts`, `m6-import.db.test.ts` | | Full |
| R26 | First name and surname stored, shown to admins and in the CSV exports, empty refused, admin correction | `application.test.ts`, `member-area.test.ts`, `m2.db.test.ts`, `p1-member-pages.db.test.ts`, `member-import.test.ts` | MT-01, MT-09 | Full |
| R27 | Required, impossible date refused, 29 Feb kept, no year, in my-data, cleared on delete | `location-birthday.test.ts`, `m3.db.test.ts`, `m4-my-data.db.test.ts` | MT-01 | Full |
| R28 | Add member refused without the tick, consent and audit rows | `p1-member-pages.db.test.ts` | MT-09 | Full |
| R29 | Menu order, every link exists, the current page marked, the number beside Applications is the queue's | `admin-menu.test.ts`, `m2.db.test.ts` | MT-08 | Partly |
| R30 | Filter chips by state with board words and counts, five columns, 50 a page | `admin-members.test.ts` | MT-08 | Partly |
| R31 | Payment on the Payments tab shows in its history, audited; Profile and Payments tabs | `p1-member-pages.db.test.ts` | MT-09 | Partly |
| R32 | Fields validated, saved, in my-data; three tabs | `member-area.test.ts`, `m4.db.test.ts`, `m4-my-data.db.test.ts` | MT-06 | Partly |
| R33 | Signs in only after the link, 24 h, one use, same answer for a taken address | `add-email.test.ts`, `p1-add-email.db.test.ts` | MT-11 | Full |
| R42 | Last admin kept (role and person), command grants once, refuses unknown, cancelled and suspended, audit row, not callable from the website | `r42-admins.db.test.ts`, `admin-grant.test.ts` | | Full |
| R43 | A failed renewal Stripe retries shows the notice and the card link instead of Renew, to that member only; a paid retry, the last failed try or an ended subscription removes it, in either order of events; an old subscription ending keeps it; a failure older than 30 days is ignored; a failed first payment or an old subscription changes nothing; in the data download and gone with the account | `r43-renewal-retry.db.test.ts`, `stripe.test.ts` | | Partly |
| R44 | Cash and waived (€0) payments recorded, end date moved, email and audit; waived refuses an amount; no bank reference; waived not counted as income | `r44-cash-waived.db.test.ts`, `admin-membership.test.ts` | | Full |
| R45 | Link opens a page and only its button signs in (GET checks nothing, post from another site refused); the code alone signs in; link and code are one sign-in; the right code refused after 5 wrong ones; same answer, after the same minimum time, for an unknown address, which stores nothing | `r45-sign-in-code.db.test.ts`, `app/auth/confirm/route.test.ts`, `app/sign-in/actions.test.ts`, `sign-in.test.ts`, `messages.test.ts` | | Full |
| R46 | An admin publishes, active members read, expired members, visitors and non-admins don't; empty or too long refused; take down; audited; menu has Posts | `r46-posts.db.test.ts`, `posts.test.ts`, `admin-menu.test.ts` | MT-08 | Partly |
| R47 | Sixth form an hour from one connection and fifty-first an hour and 151st a day in all refused, also at the same time; one "already applied" email a day per address; a filled-in hidden field saves nothing; only a hash of the connection stored; the function closed to the browser | `r47-apply-limits.db.test.ts`, `apply-limits.test.ts`, `app/apply/actions.test.ts`, `m2.db.test.ts` | | Full |

## Gaps

The end-to-end tests check each gap below that names a manual case (MT-xx), but they run only on demand, so they don't count as automated here.

- **R4:** that the queue shows every field and a clickable LinkedIn link is checked only by hand (MT-03).
- **R6:** "Renew stays refused while a live subscription is live": `checkout.test.ts` tests an `incomplete` and a `past_due` subscription, not an `active` one.
- **R8:** the page texts and the board's contact address are checked only by hand (MT-05).
- **R43:** that the Renew page shows the notice and "Update your card" instead of Renew is checked only by hand; no manual case covers it yet, since a failed renewal needs Stripe test clocks.
- **R46:** that the home page shows the posts, and the "Copy for WhatsApp" button, are checked only by hand.
- **R13:** the warning shown before deleting (what stays on "to remove") is checked only by hand (MT-07).
- **R16, R29, R30:** the counts link to the right filter, every admin page shows the menu, and a row opens its member page: by hand only (MT-08).
- **R21:** the audit page (`/admin/activity/audit`) itself has no test (MT-10).
- **R22:** the outbox page that admins read has no test (MT-01).
- **R31:** "an email address never appears in an admin URL" and "the Profile tab has no payment form" are checked by hand only (MT-09).
- **R32:** "shows after a reload" is checked only by hand (MT-06).

## Manual cases

The demo holds synthetic people and Andrei's test addresses only (AGENTS.md). Until Andrei decides whether testers may use their own address, use the test addresses he gives you: each case that applies needs a new one, and the emails (sign-in links included) arrive in his test inbox, so he forwards them. He also makes your admin address an admin. Some cases use people from earlier ones, as each case says. The end-to-end tests make their own people instead: MT-06, MT-07, MT-10 and MT-11 start from a member added by an admin, and MT-04 pays by the Stripe API with a test card after opening the real Checkout page. Without a Stripe test key (`STRIPE_TEST_SECRET_KEY` in Actions) the payment part of MT-04 is skipped, so a pass then doesn't cover the payment.

| ID | Steps | Expected | End-to-end test |
|---|---|---|---|
| MT-01 | Open Apply. Fill every field, with a birthday of 29 February, and send. Then try again with no surname, and with 31 April. | First send: "Thank you, an admin will review your application." and an "application received" email. No surname or 31 April: refused with a clear message. | [`mt-01-apply.spec.ts`](../e2e/mt-01-apply.spec.ts) |
| MT-02 | Apply again with the address from MT-01. | The same thank-you page; an email saying the application is under review. No second application in the admin queue. | [`mt-02-apply-twice.spec.ts`](../e2e/mt-02-apply-twice.spec.ts) |
| MT-03 | As admin, open Applications. Open the MT-01 application, check every field, click LinkedIn. Accept it. Apply with a second address as a non-alumnus and reject it with a reason. | Every field shown, LinkedIn opens. The non-alumnus card has the yellow "Not a BEST alumnus" chip and shows how they are connected. Accepted: "accepted" email with a pay link. Rejected: a polite email without the reason. | [`mt-03-review.spec.ts`](../e2e/mt-03-review.spec.ts) |
| MT-04 | With the address accepted in MT-03, sign in from the email link. Click Pay. On the Stripe page, don't pay: go back and click Pay again. Then pay with 4242 4242 4242 4242. Open My Account, "Membership and payments". | Only the Pay page before paying. The second click opens the same Stripe payment page, not a second one. After paying: the member area, an end date a year on, a welcome email, and a member number on My Account. | [`mt-04-pay.spec.ts`](../e2e/mt-04-pay.spec.ts) |
| MT-05 | Sign in with the rejected address from MT-03. | One page saying the application was rejected, with the board's contact address, and nothing else. | [`mt-05-rejected.spec.ts`](../e2e/mt-05-rejected.spec.ts) |
| MT-06 | Run after MT-11, so the member has a second email. As that member, open My Account (top right), change every field, save and reload. On the "Login, email and data" tab, remove the second email, then try to remove the one you signed in with. On the home page, turn a list off and on in the Mailing lists card, then open the WhatsApp invite from its card. | Every change still shown after the reload. The second email is removed; the one you signed in with can't be. The list choice is kept. The invite opens, and as admin the person shows under WhatsApp "to add" on To do. | [`mt-06-my-account.spec.ts`](../e2e/mt-06-my-account.spec.ts) |
| MT-07 | Needs a paid member: take a new address through MT-01, MT-03 and MT-04 first. As that member, open My data (now the "Login, email and data" tab of My Account) and download the data. Then delete the account. Then ask for a sign-in link for that address. | The JSON holds your fields, location and birthday included. Before deleting, the page says what stays on "to remove". After deleting, the sign-in page shows its usual sentence but no email arrives, and the admin members list shows "Deleted member". | [`mt-07-delete-account.spec.ts`](../e2e/mt-07-delete-account.spec.ts) |
| MT-08 | As admin, open each menu link. On Dashboard, read the income and click each count. On Members, filter by each state, go to page 2, open a row. Export active members. | Every page shows the left menu. The income shows a total in euros. Each count opens the matching filtered list. The list has five columns, 50 people a page; the row opens that person's page. The CSV opens in a spreadsheet with first name and surname. | [`mt-08-admin-pages.spec.ts`](../e2e/mt-08-admin-pages.spec.ts) |
| MT-09 | As admin, Add member without the consent box, then with it. Open that member's page, correct the surname, then record a bank transfer on its Payments tab. Look at the address bar each time. | Refused without the box. The name change shows on the Profile tab, the payment in the Payments tab's history, and both in Audit. No payment form on the Profile tab; no email address in any URL. | [`mt-09-add-member.spec.ts`](../e2e/mt-09-add-member.spec.ts) |
| MT-10 | As admin, open a test member's page and tick them as in a mailing list group. Then suspend that member with a reason. Sign in as that member. As admin again, check To do, then reactivate the member. Open Audit. | Signed in, the member sees only the suspended page. On To do the member is under "to remove" for that list. Reactivated: the same end date. Audit lists the tick, the suspend and the reactivate, with your name and the time. | [`mt-10-suspend.spec.ts`](../e2e/mt-10-suspend.spec.ts) |
| MT-11 | As member, add a new email in My Account. Try to sign in with it before opening the link. Open the link. Open it a second time. Try to add an address of another person. | Not signed in before the link; signed in after. The second opening is refused. Another person's address gets the same answer as a new one. | [`mt-11-add-email.spec.ts`](../e2e/mt-11-add-email.spec.ts) |
