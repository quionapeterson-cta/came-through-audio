-- 2026-12-09, founder: B2B sync licensing.
--
-- Approved terms (founder, 2026-12-09): a sync deal settles to Came Through Audio, and an outside producer's share of the
-- net is 50/50. The producer's half is logged in `order_splits` as `owed_to_producer` and becomes `paid` when it is sent.
--
-- An outside producer's beat cannot go live in sync until two signatures are on one schedule: the producer's and CTA's.
-- A label-signed producer uses `producer_beats.sync_enabled` and never re-applies.
--
-- Nothing existing is rewritten: both tables are new, and a beat's own sync columns already exist.

create table if not exists public.sync_submissions (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats (id) on delete cascade,
  producer_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'submitted'
    check (status in ('submitted', 'in_review', 'approved_pending_terms', 'active_in_sync', 'rejected')),
  -- The producer's declarations: no uncleared samples, and the co-producers with their shares.
  no_uncleared_samples boolean not null default false,
  co_producers jsonb not null default '[]'::jsonb,
  -- The producer's IPI name number, as given on the submission.
  ipi text not null default '' check (char_length(ipi) <= 40),
  mood text not null default '' check (char_length(mood) <= 60),
  note text not null default '' check (char_length(note) <= 2000),
  staff_note text not null default '' check (char_length(staff_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One live submission per beat at a time; a rejected one may be sent again.
  unique (beat_id)
);

create index if not exists sync_submissions_status_idx on public.sync_submissions (status, created_at desc);
create index if not exists sync_submissions_producer_idx on public.sync_submissions (producer_id, created_at desc);

grant select on public.sync_submissions to authenticated;
grant all on public.sync_submissions to service_role;
alter table public.sync_submissions enable row level security;

drop policy if exists "A producer reads their sync submission" on public.sync_submissions;
create policy "A producer reads their sync submission" on public.sync_submissions
  for select to authenticated
  using (producer_id = auth.uid() or public.is_staff(auth.uid()));

drop trigger if exists sync_submissions_touch on public.sync_submissions;
create trigger sync_submissions_touch before update on public.sync_submissions
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------------ the dual-party schedule

/**
 * The separate 50/50 net sync schedule for one outside beat. It is not active until both signatures are on it, and the
 * frozen PDF is the copy both sides signed.
 */
create table if not exists public.sync_terms (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.producer_beats (id) on delete cascade,
  producer_id uuid not null references auth.users (id) on delete cascade,
  terms_version text not null default 'v1' check (char_length(terms_version) <= 20),
  producer_signed_at timestamptz,
  producer_signed_name text not null default '' check (char_length(producer_signed_name) <= 160),
  cta_signed_at timestamptz,
  cta_signed_name text not null default '' check (char_length(cta_signed_name) <= 160),
  /** The frozen PDF, in the private `sync-terms` bucket. */
  pdf_r2_key text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (beat_id)
);

grant select on public.sync_terms to authenticated;
grant all on public.sync_terms to service_role;
alter table public.sync_terms enable row level security;

drop policy if exists "A producer reads their sync terms" on public.sync_terms;
create policy "A producer reads their sync terms" on public.sync_terms
  for select to authenticated
  using (producer_id = auth.uid() or public.is_staff(auth.uid()));

drop trigger if exists sync_terms_touch on public.sync_terms;
create trigger sync_terms_touch before update on public.sync_terms
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------------ inquiries

/** A buyer's request for a sync quote. It is never a lease checkout: a person answers it. */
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

create index if not exists sync_inquiries_beat_idx on public.sync_inquiries (beat_id, created_at desc);
create index if not exists sync_inquiries_status_idx on public.sync_inquiries (status, created_at desc);

grant select on public.sync_inquiries to authenticated;
grant all on public.sync_inquiries to service_role;
alter table public.sync_inquiries enable row level security;

drop policy if exists "A producer reads inquiries on their beats" on public.sync_inquiries;
create policy "A producer reads inquiries on their beats" on public.sync_inquiries
  for select to authenticated
  using (producer_id = auth.uid() or requester_id = auth.uid() or public.is_staff(auth.uid()));

-- ------------------------------------------------------------------ the sync catalog

create index if not exists producer_beats_sync_catalog_idx
  on public.producer_beats (sync_status, store_owner_type, created_at desc);
