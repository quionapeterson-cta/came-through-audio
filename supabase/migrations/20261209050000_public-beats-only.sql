-- A private beat is private, even to a signed-in member (founder, 2026-12-09).
--
-- "The store reads published beats" let any authenticated account select every published row, public or not, so a
-- producer's unlisted beat — its prices, its title and its storage keys — was readable by anyone with an account. The
-- storefront shows a beat only when it is both published and public; the owner keeps their own rows whatever their flags
-- say, which is what the beat hub lists. The bucket has no policy of its own, so a key was never a file, but a private
-- listing must not be readable at all.
--
-- Applied to this project on 2026-12-09.

drop policy if exists "The store reads published beats" on public.producer_beats;

create policy "The store reads public beats" on public.producer_beats
  for select to authenticated
  using ((is_published and is_public) or producer_id = auth.uid());
