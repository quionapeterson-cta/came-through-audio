-- 2026-12-09, founder: four beat license tiers, one beat catalog, and the order ledger.
--
-- Approved by the founder on 2026-12-09 in the refactor brief:
--   * Four license tiers: Non-Exclusive (MP3), Limited Non-Exclusive (WAV only), Limited Exclusive (WAV + trackout),
--     Exclusive (everything). Trackout becomes Limited Exclusive; no tier is lost.
--   * A sold beat keeps one audio tag in every tier, Exclusive included.
--   * Independent producers keep 100% of a sale (direct charge, 0% CTA).
--   * A signed producer who is not the house owner keeps 100% on Non-Exclusive and Limited Non-Exclusive, and 75% on
--     Limited Exclusive and Exclusive (25% CTA), settled through a destination charge to their Connect account.
--   * The house owner (Prod by Karma Came) settles to CTA Stripe and is logged as owner_retained.
--   * Sync income owed to an outside producer is 50/50 of net, logged owed_to_producer then paid.
--
-- Nothing existing is rewritten: every column is additive, the old three tier names stay valid on existing rows, and
-- the ledger keeps every row forever.

-- ------------------------------------------------------------------ the four tiers

alter table public.producer_beats
  add column if not exists limited_non_exclusive_price_cents integer not null default 0
    check (limited_non_exclusive_price_cents >= 0),
  add column if not exists limited_exclusive_price_cents integer not null default 0
    check (limited_exclusive_price_cents >= 0);

-- A beat's old trackout price is its Limited Exclusive price from now on, and a beat with no price there starts on it.
update public.producer_beats
  set limited_exclusive_price_cents = trackout_price_cents
  where limited_exclusive_price_cents = 0 and trackout_price_cents > 0;

alter table public.beat_orders
  drop constraint if exists beat_orders_license_tier_check;

alter table public.beat_orders
  add constraint beat_orders_license_tier_check
  check (license_tier in ('non_exclusive', 'limited_non_exclusive', 'limited_exclusive',
                          'exclusive', 'trackout'));

alter table public.beat_offers
  drop constraint if exists beat_offers_license_tier_check;

alter table public.beat_offers
  add constraint beat_offers_license_tier_check
  check (license_tier in ('non_exclusive', 'limited_non_exclusive', 'limited_exclusive',
                          'exclusive', 'trackout'));

-- ------------------------------------------------------------------ who owns the store

/**
 * One row per producer who can sell a beat. `label_signed` beats sit in the CTA Official Label Store and in Beat Hub;
 * an `independent_subscriber` beat sits only in that producer's own store and in Beat Hub. `is_house_owner` marks the
 * label's own producer (Prod by Karma Came), whose sales settle to Came Through Audio's own Stripe account.
 *
 * `signature` is the founder's, not a member's: the app never lets an account make itself label-signed or a house owner.
 */
create table if not exists public.producer_stores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  producer_type text not null default 'independent_subscriber'
    check (producer_type in ('label_signed', 'independent_subscriber')),
  is_house_owner boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Only a signed producer can be the house owner.
  constraint producer_stores_house_is_signed check (not is_house_owner or producer_type = 'label_signed')
);

grant select on public.producer_stores to authenticated;
grant all on public.producer_stores to service_role;
alter table public.producer_stores enable row level security;

-- Every producer's type is public: the store shows it on every row.
drop policy if exists "Store types are public" on public.producer_stores;
create policy "Store types are public" on public.producer_stores
  for select to authenticated, anon
  using (true);

drop trigger if exists producer_stores_touch on public.producer_stores;
create trigger producer_stores_touch before update on public.producer_stores
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------------ the beat record

alter table public.producer_beats
  add column if not exists store_owner_type text not null default 'independent'
    check (store_owner_type in ('cta_label', 'independent')),
  add column if not exists mood text not null default '' check (char_length(mood) <= 60),
  add column if not exists duration_sec integer check (duration_sec is null or duration_sec >= 0),
  add column if not exists is_exclusive_sold boolean not null default false,
  add column if not exists sync_enabled boolean not null default false,
  add column if not exists sync_status text not null default 'none'
    check (sync_status in ('none', 'submitted', 'in_review', 'approved_pending_terms',
                           'active_in_sync', 'rejected'));

