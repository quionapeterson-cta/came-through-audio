-- 2026-12-09: the sync tables, for a database that met the 20261209 migrations before they were fixed.
--
-- Run once in the Supabase SQL Editor (or the Management API's query endpoint). Safe to run twice.
-- It is the same body as `supabase/migrations/20261209200000_sync-staff-gates-fix.sql`.

alter table public.producer_beats
  add column if not exists sync_status text not null default 'none'
    check (sync_status in ('none', 'submitted', 'in_review', 'approved_pending_terms',
                           'active_in_sync', 'rejected')),
  add column if not exists sync_enabled boolean not null default false;

create table if not exists public.sync_submissions (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats (id) on delete cascade,
  producer_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'submitted'
    check (status in ('submitted', 'in_review', 'approved_pending_terms', 'active_in_sync', 'rejected')),
  no_uncleared_samples boolean not null default false,
  co_producers jsonb not null default '[]'::jsonb,
  ipi text not null default '' check (char_length(ipi) <= 40),
  mood text not null default '' check (char_length(mood) <= 60),
  note text not null default '' check (char_length(note) <= 2000),
  staff_note text not null default '' check (char_length(staff_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (beat_id)
);

create table if not exists public.sync_terms (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats (id) on delete cascade,
  producer_id uuid not null references auth.users (id) on delete cascade,
  terms_version text not null default 'v1' check (char_length(terms_version) <= 20),
  producer_signed_at timestamptz,
  producer_signed_name text not null default '' check (char_length(producer_signed_name) <= 160),
  cta_signed_at timestamptz,
  cta_signed_name text not null default '' check (char_length(cta_signed_name) <= 160),
  pdf_r2_key text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (beat_id)
);

create table if not exists public.sync_inquiries (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats (id) on delete cascade,
  producer_id uuid not null references auth.users (id) on delete cascade,
  requester_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 160),
  email text not null check (char_length(email) between 3 and 254),
  company text not null default '' check (char_length(company) <= 160),
  project text not null default '' check (char_length(project) <= 2000),
  status text not null default 'new' check (status in ('new', 'quoted', 'won', 'closed')),
  created_at timestamptz not null default now()
);

grant select on public.sync_submissions to authenticated;
grant select on public.sync_terms to authenticated;
grant select on public.sync_inquiries to authenticated;
grant all on public.sync_submissions to service_role;
grant all on public.sync_terms to service_role;
grant all on public.sync_inquiries to service_role;

alter table public.sync_submissions enable row level security;
alter table public.sync_terms enable row level security;
alter table public.sync_inquiries enable row level security;

drop policy if exists "Sync submissions: owner or staff" on public.sync_submissions;
create policy "Sync submissions: owner or staff" on public.sync_submissions
  for select to authenticated
  using (producer_id = auth.uid() or exists (select 1 from public.user_roles r where r.user_id = auth.uid()));

drop policy if exists "Sync terms: owner or staff" on public.sync_terms;
create policy "Sync terms: owner or staff" on public.sync_terms
  for select to authenticated
  using (producer_id = auth.uid() or exists (select 1 from public.user_roles r where r.user_id = auth.uid()));

drop policy if exists "Sync inquiries: producer, requester or staff" on public.sync_inquiries;
create policy "Sync inquiries: producer, requester or staff" on public.sync_inquiries
  for select to authenticated
  using (
    producer_id = auth.uid()
    or requester_id = auth.uid()
    or exists (select 1 from public.user_roles r where r.user_id = auth.uid())
  );

create index if not exists sync_submissions_status_idx on public.sync_submissions (status, created_at desc);
create index if not exists sync_inquiries_status_idx on public.sync_inquiries (status, created_at desc);
create index if not exists producer_beats_sync_catalog_idx
  on public.producer_beats (sync_status, store_owner_type, created_at desc);
