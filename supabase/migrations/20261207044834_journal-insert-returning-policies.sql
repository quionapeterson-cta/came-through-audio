-- A new journal row is returned to its writer in the same statement that inserts it, and the read policy was counting
-- through a STABLE helper. That helper's snapshot cannot see the row it is checking, so the owner's own first save
-- failed with "new row violates row-level security policy". The owner path is now a direct column comparison; the
-- invited-writer path still goes through the access helper.

drop policy if exists "Owners and invited writers read a journal" on public.journal_books;
create policy "Owners and invited writers read a journal" on public.journal_books
  for select to authenticated
  using (user_id = auth.uid() or public.journal_book_access(id, auth.uid()) <> 'none');

drop policy if exists "Owners and invited writers read songs" on public.journal_songs;
create policy "Owners and invited writers read songs" on public.journal_songs
  for select to authenticated
  using (
    public.journal_book_owner(book_id) = auth.uid()
    or public.journal_song_access(id, auth.uid()) <> 'none'
  );
