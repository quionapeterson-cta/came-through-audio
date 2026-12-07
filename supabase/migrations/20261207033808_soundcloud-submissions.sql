-- 2026-12-07, founder: SoundCloud & Artist Spotlight submissions, plus the staff A&R queue.
--
-- Fifty tracks a week for the whole queue, two a week from one artist (one after three filled weeks), a double pass in
-- the staff swipe session, and a weekly Spotlight an admin publishes to the homepage. The numbering rules live in
-- src/lib/soundcloud.ts; this file is the storage they run on.
--
-- Every write goes through a server function using the service role, after it has checked the caps again. The policies
-- below are the second lock: an artist reads their own rows, staff read the queue, and the published Spotlight is the
-- only part a visitor can read.

create table if not exists public.soundcloud_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  track_title text not null check (char_length(track_title) between 1 and 120),
  artist_name text not null check (char_length(artist_name) between 1 and 120),
  genre text not null check (char_length(genre) between 1 and 60),
  mp3_path text not null,
  perpetual_playlist_agreement boolean not null default false
    check (perpetual_playlist_agreement),
  -- The Monday 7:00 AM ET week the track belongs to, stored as a plain date so a recount is one equality.
  week_start date not null,
  -- Set by the server the moment a track reaches three positive staff votes.
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.soundcloud_submissions is
  'One artist''s weekly SoundCloud submission. The weekly cap and the per-artist limit are enforced in src/lib/soundcloud.ts and rechecked server-side before every upload.';

create index if not exists soundcloud_submissions_week_idx
  on public.soundcloud_submissions (week_start, created_at);
create index if not exists soundcloud_submissions_artist_week_idx
  on public.soundcloud_submissions (user_id, week_start);

create table if not exists public.soundcloud_votes (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.soundcloud_submissions (id) on delete cascade,
  voter_id uuid not null references auth.users (id) on delete cascade,
  -- Each track is heard twice, so a round is part of the vote's identity.
  round smallint not null check (round in (1, 2)),
  vote text not null check (vote in ('approve', 'pass')),
  created_at timestamptz not null default now(),
  unique (submission_id, voter_id, round)
);

comment on table public.soundcloud_votes is
  'Staff votes on a SoundCloud submission, one row per reviewer per pass. Three positive votes put a track on the playlist.';

create index if not exists soundcloud_votes_submission_idx
  on public.soundcloud_votes (submission_id);

create table if not exists public.soundcloud_spotlights (
  id uuid primary key default gen_random_uuid(),
  -- One published Spotlight a week; publishing again replaces this week's pick.
  week_start date not null unique,
  submission_id uuid not null references public.soundcloud_submissions (id) on delete cascade,
  editorial_blurb text not null check (char_length(editorial_blurb) between 1 and 800),
  playlist_url text,
  published_by uuid references auth.users (id) on delete set null,
  published_at timestamptz not null default now()
);

comment on table public.soundcloud_spotlights is
  'A published Weekly Artist Spotlight: the admin''s own blurb around the week''s highest-voted approved track.';

alter table public.soundcloud_submissions enable row level security;
alter table public.soundcloud_votes enable row level security;
alter table public.soundcloud_spotlights enable row level security;

grant select on public.soundcloud_submissions to authenticated;
grant all on public.soundcloud_submissions to service_role;
grant select on public.soundcloud_votes to authenticated;
grant all on public.soundcloud_votes to service_role;
grant select on public.soundcloud_spotlights to anon, authenticated;
grant all on public.soundcloud_spotlights to service_role;

drop policy if exists "Artists read their own submissions" on public.soundcloud_submissions;
create policy "Artists read their own submissions" on public.soundcloud_submissions
  for select to authenticated
  using (auth.uid() = user_id or public.is_staff(auth.uid()));

drop policy if exists "Staff read the queue votes" on public.soundcloud_votes;
create policy "Staff read the queue votes" on public.soundcloud_votes
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- The homepage reads the published Spotlight through the server, and a signed-out visitor may read it too.
drop policy if exists "Anyone reads a published Spotlight" on public.soundcloud_spotlights;
create policy "Anyone reads a published Spotlight" on public.soundcloud_spotlights
  for select to anon, authenticated
  using (true);

-- The MP3s are private: the browser uploads with a signed URL the server issues, and playback uses a signed link.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'soundcloud-submissions',
  'soundcloud-submissions',
  false,
  26214400,
  array['audio/mpeg', 'audio/mp3', 'audio/mpeg3', 'audio/x-mpeg-3']
)
on conflict (id) do nothing;
