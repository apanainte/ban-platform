# Online demo

What was set up for step D ([PRD.md](PRD.md), milestones) and since, how to keep it running, and the result of each browser test. No keys and no personal addresses belong in this file.

## Supabase

- Organization: BEST Alumni Network, free plan.
- Project: `ban-platform-demo`.
- Region: Frankfurt (`eu-central-1`).
- API URL: `https://yzdirlmknrfuerwhmwlj.supabase.co`.
- Kept awake by `.github/workflows/demo-keep-alive.yml` (ADR-022), which needs two repository secrets in GitHub (Settings, Secrets and variables, Actions): `DEMO_SUPABASE_URL` (the API URL above) and `DEMO_SUPABASE_PUBLISHABLE_KEY` (the same value as `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel). If the project is paused anyway, restore it in the Supabase dashboard.
- The migrations and `supabase/seed.sql` were pushed once (`npx supabase db push --include-seed`). The database holds the synthetic seed plus the two test addresses used in the browser test.

Auth, matching `supabase/config.jsonc` for the hosted site:

- Site URL: `https://ban-platform.vercel.app`.
- The one redirect URL: `https://ban-platform.vercel.app/auth/confirm`.
- New sign-ups are off.
- Sign-in mail does not use Supabase's mailer (M7). The magic-link template (`supabase/templates/magic_link.html`, subject "Your sign-in link") and `smtp_max_frequency` were for the old path, which called `generateLink` and then `signInWithOtp`. They no longer apply to sign-in. Supabase's custom SMTP (`smtp.gmail.com`, port 587, sender name "BAN members (test)") was turned on for that template. The sender password is only in the Supabase Auth SMTP form.
- Sign-in mail uses the app's SMTP settings in Vercel: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `EMAIL_FROM`. It is not gated by `SEND_EMAILS`. The text is in `docs/emails.md`. It shares the demo Gmail limit of 30 emails an hour with the outbox.
- After the M7 merge, `npx supabase db push --remote` is run on the demo. The migration deletes every Auth user that still has a real address, so every existing user signs in again once.

The first admin was added in the SQL editor: one `emails` row of kind `personal` on person `20000000-0000-4000-8000-000000000001`, who already had the `admin` role. The address is not written here.

## Admins

Adding an admin, the first one or after the admins are gone (R42), needs database access only:

- **With the secret key:** run `read -rs SUPABASE_SECRET_KEY && export SUPABASE_SECRET_KEY` and paste the key (it is not shown and stays out of the shell history), then `NEXT_PUBLIC_SUPABASE_URL=<project URL> npm run admin:grant -- <email>`. Without these it uses `.env.local`, which is the local stack. It prints the project it talks to. The secret key is in the Supabase dashboard (Project settings, API keys) and never goes into the repo or a chat.
- **With SQL:** `select public.grant_admin('<email>');` in the Supabase SQL editor, or `npx supabase db query --remote` from a linked checkout.

The person must have applied or been imported first, and not be cancelled or suspended. Removing a role is done in SQL (`delete from public.roles where person_id = ...`); the database refuses it for the last admin. Keep at least two admins, for example the secretary and the treasurer.

## Vercel

- Team: BEST Alumni Network.
- Project: `ban-platform`, from `bestalumninetwork/ban-platform`.
- Production branch: `main`.
- Production URL: `https://ban-platform.vercel.app`.
- Function region: Frankfurt (`fra1`), set in `vercel.json`, so the server is next to the database. Until 7 December 2026 the functions ran in Washington (`iad1`), the default, and every database call crossed the Atlantic.
- Vercel Authentication was turned off. The team's default would block the public `vercel.app` address and Stripe's webhook.

These variables are in the Production environment only, not Preview and not Development:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `NEXT_PUBLIC_SITE_URL` (`https://ban-platform.vercel.app`)
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `WHATSAPP_INVITE_URL` (since M4): a made-up link, `https://example.com/ban-whatsapp-invite`, never the real community invite.
- Sending outbox emails ([PRD.md](PRD.md), R22), to be added by Andrei after the merge and the `db push`: `SEND_EMAILS` (`true`), `SMTP_HOST` (`smtp.gmail.com`), `SMTP_PORT` (`587`), `SMTP_USER` (the demo Gmail address), `SMTP_PASSWORD` (the same app password as in the Supabase Auth SMTP form) and `EMAIL_FROM` (`BAN members (test) <the demo Gmail address>`). A redeploy picks them up. Sign-in mail uses these same `SMTP_*` and `EMAIL_FROM` settings, and is not gated by `SEND_EMAILS`. Both share the Gmail limit of 30 emails an hour.

Preview deployments are public too. They get no environment variables, so they cannot reach the database or Stripe. The webhook of the D branch's preview answered 500. Production, which has the variables, answers 400 ("Invalid signature") for the same unsigned call.

## Stripe

- Account: BEST Alumni Network sandbox, test mode.
- The `ban_yearly` price was already there: product "BAN membership", €10, billed yearly.
- Webhook endpoint: `https://ban-platform.vercel.app/api/stripe/webhook`.
- Events: `checkout.session.completed`, `invoice.paid`, `customer.subscription.deleted`, and since R43 `invoice.payment_failed`.
- The signing secret is only in Vercel Production.
- Customer Portal configuration (since M4), tagged with the metadata `ban: member_portal`: card update, cancel at the end of the period and invoice history on, plan changes off. It was created through Grok's Stripe connection with the settings of `lib/portal.ts`. `npm run stripe:setup` then found it and created no second one.

## From then on

Vercel deploys `main` a few minutes after every merge. A pull request that adds a migration needs `npx supabase db push --remote` (without the seed) on the hosted project right after its merge, or the new code meets the old tables; whoever merges asks Grok or Claude to run it. With the Supabase CLI this repo uses (3.5.0), a plain `npx supabase db push` updates the local stack, not the demo, so `--remote` is required. Run `npx supabase db push --remote --dry-run` first: it must list only the new migration. Run by an agent, the push also needs `--yes`. The seed reaches the hosted project only once: refreshing the demo data takes `npx supabase db reset --linked`, which wipes everything, the admin address and the test payments included. A free Supabase project pauses after a week without use; Andrei restores it from the dashboard.

## Browser test

Run on `https://ban-platform.vercel.app` with the test card 4242 4242 4242 4242. The sign-in page always shows the same sentence, including when Auth refuses to send.

1. **Passed.** The admin address received a sign-in link, signed in, and opened the review queue. Outbox is in the same admin menu. The Auth user is linked to person 1, who has the `admin` role. No Stripe delivery was expected.
2. **Passed.** The second address applied. The admin accepted. The application is `accepted`, reviewed by person 1, and the outbox has template `accepted` with subject "BEST Alumni Network - You're in! One step left". That letter is stored, not sent (R22).
3. **Passed.** The second address signed in, paid, and became a member. Member number 48, source `stripe`, end date 6 December 2027. The outbox has template `welcome`. `checkout.session.completed` and `invoice.paid` were delivered (`pending_webhooks` 0) and stored in `stripe_events`. No `customer.subscription.deleted` was expected for the first payment.
4. **Passed.** Opening `/pay` again redirected to `/members` and did not open a second Checkout. The database still had one subscription.
5. **Passed** on the second try. The first try could not work: R5 refuses a second Checkout while a subscription is `active`, `trialing`, or `incomplete`. Moving the end date only changes our database, so Stripe still had the subscription from step 3 and Renew showed "The payment is being confirmed." No payment was taken. The code was not changed.

   The end date was set to yesterday again, after step 6 had left no live subscription. The member signed in, clicked Renew, and paid with 4242 4242 4242 4242. The person is active again, with the end date a year on: 6 December 2027, 14:04:47 UTC. The outbox has `renewed`. `checkout.session.completed` (`evt_1Ujg3aFuVMamFDq4Sh94ZFPR`) and `invoice.paid` (`evt_1Ujg3aFuVMamFDq4RqpnigzQ`) were delivered (`pending_webhooks` 0). `memberships.stripe_subscription_id` was the subscription from that payment, `sub_1Ujg3ZFuVMamFDq4aKwPhy1v`.

   A second subscription was then created for the same customer: price `ban_yearly`, `metadata.person_id` set to that person, charged at once (`sub_1Ujg6LFuVMamFDq4RPwgu60Q`). `invoice.paid` (`evt_1Ujg6NFuVMamFDq4qEfjDjXr`) was delivered (`pending_webhooks` 0). `memberships.stripe_subscription_id` became that second subscription, and `pending_cancel_subscription_id` was null. In Stripe, the subscription from the Renew payment is `canceled`, cancelled by our webhook. Its `customer.subscription.deleted` (`evt_1Ujg6PFuVMamFDq4W1faMpl6`) was delivered (`pending_webhooks` 0) and changed nothing else: the person stayed a member, and the outbox has no `membership_ended` email. The end date did move again, to 6 December 2027, 14:07:41 UTC, and the outbox has a second `renewed` row.

   That remaining subscription was then cancelled in Stripe. `customer.subscription.deleted` (`evt_1UjgWQFuVMamFDq43Kyvcivp`) was delivered (`pending_webhooks` 0) and stored. `memberships.stripe_subscription_id` is null. The person stays a member until 6 December 2027, 14:07:41 UTC. No `membership_ended` email was written.

6. **Passed.** The admin set the end date to 7 December 2027. The subscription was then cancelled in the Stripe dashboard. `customer.subscription.deleted` (`evt_1UjfiHFuVMamFDq4oNH7LMvG`) was delivered (`pending_webhooks` 0) and stored. `memberships.stripe_subscription_id` is null. The person stays a member until 7 December 2027. No `membership_ended` email was written.
7. **Passed.** Resending that same event was delivered again (`pending_webhooks` 0). `stripe_events` still holds it once. Status, end date, subscription id, and the outbox did not change.

## M4 part 1 test

Run on 6 December 2026, after pull request #27 was merged.

1. **Passed.** `npx supabase db push`, without the seed, applied only `20261206160000_m4_member_area.sql`.
2. **Passed** on the second try. The first run of `npm run stripe:setup` stopped with "STRIPE_SECRET_KEY must start with sk_test_": the sandbox key was not in that environment, and the key in Vercel Production can't be read back. The Customer Portal configuration was then created through Grok's Stripe connection (see Stripe above). A second run, with the sandbox key in the environment only, printed "Price ban_yearly already exists" and "Customer Portal configuration already exists".
3. **Passed.** `WHATSAPP_INVITE_URL` holds the made-up link in Vercel Production, and production was redeployed.
4. **Passed**, signed in as the paying test member (the `+pay` address):
   - Profile: a new name was saved, then the previous name was saved back.
   - Mailing lists: Announcements was turned on, then off.
   - WhatsApp: the button landed on the made-up link.
   - "Manage payment and renewal" opened Stripe and returned to the profile.

Not covered on the demo yet: removing an email. That deletes the address's Auth user from inside a database function, which the local tests check but the hosted project has not run.

## M4 part 2 test

Run on 6 December 2026, after pull request #29 was merged, with a new test member (a `+delete` address). The `+pay` member was not touched.

1. **Passed.** `npx supabase db push`, without the seed, applied only `20261206200000_m4_my_data.sql`.
2. **Passed.** The `+delete` address applied, the admin accepted, and the member signed in and paid with 4242 4242 4242 4242.
3. **Passed.** "Download my data" downloaded a JSON file with the profile, the email, the membership and the payment.
4. **Passed.** With "I understand this cannot be undone" ticked, "Delete my account" landed on "Your account is deleted."
5. **Passed.** In the Stripe sandbox the subscription is `canceled`. Its `customer.subscription.deleted` (`evt_1UjkI7FuVMamFDq4Kw9V5CgU`) was delivered (`pending_webhooks` 0), stored, and answered 200.
6. **Passed.** The person is "Deleted member", the membership is `cancelled`, and the payment is still there. That address has no `emails` row, no Auth user and no outbox row.
7. **Passed.** Asking for a sign-in link for the `+delete` address showed the usual sentence, and no email arrived.
8. **Passed.** Signed in as the admin, My data (now My Account, "Login, email and data") shows no delete button, only "Ask another admin to remove your admin role first."

Steps 5 and 6 cover what the local tests could not: a real cancellation in Stripe, and a database function deleting an Auth user on the hosted project. Removing an email deletes its Auth user the same way, but has still not been run on the demo.

## M5 part 2 test

Run on 9 December 2026, after pull request #34 was merged, with a new test member (a `+suspend` address). The `+pay` member was not touched.

1. **Passed.** `npx supabase db push`, without the seed, applied only `20261207220000_m5_suspend_and_todo.sql`.
2. **Passed.** The `+suspend` address applied, the admin accepted, and the member paid with 4242 4242 4242 4242. Member until 9 December 2027.
3. **Passed.** The member turned Events on ("Your choice is saved.") and opened the WhatsApp invite once. It landed on the made-up link.
4. **Passed.** On To do, the member was under "To add" for Events, with the `+suspend` address, and for WhatsApp community, with a made-up number. The Events "To add" CSV had the header `name,email`, the member and one person from the demo seed; the audit says "Events, 2 rows".
5. **Passed.** Each "Added" tick showed "The tick is saved." and the row left the list.
6. **Passed.** Suspend, with a reason, showed "The member is suspended. Any Stripe renewal they had is cancelled." The status is `suspended` and the end date is still 9 December 2027.
7. **Passed.** In the Stripe sandbox the subscription is `canceled`. Its `customer.subscription.deleted` (`evt_1UkgJxFuVMamFDq47T5hex4E`) was delivered (`pending_webhooks` 0) and stored. The outbox has no `membership_ended` email for the member.
8. **Passed.** The member was under "To remove" for Events and for WhatsApp community, why "suspended".
9. **Passed.** Signed in, the member saw only "Your membership is suspended." Opening `/members` stayed on that page, with no member links.
10. **Passed.** Reactivate showed "The member is active again." The end date is still 9 December 2027, and Stripe has no new subscription, only the canceled one. `/members` opened, and the member left "To remove".
11. **Passed.** On the admin's own person there is no Suspend form, only "This person is an admin. An admin can't be suspended: remove the admin role first."
12. **Passed.** My data (now My Account, "Login, email and data") has the new line about keeping the primary email and the WhatsApp number until an admin has removed them. After "Delete my account" the page said "Your account is deleted." with the sentence about the one email or number that is kept.
13. **Passed.** "Deleted member" was under "To remove" for Events, with the `+suspend` address, and for WhatsApp community, with the number, why "account deleted". The name is not a link. "Removed" cleared both rows.
14. **Passed.** The audit view has `export_to_add`, `list_added`, `whatsapp_added`, `suspend`, `reactivate`, `account_deleted`, `list_removed` and `whatsapp_removed`. `list_removed` says "Events, deleted account" and shows no person and no address; `whatsapp_removed` shows no number. After the deletion, the earlier rows for that person name them "Deleted member".

Step 7 covers what the local tests could not: a real cancellation in Stripe when an admin suspends a member.

Checkout showed the price as $11.30 in US dollars, while the price in Stripe is €10 a year. Stripe can show a local currency at Checkout depending on where the buyer is, which is a setting in the Stripe dashboard. Not checked: which currency the `payments` row of that payment holds.

## Going live

In order, once the board has answered the questions in [go-live-decisions.md](go-live-decisions.md). "Code" steps are pull requests; the others are done by people in the services' settings. No secret goes into the repo, a pull request or a chat.

| # | Step | Who |
|---|---|---|
| 1 | Code: allow live Stripe keys (every Stripe call refuses keys that don't start with `sk_test_` today), with Andrei's OK to change the Stripe rule in AGENTS.md | Agent, Andrei |
| 2 | Code: let the import write to BAN's real project (`--write` accepts only a local URL today) | Agent |
| 3 | Code: link existing Stripe subscriptions to people and bring in past payments (to be specified after the testers' feedback) | Agent |
| 4 | New Supabase project for BAN (Frankfurt): migrations pushed, **no seed**; sign-ups off; site and redirect URL on the final address; nightly encrypted backup to BAN's Google Drive set up; the Supabase organization owned by BAN's role account, its login in BAN's password manager, so the board can always reach the database (R42) | Workspace admin, Andrei |
| 5 | Google Cloud Run under BAN's Workspace: container and deploy workflow, secrets in Secret Manager, CPU always allocated so emails sent after the answer (sign-in links, outbox) still go out | Workspace admin, agent |
| 6 | `members.bestalumni.net` pointed at Cloud Run; `NEXT_PUBLIC_SITE_URL` set to it | Whoever manages the DNS |
| 7 | Email sender: a BAN Workspace mailbox, SPF, DKIM and DMARC checked; its SMTP settings on Cloud Run | Workspace admin |
| 8 | BAN's Stripe account in live mode: `npm run stripe:setup` with the live key (product, the €10 `ban_yearly` price in EUR, the Customer Portal); webhook `https://members.bestalumni.net/api/stripe/webhook` for `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed` and `customer.subscription.deleted`; live key and signing secret on Cloud Run | Stripe admin of the board |
| 9 | Members list cleaned up: duplicate member numbers and emails, Active members whose end date has passed | Secretary, treasurer |
| 10 | Import the real members (dry run first, then `--write`), then link their Stripe subscriptions and past payments; check the counts against the list; then `npm run admin:grant` for at least two board members (R42, "Admins" above) | Andrei |
| 11 | Turn on `SEND_EMAILS` | Andrei, with the board's OK on how members are told |
| 12 | Smoke test with one real board member: sign in, see the right page, pay or renew with a real card, receive the emails, see the payment in Stripe; then a refund | Andrei, one board member |
| 13 | Tell the members; everyone signs in with their own email (no passwords) | Board |
| 14 | Keep the demo on Vercel with test data for a few weeks, then remove it | Andrei |
