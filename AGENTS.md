# AGENTS.md

Rules for every agent working in this repo: Claude Code, Grok Build, Grok Bot, Cursor, Gemini or any other. This is the one file of rules; `CLAUDE.md` only imports it, so change the rules here. Read this file, [README.md](README.md), and the requirements ([docs/PRD.md](docs/PRD.md)) and decisions ([docs/ADR.md](docs/ADR.md)) your change touches, before any change. Andrei Panainte owns the repo and decides what is merged (see Git).

## Data: the rules that matter most

- **No real personal data, ever.** No real names, emails, phone numbers, local groups or payments of real people, in code, tests, seeds, fixtures, commits, issues or pull requests. Use the synthetic samples in `samples/` and the seed script; make up anything else (`@example.com` emails, `+34 600 000 0xx` phones).
- If you see real personal data anywhere in the repo, stop, don't copy it, and tell Andrei.
- Real exports are run only by Andrei, on his machine, from outside this repo. `data/` is git-ignored as a second guard; don't rely on it.
- For Claude Code, `.claude/settings.json` enforces a few rules of this file: no reading `.env.local` or `data/`, no push to `main`, no force-push (even on your own branch), no deleting a remote branch with `git push`, no edit to a merged migration (docs/ADR.md, ADR-030). Every other agent follows them itself. To run `npm run test:db`, make `.env.local` with `npm run env:local` once the local stack is up.
- **No secrets in git.** Keys live in `.env.local`, which is git-ignored. `.env.example` lists the variable names with empty values.
- **Stripe test mode only.** Keys start with `sk_test_` / `pk_test_`. Never use, ask for or commit a live key (`sk_live_`), and never call the live Stripe API.
- Don't send real emails or messages to anyone yourself. The app writes every email to the `outbox` table and sends it only when `SEND_EMAILS` is on (docs/PRD.md, R22): locally to Mailpit, on the demo only to Andrei's test addresses. Never turn sending on with real BAN members in the database.

## Git

- **Never commit to `main` and never push to `main`.** Every change goes on its own branch and through a pull request, even a one-line change to the docs or to this file, and even when Andrei asks to "put it on Git": that means a branch and a pull request. (Rule since 2026-12-05.)
- **Branch name:** `<agent>/<milestone>-<short-task>`, lowercase and hyphenated, for example `grok/m1-seed-script`, `claude/m4-stripe-webhook`, `gemini/m2-phone-normalise`. A change to the docs uses `docs` in place of the milestone, for example `claude/docs-git-rules`.
- **One task per branch, one agent per branch.** Don't push to another agent's branch. Before you start, check the open pull requests: if one already covers the task or touches the same files, don't start a second one; say so instead.
- **Small pull requests:** one milestone step at a time, ideally under 400 changed lines. A large change is split.
- **Commit messages:** an imperative subject under 72 characters (`Add phone normalisation to the importer`), a blank line, then why. End with a trailer naming the agent, for example `Co-Authored-By: Grok Bot` or `Co-Authored-By: Claude`.
- **Never** force-push, rebase or rewrite history on a branch someone else works on, delete any branch (on GitHub or locally), change repo settings, add collaborators, add or change remotes, or create releases and tags.
- **Before you open a pull request:** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass locally, and `npm run test:db` on the local stack when the change touches the database, and the branch is up to date with `main` (merge `main` into it; don't rebase a shared branch).
- **Pull request description:** the milestone and step, what changed, how you tested it, which requirements (by number) it adds, changes or removes, which "Done when" criteria from docs/PRD.md are now met, and open questions. Open questions go here, not into guesses in the code.
- **Reviews.** Every pull request gets one review from a fresh agent session that didn't write it, except tiny docs-only changes (a typo, a status change). The reviewer reads it against docs/PRD.md, docs/ADR.md and this file; checks correctness, security, accessibility, tests and docs, and reports only real problems and gaps against the spec, not style or taste; runs `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:db` (never the end-to-end tests unless Andrei asks); changes no code; and posts its findings as one pull request review, each labelled Blocker, Fix or Nit. The author applies every Fix on the same branch without waiting for Andrei, applies a Nit only when it clearly helps, says in the pull request what changed or why not, and marks it ready again once the checks pass. Only Blockers and findings that need a product decision go to Andrei first. A review that starts with `@cursor` reaches the Cursor agent that opened the pull request (Grok Build runs as one). Merging stays Andrei's.
- **End-to-end tests run only when the repo owner asks** (docs/ADR.md, ADR-024): `npm run test:e2e` on the local stack, or the "End-to-end tests" workflow started by hand. Never add a push, pull request or schedule trigger to it, and don't start it yourself unless asked. When a page that a manual case uses changes, update its test in `e2e/` in the same pull request.
- **The checks must be green.** GitHub Actions runs lint, types, tests, build and the secret scan on every pull request (docs/ADR.md, ADR-007). A pull request with a red check isn't ready: fix it, don't switch the check off or weaken it. Changing the workflow needs Andrei's OK in the pull request.
- **Who merges.** Andrei merges every pull request, with one exception: **Claude may squash-merge its own pull requests** when Andrei has asked for the change in a Claude session and every check is green (Andrei's decision, 2026-12-05). No other agent merges anything, and no agent ever merges another agent's pull request.
- **Merging is squash only, and branches are deleted automatically.** Pull requests are merged with "Squash and merge": each pull request becomes one commit on `main`, titled with the pull request's title, so write a clear title. After a successful merge GitHub deletes the branch by itself (repo settings since 2026-12-05). **No agent deletes a branch by hand**, on GitHub or locally, before or after the merge. Start each new task from an up-to-date `main` (`git switch main && git pull`).

## How to work

- Follow the milestones in docs/PRD.md, in order. Build only requirements that are Agreed, never Proposed ones (docs/PRD.md, "Rules for this file"). Don't start a milestone whose predecessor isn't merged.
- **The stack is fixed** (docs/ADR.md, ADR-006). Don't add a framework, a database, a hosted service or a heavy dependency without asking in the pull request first. Prefer what Next.js, Supabase and Stripe already offer.
- Write a test for every rule in the PRD's findings tables that your change touches.
- **Requirements and decisions are written once.** A requirement lives only in docs/PRD.md and a decision only in docs/ADR.md; elsewhere, point to them by number (R22, ADR-013). Before adding, changing or removing one, search both files for the same subject and resolve any conflict or duplicate in the same pull request.
- Follow the visual design of docs/ADR.md, ADR-027: the board mock-up, in plain CSS. No styling library or UI kit without asking in the pull request first.
- Don't contact anyone, sign up for any service, or create accounts on Andrei's behalf. If something needs an account, a key or a person, write it in the pull request.
- **The online demo** (since D) holds synthetic people and Andrei's test addresses only: never a real BAN member's data. Creating projects inside the accounts Andrei connected, when a milestone asks for it, is not creating an account. Its secrets live in Vercel's and Supabase's settings, never in the repo, a pull request or a chat.
- Code, comments, commits and docs are in English.
- **Database changes go in a new migration.** Never edit a migration that is already merged; fix it with a new one.
- **No apostrophes in SQL comments** (migrations and seed): write "the BAN files", not "BAN's files". The Supabase CLI (3.5.0) then splits the file into statements wrongly, and `supabase start` or `npm run db:reset` fails on the first statement with a misleading "already exists" error. Apostrophes inside SQL strings, escaped as `''`, are fine.
- When this file and a request disagree, this file wins; say so in the pull request.
