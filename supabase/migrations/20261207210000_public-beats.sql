-- A public beat store (founder, 2026-12-07): a beat can be shared outside the app with its own link, and it can carry
-- cover art. The slug is made once when the beat is listed and never regenerated, so a link a producer pasted into a DM
-- keeps working after a title edit. Existing rows get a readable slug from their title plus six characters of their id.
alter table public.producer_beats
  add column if not exists public_slug text,
  add column if not exists cover_r2_key text not null default '',
  add column if not exists is_public boolean not null default false;

update public.producer_beats
set public_slug =
  coalesce(
    nullif(trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g')), ''),
    'beat'
  ) || '-' || substr(md5(id::text), 1, 6)
where public_slug is null;

alter table public.producer_beats alter column public_slug set not null;

create unique index if not exists producer_beats_slug_idx
  on public.producer_beats (public_slug);

-- Cover art lives beside the preview in the private producer-beats bucket, so the bucket has to accept images too.
update storage.buckets
set allowed_mime_types = array(
  select distinct type
  from unnest(
    coalesce(allowed_mime_types, array[]::text[])
      || array['image/jpeg', 'image/png', 'image/webp']
  ) as type
)
where id = 'producer-beats';
