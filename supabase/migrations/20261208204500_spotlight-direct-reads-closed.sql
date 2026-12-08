-- The Spotlight table is server-only (2026-12-08).
--
-- The first version granted SELECT to anon and authenticated and let anyone read a published row straight from
-- PostgREST, because the homepage read it in the browser. The homepage (`readWeeklySpotlight`) and the staff A&R queue
-- now read it through access-checked server functions on the service-role client, so a direct table read is a surface
-- the app does not need. Closing it keeps the editorial blurb and the playlist link to the two places that check who is
-- asking. `service_role` keeps its grant, which is what those two functions use.
drop policy if exists "Anyone reads a published Spotlight" on public.soundcloud_spotlights;

revoke select on public.soundcloud_spotlights from anon, authenticated;

comment on table public.soundcloud_spotlights is
  'Published Weekly Artist Spotlight records. Direct table reads are denied; the homepage and staff use access-checked server functions.';
