-- 2026-12-09: the sync tables' staff gate reads the app's own staff lookup, not a database helper.
--
-- The two sync policies called `public.is_staff(uid)`, which this project never defined: staff is decided in the app
-- by `resolveAccess` over `public.user_roles` (`staff-access.server.ts`). A policy that called a missing function would
-- have made the whole migration fail. This replaces both policies, and creates `sync_terms` and `sync_inquiries` again
-- in case only the first failed. Running it twice is safe.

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

-- Policies: the outside producer reads their own rows, and staff read every row through `user_roles`.
drop policy if exists "A producer reads their sync submission" on public.sync_submissions;
drop policy if exists "Sync submissions: owner or staff" on public.sync_submissions;
create policy "Sync submissions: owner or staff" on public.sync_submissions
  for select to authenticated
  using (
    producer_id = auth.uid()
    or exists (select 1 from public.user_roles r where r.user_id = auth.uid())
  );

drop policy if exists "A producer reads their sync terms" on public.sync_terms;
drop policy if exists "Sync terms: owner or staff" on public.sync_terms;
create policy "Sync terms: owner or staff" on public.sync_terms
  for select to authenticated
  using (
    producer_id = auth.uid()
    or exists (select 1 from public.user_roles r where r.user_id = auth.uid())
  );

drop policy if exists "A producer reads inquiries on their beats" on public.sync_inquiries;
drop policy if exists "Sync inquiries: producer, requester or staff" on public.sync_inquiries;
create policy "Sync inquiries: producer, requester or staff" on public.sync_inquiries
  for select to authenticated
  using (
    producer_id = auth.uid()
    or requester_id = auth.uid()
    or exists (select 1 from public.user_roles r where r.user_id = auth.uid())
  );