-- A standing show of what the beat can deliver, kept in step with its file keys.
create or replace function public.producer_beats_files()
returns trigger
language plpgsql
as $$
begin
  new.available_files = jsonb_build_object(
    'mp3', coalesce(nullif(new.master_mp3_key, ''), nullif(new.preview_r2_key, '')) is not null,
    'wav', coalesce(nullif(new.master_wav_key, ''), '') <> '',
    'trackout', coalesce(nullif(new.trackout_zip_key, ''), '') <> ''
  );
  return new;
end;
$$;

alter table public.producer_beats
  add column if not exists available_files jsonb not null
    default '{"mp3": false, "wav": false, "trackout": false}'::jsonb;

drop trigger if exists producer_beats_files on public.producer_beats;
create trigger producer_beats_files before insert or update of master_mp3_key, master_wav_key, trackout_zip_key,
  preview_r2_key on public.producer_beats
  for each row execute function public.producer_beats_files();

-- Fill the column for rows that already existed.
update public.producer_beats set available_files = available_files;

create index if not exists producer_beats_sync_idx on public.producer_beats (sync_status, sync_enabled);

-- ------------------------------------------------------------------ the order ledger

/**
 * One row per cleared checkout, written once and never changed. A refund or a chargeback writes a new negative row, so
 * the ledger still says what was earned before the money came back.
 *
 *   payout_mode 'settled_direct'         a direct charge on an independent producer's account; 100% theirs.
 *   payout_mode 'settled_connect_split'  a destination charge to a signed producer's account; CTA's cut is the fee.
 *   payout_mode 'owner_retained'         the house owner's beat: the money settled to CTA's own account.
 *   payout_mode 'owed_to_producer'       CTA holds the money (a sync deal) and owes the producer their net share.
 *   payout_mode 'paid'                   the owed share was sent; `payout_reference` names the transfer.
 */
create table if not exists public.order_splits (
  id uuid primary key default gen_random_uuid(),
  -- No foreign key to the order: a ledger row outlives a deleted listing and is never cascaded away.
  order_id uuid,
  beat_id uuid,
  producer_id uuid references auth.users (id) on delete set null,
  store_owner_type text not null default 'independent'
    check (store_owner_type in ('cta_label', 'independent')),
  license_tier text,
  kind text not null default 'license' check (kind in ('license', 'refund', 'chargeback', 'sync')),
  gross_amount integer not null check (gross_amount >= 0),
  stripe_fee integer not null default 0 check (stripe_fee >= 0),
  cta_cut integer not null default 0 check (cta_cut >= 0),
  producer_net integer not null default 0 check (producer_net >= 0),
  -- True for a refund or chargeback row, whose three money columns are stored positive and read as a debit.
  is_adjustment boolean not null default false,
  payout_mode text not null
    check (payout_mode in ('settled_direct', 'settled_connect_split', 'owner_retained',
                           'owed_to_producer', 'paid')),
  payout_reference text,
  /** The Stripe account that took the money, when one did. */
  stripe_account_id text,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists order_splits_order_idx on public.order_splits (order_id);
create index if not exists order_splits_producer_idx on public.order_splits (producer_id, created_at desc);
create index if not exists order_splits_mode_idx on public.order_splits (payout_mode, created_at desc);

grant select on public.order_splits to authenticated;
grant all on public.order_splits to service_role;
alter table public.order_splits enable row level security;

-- A producer reads their own rows; staff read every row; only the service role writes one.
drop policy if exists "A producer reads their splits" on public.order_splits;
create policy "A producer reads their splits" on public.order_splits
  for select to authenticated
  using (producer_id = auth.uid() or public.is_staff(auth.uid()));

-- A ledger row is evidence: it cannot be changed or deleted.
create or replace function public.order_splits_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'A split row is kept as it was written and cannot be changed or deleted.';
end;
$$;

drop trigger if exists order_splits_immutable on public.order_splits;
create trigger order_splits_immutable before update or delete on public.order_splits
  for each row execute function public.order_splits_immutable();

-- ------------------------------------------------------------------ the journal page

alter table public.journal_songs
  add column if not exists beat_id uuid,
  add column if not exists producer_id uuid references auth.users (id) on delete set null,
  add column if not exists vocal_take_url text,
  add column if not exists license_status text not null default 'unlicensed_draft'
    check (license_status in ('unlicensed_draft', 'licensed'));

-- The beat link is not a foreign key: a sold-out or removed beat still leaves the writer's page as it was.
create index if not exists journal_songs_beat_idx on public.journal_songs (beat_id);
