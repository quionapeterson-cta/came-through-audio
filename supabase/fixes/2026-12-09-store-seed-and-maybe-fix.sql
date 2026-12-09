-- 2026-12-09: bring the store columns to the database and seed the house owner.
--
-- Run once in the Supabase SQL Editor (or the Management API's query endpoint). It is safe to run twice.
--
--   1. Adds any store column or table that the two 20261209 migrations define and this database does not have yet
--      (the four tier prices, the store columns, `producer_stores` and `order_splits`, the journal page's beat link).
--   2. Marks the house owner: Prod by Karma Came is the account `quionaihmt@gmail.com`.
--
-- Step 1 is written out here, not run from the migration file, because this endpoint takes one statement list and the
-- migration files use `/** … */` comments, which the endpoint refuses.

begin;

-- ------------------------------------------------------------------ four tiers
alter table public.producer_beats
  add column if not exists limited_non_exclusive_price_cents integer not null default 0
    check (limited_non_exclusive_price_cents >= 0),
  add column if not exists limited_exclusive_price_cents integer not null default 0
    check (limited_exclusive_price_cents >= 0),
  add column if not exists store_owner_type text not null default 'independent'
    check (store_owner_type in ('cta_label', 'independent')),
  add column if not exists mood text not null default '' check (char_length(mood) <= 60),
  add column if not exists duration_sec integer check (duration_sec is null or duration_sec >= 0),
  add column if not exists is_exclusive_sold boolean not null default false,
  add column if not exists sync_enabled boolean not null default false,
  add column if not exists sync_status text not null default 'none'
    check (sync_status in ('none', 'submitted', 'in_review', 'approved_pending_terms',
                           'active_in_sync', 'rejected'));

update public.producer_beats
  set limited_exclusive_price_cents = trackout_price_cents
  where limited_exclusive_price_cents = 0 and trackout_price_cents > 0;

alter table public.producer_beats
  add column if not exists available_files jsonb not null
    default '{"mp3": false, "wav": false, "trackout": false}'::jsonb;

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

drop trigger if exists producer_beats_files on public.producer_beats;
create trigger producer_beats_files before insert or update of master_mp3_key, master_wav_key, trackout_zip_key,
  preview_r2_key on public.producer_beats
  for each row execute function public.producer_beats_files();

update public.producer_beats set available_files = available_files;

alter table public.journal_songs
  add column if not exists beat_id uuid,
  add column if not exists producer_id uuid references auth.users (id) on delete set null,
  add column if not exists vocal_take_url text,
  add column if not exists license_status text not null default 'unlicensed_draft'
    check (license_status in ('unlicensed_draft', 'licensed'));

-- ------------------------------------------------------------------ who owns the store
create table if not exists public.producer_stores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  producer_type text not null default 'independent_subscriber'
    check (producer_type in ('label_signed', 'independent_subscriber')),
  is_house_owner boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint producer_stores_house_is_signed check (not is_house_owner or producer_type = 'label_signed')
);

grant select on public.producer_stores to authenticated;
grant all on public.producer_stores to service_role;
alter table public.producer_stores enable row level security;

drop policy if exists "Store types are public" on public.producer_stores;
create policy "Store types are public" on public.producer_stores
  for select to authenticated, anon
  using (true);

-- ------------------------------------------------------------------ the order ledger
create table if not exists public.order_splits (
  id uuid primary key default gen_random_uuid(),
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
  is_adjustment boolean not null default false,
  payout_mode text not null
    check (payout_mode in ('settled_direct', 'settled_connect_split', 'owner_retained',
                           'owed_to_producer', 'paid')),
  payout_reference text,
  stripe_account_id text,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists order_splits_order_idx on public.order_splits (order_id);
create index if not exists order_splits_producer_idx on public.order_splits (producer_id, created_at desc);
create index if not exists order_splits_mode_idx on public.order_splits (payout_mode, created_at desc);
create index if not exists journal_songs_beat_idx on public.journal_songs (beat_id);

grant select on public.order_splits to authenticated;
grant all on public.order_splits to service_role;
alter table public.order_splits enable row level security;

drop policy if exists "A producer reads their splits" on public.order_splits;
create policy "A producer reads their splits" on public.order_splits
  for select to authenticated
  using (producer_id = auth.uid());

-- ------------------------------------------------------------------ the house owner
insert into public.producer_stores (user_id, producer_type, is_house_owner)
select id, 'label_signed', true from auth.users where email = 'quionaihmt@gmail.com'
on conflict (user_id) do update
  set producer_type = 'label_signed', is_house_owner = true, updated_at = now();

-- Every beat the house owner already listed sits in the CTA Official Label Store.
update public.producer_beats
  set store_owner_type = 'cta_label'
  where producer_id = (select id from auth.users where email = 'quionaihmt@gmail.com');

commit;

select p.stage_name, s.producer_type, s.is_house_owner,
       (select count(*) from public.producer_beats b where b.producer_id = s.user_id) as beats
from public.producer_stores s
join public.profiles p on p.id = s.user_id;
