-- Real sending of the outbox emails (R22, since the MVP is complete).
-- Each row gets a delivery state. Rows written before this migration are
-- marked skipped, so turning sending on never mails old test emails.

alter table public.outbox
  add column delivery text not null default 'skipped'
    check (delivery in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  add column sent_at timestamptz;

alter table public.outbox
  alter column delivery set default 'pending';

-- Only the server, with the secret key, changes the delivery state.
-- Admins keep reading the outbox through the existing select policy.
