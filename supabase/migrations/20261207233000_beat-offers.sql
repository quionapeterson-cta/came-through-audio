-- Beat licence offers (founder, 2026-12-07): a purchaser may name a price for a licence and the producer decides.
-- An offer is only a request. Nothing is charged until an accepted offer opens a Checkout Session, and nothing is
-- delivered until that session is paid.
create table if not exists public.beat_offers (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  producer_id uuid not null references auth.users (id) on delete cascade,
  license_tier text not null check (license_tier in ('non_exclusive', 'trackout', 'exclusive')),
  amount_cents integer not null check (amount_cents >= 100),
  buyer_legal_name text not null check (char_length(buyer_legal_name) between 1 and 160),
  buyer_pro text not null default '' check (char_length(buyer_pro) <= 40),
  buyer_ipi text not null default '' check (char_length(buyer_ipi) <= 40),
  message text not null default '' check (char_length(message) <= 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  stripe_session_id text,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (buyer_id <> producer_id)
);

-- One offer stands at a time per buyer per beat; an answered one no longer blocks a new offer.
create unique index if not exists beat_offers_one_pending_idx
  on public.beat_offers (beat_id, buyer_id)
  where status = 'pending';
create index if not exists beat_offers_producer_idx
  on public.beat_offers (producer_id, created_at desc);
create index if not exists beat_offers_buyer_idx
  on public.beat_offers (buyer_id, created_at desc);

-- The order an accepted offer opens points back at it, once.
alter table public.beat_orders
  add column if not exists offer_id uuid unique references public.beat_offers (id) on delete set null;

alter table public.beat_offers enable row level security;
grant select, insert on public.beat_offers to authenticated;

-- A buyer writes only their own offer, only as pending, and only against a beat that is really for sale by the producer
-- the row names. No client policy updates or deletes: answering an offer is the server's write, after its own check.
drop policy if exists beat_offers_buyer_insert on public.beat_offers;
create policy beat_offers_buyer_insert on public.beat_offers
  for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and status = 'pending'
    and buyer_id <> producer_id
    and exists (
      select 1 from public.producer_beats b
      where b.id = beat_id
        and b.producer_id = producer_id
        and b.is_published
        and coalesce(b.is_public, false)
    )
  );

drop policy if exists beat_offers_party_read on public.beat_offers;
create policy beat_offers_party_read on public.beat_offers
  for select to authenticated
  using (buyer_id = auth.uid() or producer_id = auth.uid());
