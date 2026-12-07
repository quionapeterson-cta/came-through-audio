-- A card on file for beat offers (founder, 2026-12-07): the buyer saves a card before making an offer, so an accepted
-- offer can be charged off-session and the licence lands immediately. The row holds Stripe ids only — never a card
-- number, expiry or CVC — and a member can read (not write) their own row. Writes go through the server.
create table if not exists public.buyer_cards (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null,
  payment_method_id text,
  brand text,
  last4 text,
  updated_at timestamptz not null default now()
);

alter table public.buyer_cards enable row level security;
grant select on public.buyer_cards to authenticated;

drop policy if exists buyer_cards_read_own on public.buyer_cards;
create policy buyer_cards_read_own on public.buyer_cards
  for select to authenticated
  using (user_id = auth.uid());
