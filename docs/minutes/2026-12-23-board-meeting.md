# Minutes: platform meeting, 23 December 2026

Decisions and actions only. Requirements live in [PRD.md](../PRD.md) and technical decisions in [ADR.md](../ADR.md); nothing here is agreed for building until it is marked Agreed there.

## Decisions

- **One platform.** The working platform and the board's design mock-up are merged into one project, in this repository. This comes first.
- **Phase 1 is the priority:** registration, verification, payment and admin oversight. Events and networking come later.
- **Proof of BEST:** a BEST Private Area profile link or a best.eu.org email address; otherwise three existing BAN members who vouch. For vouching, the board checks the names before the platform contacts anyone.
- **BAN address:** every member gets a @bestalumni.net address as their unique identifier.
- **Google Groups stay for now.**
- **Hosting:** Google Cloud Run, after the merge. It is provisional until the board approves the yearly cost.
- **Testing:** a separate test environment with made-up data, Stripe's test mode and Google Workspace, before go-live.

## Correction after the meeting

- **BAN accounts:** the meeting spoke of an address that only forwards. The President corrected this in writing on 24 December: members get normal @bestalumni.net accounts with an inbox, and forwarding to a personal address is their choice.

## Actions

| Action | Who |
|---|---|
| Merge the design into the platform | IT team |
| Set up the test environment | IT team |
| Prepare the move to Google Cloud Run, with backups | IT team |
| Confirm the database costs | IT team |
| Decide on the database: Supabase or Google Cloud SQL | IT team and President |
| Update the requirements and send the conclusions to the board | IT team |
| Approve the hosting cost | Board |
| Sign off the requirements | President |

## Open points

- Does someone approve each BAN account, and what happens to it when a membership ends?
- Is a best.eu.org address enough proof on its own, and is vouching only a fallback?
- How does the platform connect to Google Groups?
