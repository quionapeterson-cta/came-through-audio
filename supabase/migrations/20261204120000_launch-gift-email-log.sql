-- Which signers have already been emailed their launch gift (founder, 2026-12-04).
--
-- The launch gift is emailed by hand on launch day, and until now nothing recorded that it happened: a signer reached on
-- launch day and one nobody ever reached looked exactly alike in Admin → Company Contracts → Launch gifts, so a press
-- that went nowhere (a host with no sending key, a bounce, a refused resend) left no trace to look for.
--
-- One row per signer, written by the launch-gift server functions through the service role, only after Resend accepts
-- the message. The gift itself is still tracked in `subscriptions` (`launch_gift_<party id>`), which is what says whether
-- the three months started; `sent_at` here never starts, extends or ends anything.
--
-- A table rather than a column on `contract_parties`: a release that is out for signature has its parties frozen by
-- `freeze_sent_contract_parties`, and the launch email goes out precisely while the release is still out for signature.
--
-- `sent_at` is the last launch email that went out (a resend moves it), `sent_by` is the account that pressed the
-- button, and `sent_by_email` keeps the audit trail readable even if that account is later removed.

create table if not exists public.launch_gift_emails (
  party_id uuid primary key references public.contract_parties(id) on delete cascade,
  sent_at timestamptz not null default now(),
  sent_by uuid,
  sent_by_email text
);

alter table public.launch_gift_emails enable row level security;

-- No policy, on purpose: the launch-gift server functions are the only readers and writers, through the service role.
-- A member's own gift comes from /launch-gift, which needs nothing from this table.
revoke all on public.launch_gift_emails from anon, authenticated;

-- The grant the project's other public tables carry. Applied 2026-12-04 after the first version of this file went in
-- without it: the table came up with no privileges for anybody, so the panel's read was denied and every send's record
-- was dropped with only a console warning. `service_role` is the one role that may touch this table.
grant all on table public.launch_gift_emails to service_role;
