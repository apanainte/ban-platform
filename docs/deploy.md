# Online demo

What was set up for step D, how to keep it running, and the result of each browser test. No keys and no personal addresses belong in this file.

## Supabase

- Organization: BEST Alumni Network, free plan.
- Project: `ban-platform-demo`.
- Region: Frankfurt (`eu-central-1`).
- API URL: `https://yzdirlmknrfuerwhmwlj.supabase.co`.
- The migrations and `supabase/seed.sql` were pushed once (`npx supabase db push --include-seed`). The database holds the synthetic seed plus the two test addresses used in the browser test.

Auth, matching `supabase/config.jsonc` for the hosted site:

- Site URL: `https://ban-platform.vercel.app`.
- The one redirect URL: `https://ban-platform.vercel.app/auth/confirm`.
- New sign-ups are off.
- Magic-link subject: "Your sign-in link".
- Magic-link body: `supabase/templates/magic_link.html`.
- Custom SMTP is on, which is what allows that template. Host `smtp.gmail.com`, port 587, sender name "BAN members (test)", at most 30 emails an hour. The sender password is only in the Supabase Auth SMTP form.
- `smtp_max_frequency` is 1 second, matching `auth.email.max_frequency` in `supabase/config.jsonc`. It was 60 seconds on the new project. For an address that already has an Auth user, `requestSignInLink` calls `auth.admin.generateLink` and then `signInWithOtp`. The first call records the last send time, and with a 60-second gap the second call is refused (`POST /otp` 429, "you can only request this after … seconds"). The 1.2-second retry in the app is still inside those 60 seconds. Auth logs show `POST /admin/generate_link` 200 followed a second later by that 429, and the retry one second after that.

The first admin was added in the SQL editor: one `emails` row of kind `personal` on person `20000000-0000-4000-8000-000000000001`, who already had the `admin` role. The address is not written here.

## Vercel

- Team: BEST Alumni Network.
- Project: `ban-platform`, from `apanainte/ban-platform`.
- Production branch: `main`.
- Production URL: `https://ban-platform.vercel.app`.
- Vercel Authentication was turned off. The team's default would block the public `vercel.app` address and Stripe's webhook.

These variables are in the Production environment only, not Preview and not Development:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `NEXT_PUBLIC_SITE_URL` (`https://ban-platform.vercel.app`)
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`

`WHATSAPP_INVITE_URL` waits for M4.

## Stripe

- Account: BEST Alumni Network sandbox, test mode.
- The `ban_yearly` price was already there: product "BAN membership", €10, billed yearly.
- Webhook endpoint: `https://ban-platform.vercel.app/api/stripe/webhook`.
- Events: `checkout.session.completed`, `invoice.paid`, `customer.subscription.deleted`.
- The signing secret is only in Vercel Production.

## From then on

Vercel deploys `main` a few minutes after every merge. A pull request that adds a migration needs `npx supabase db push` (without the seed) on the hosted project right after its merge, or the new code meets the old tables; whoever merges asks Grok or Claude to run it. The seed reaches the hosted project only once: refreshing the demo data takes `npx supabase db reset --linked`, which wipes everything, the admin address and the test payments included. A free Supabase project pauses after a week without use; Andrei restores it from the dashboard.

## Browser test

Run on `https://ban-platform.vercel.app` with the test card 4242 4242 4242 4242. The sign-in page always shows the same sentence, including when Auth refuses to send.

1. **Passed.** The admin address received a sign-in link, signed in, and opened the review queue. Outbox is in the same admin menu. The Auth user is linked to person 1, who has the `admin` role. No Stripe delivery was expected.
2. **Passed.** The second address applied. The admin accepted. The application is `accepted`, reviewed by person 1, and the outbox has template `accepted` with subject "BEST Alumni Network - You're in! One step left". That letter is stored, not sent (R22).
3. **Passed.** The second address signed in, paid, and became a member. Member number 48, source `stripe`, end date 6 December 2027. The outbox has template `welcome`. `checkout.session.completed` and `invoice.paid` were delivered (`pending_webhooks` 0) and stored in `stripe_events`. No `customer.subscription.deleted` was expected for the first payment.
4. **Passed.** Opening `/pay` again redirected to `/members` and did not open a second Checkout. The database still had one subscription.
5. **Did not pass.** The admin set the end date to 5 December 2026. The member signed in and saw Renew. Clicking Renew did not open Checkout or take a payment. It showed "The payment is being confirmed." Stripe still had the subscription from step 3, status `active`. The end date stayed 5 December 2026. There was no `renewed` email and no `membership_ended` email. The code was not changed: R5 refuses a second Checkout while a subscription is `active`, `trialing`, or `incomplete`, and this date change only updates our database. See the open question below.
6. **Passed.** The end date was put back to 7 December 2027 (the picker saved 7 December, not 6). The subscription was then cancelled in the Stripe dashboard. `customer.subscription.deleted` (`evt_1UjfiHFuVMamFDq4oNH7LMvG`) was delivered (`pending_webhooks` 0) and stored. `memberships.stripe_subscription_id` is null. The person stays a member until 7 December 2027. No `membership_ended` email was written.
7. **Passed.** Resending that same event was delivered again (`pending_webhooks` 0). `stripe_events` still holds it once. Status, end date, subscription id, and the outbox did not change.
