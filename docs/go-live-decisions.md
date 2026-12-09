# Decisions before go-live

## Executive summary

**The board's main concern is keeping each member's status in line with their fees.** Handing accounts to a new board is already solved: BAN's Stripe is an organisation account with a master user, and BAN has a password manager. The platform exists for the fees concern: a Stripe payment sets the member's end date, a bank transfer is recorded by an admin, and the status follows the end date.

| | What | Where it stands |
|---|---|---|
| Done | The sign-in fix (M7): nobody can find out from the platform whether an email belongs to a member | Merged and on the demo since 2026-12-09 |
| Next, for fees | Link the subscriptions members already pay in BAN's Stripe to the right person, so their renewals move their end date (README R23) | To plan as the next milestone |
| Next, for fees | Bring in past payments from BAN's Stripe, so each imported member starts with the right end date | Needs a Stripe export from the president |
| Next, for fees | Clean up the members list with the secretary and the treasurer: Active members whose end date has passed, member numbers and emails used twice | Before any real import |
| For the board, later | Decisions 1 and 3 to 8 below | Proposals, not part of the MVP. Only the grace period in decision 3 touches fees |

## Proposals for the board

Not part of the MVP. Nothing here is agreed until the board says so; each agreed point is built in its own pull request before go-live.

| # | Topic | What the platform has now | Proposal | Question for the board |
|---|---|---|---|---|
| 1 | Who owns the accounts | Stripe is already BAN's, reached with `@bestalumni.net` addresses and handed over through a master user. GitHub, Supabase and the host are on test accounts | Follow the Stripe pattern for every account, with the credentials in BAN's password manager | Who holds the master user of the platform's accounts? |
| 3 | Statuses and access | Active member or not, plus one `admin` role. The day after the end date a member sees only Renew | Keep it for go-live; add a grace period ("active, fees due"), which the statutes and the admin spreadsheet both have | Should a member keep access for a while after the end date? How long? Which board roles need which admin rights? |
| 4 | Consent | One consent, given when applying. Imported members have none on the platform | Keep one consent for go-live; a separate one only if a members directory is built | Who in BAN is responsible for GDPR? Do imported members confirm their consent again? |
| 5 | Domain and email sender | The demo runs at `ban-platform.vercel.app` and sends from a test Gmail | `members.bestalumni.net`, sending from a Workspace mailbox such as `members@bestalumni.net` | Who manages the `bestalumni.net` DNS and Workspace? |
| 6 | Fee plans | One fee, €10 a year. One demo payment showed $11.30, so the currency of the Stripe price must be checked | Nothing to change while there is one fee | Does BAN want a reduced, multi-year or supporter fee? |
| 7 | Database backups | Supabase Free: no automatic backups, and it pauses after a quiet week | Stay on Free with our own nightly encrypted backup to BAN's Google Drive, plus a members sheet for the board. Fallback: Supabase Pro, about €280 a year | No cost with our own backup, or €280 a year? |
| 8 | Hosting | Vercel Hobby, which is for non-commercial use only | Move the app to Google Cloud Run under BAN's Workspace: free at BAN's size and handed over with the Workspace | May BAN's Workspace hold a Google Cloud project, with a card on file for its free tier? |

Decisions 7 and 8 together would keep the platform at no cost.
