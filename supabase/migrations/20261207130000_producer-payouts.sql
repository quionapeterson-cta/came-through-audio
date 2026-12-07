-- 2026-12-07, founder: producer payouts.
--
-- The deal room and the beat store hold the money on the platform until it is earned. This adds the one account a
-- producer connects (Stripe Express), and the payout state on the two rows that can owe them money. Nothing existing is
-- rewritten: every column is additive, and a deal or order that predates this keeps 'unpaid' as its status.
--
-- The payout is recorded on the row that earned it, never inferred from a bank balance: `payout_status` is
-- 'unpaid' → 'pending' (earned, waiting on a connected account) → 'paid' (the transfer id and its time are on the row).
-- `journal_collaborator_id` / `journal_deal_id` on `invite_sends` let the existing invite limits count a journal invite
-- the same way they count a split-sheet one.

create table if not exists public.producer_payout_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_account_id text not null unique,
  details_submitted boolean not null default false,
  payouts_enabled boolean not null default false,
  charges_enabled boolean not null default false,
  country text not null default 'US',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select on public.producer_payout_accounts to authenticated;
grant all on public.producer_payout_accounts to service_role;
alter table public.producer_payout_accounts enable row level security;

-- A producer reads their own: the Connected account id is theirs, and nobody else needs it.
drop policy if exists "A producer reads their payout account" on public.producer_payout_accounts;
create policy "A producer reads their payout account" on public.producer_payout_accounts
  for select to authenticated
  using (user_id = auth.uid());

-- Staff can check whether a payout is possible, without the account secret (the id alone moves no money).
drop policy if exists "Staff read payout accounts" on public.producer_payout_accounts;
create policy "Staff read payout accounts" on public.producer_payout_accounts
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- ------------------------------------------------------------------ deals

alter table public.producer_deals
  add column if not exists payout_status text not null default 'unpaid'
    check (payout_status in ('unpaid', 'pending', 'paid', 'failed')),
  add column if not exists stripe_transfer_id text,
  add column if not exists paid_out_at timestamptz,
  add column if not exists payout_error text;

create index if not exists producer_deals_payout_idx
  on public.producer_deals (payout_status, paid_out_at);

-- ------------------------------------------------------------------ beat orders

alter table public.beat_orders
  add column if not exists platform_fee_bps integer not null default 1000
    check (platform_fee_bps between 0 and 10000),
  add column if not exists payout_status text not null default 'unpaid'
    check (payout_status in ('unpaid', 'pending', 'paid', 'failed')),
  add column if not exists stripe_transfer_id text,
  add column if not exists paid_out_at timestamptz,
  add column if not exists payout_error text;

create index if not exists beat_orders_payout_idx
  on public.beat_orders (payout_status, paid_out_at);

-- ------------------------------------------------------------------ invite counting

alter table public.invite_sends
  add column if not exists journal_collaborator_id uuid,
  add column if not exists journal_deal_id uuid;

create index if not exists invite_sends_journal_collaborator
  on public.invite_sends (journal_collaborator_id, sent_at);
create index if not exists invite_sends_journal_deal
  on public.invite_sends (journal_deal_id, sent_at);
