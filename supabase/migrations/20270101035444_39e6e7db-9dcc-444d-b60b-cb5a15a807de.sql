CREATE OR REPLACE FUNCTION public.journal_book_access(book uuid, member uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN public._may_probe(member) THEN coalesce((
    SELECT CASE WHEN b.user_id = member THEN 'owner'
      WHEN EXISTS (SELECT 1 FROM public.journal_songs s JOIN public.journal_collaborators c ON c.song_id = s.id
        WHERE s.book_id = b.id AND c.invitee_user_id = member AND c.status = 'accepted') THEN 'view'
      ELSE 'none' END FROM public.journal_books b WHERE b.id = book), 'none') ELSE 'none' END;
$$;
CREATE OR REPLACE FUNCTION public.journal_song_access(song uuid, member uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN public._may_probe(member) THEN coalesce((
    SELECT CASE WHEN b.user_id = member THEN 'owner'
      WHEN EXISTS (SELECT 1 FROM public.journal_collaborators c WHERE c.song_id = s.id AND c.invitee_user_id = member
        AND c.status = 'accepted' AND c.permission = 'edit') THEN 'edit'
      WHEN EXISTS (SELECT 1 FROM public.journal_collaborators c WHERE c.song_id = s.id AND c.invitee_user_id = member
        AND c.status = 'accepted') THEN 'view' ELSE 'none' END
    FROM public.journal_songs s JOIN public.journal_books b ON b.id = s.book_id WHERE s.id = song), 'none') ELSE 'none' END;
$$;
CREATE OR REPLACE FUNCTION public.journal_book_owner(book uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT b.user_id FROM public.journal_books b WHERE b.id = book AND (
    public._may_probe(b.user_id) OR EXISTS (
      SELECT 1 FROM public.journal_songs s JOIN public.journal_collaborators c ON c.song_id = s.id
      WHERE s.book_id = b.id AND c.invitee_user_id = auth.uid() AND c.status = 'accepted'));
$$;
CREATE OR REPLACE FUNCTION public.deal_party(deal uuid, member uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public._may_probe(member) AND EXISTS (
    SELECT 1 FROM public.producer_deals d WHERE d.id = deal AND (d.songwriter_id = member OR d.producer_id = member));
$$;

-- Existing server code verifies the emailed link and code before signing.
REVOKE EXECUTE ON FUNCTION public.sign_contract_by_link(uuid,text,text,text,jsonb), public.contract_is_complete(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sign_contract_by_link(uuid,text,text,text,jsonb), public.contract_is_complete(uuid) TO service_role;

DO $$
DECLARE
  book_id uuid; song_id uuid; owner_id uuid; deal_id uuid; deal_member uuid;
  outsider_id uuid;
  previous_role text := current_setting('role');
  previous_sub text := current_setting('request.jwt.claim.sub', true);
  previous_claims text := current_setting('request.jwt.claims', true);
  signature text;
BEGIN
  SELECT b.id, b.user_id, s.id INTO book_id, owner_id, song_id
    FROM public.journal_books b JOIN public.journal_songs s ON s.book_id=b.id LIMIT 1;
  SELECT id, songwriter_id INTO deal_id, deal_member FROM public.producer_deals LIMIT 1;
  LOOP
    outsider_id := gen_random_uuid();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=outsider_id)
      AND NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=outsider_id)
      AND NOT EXISTS (SELECT 1 FROM public.journal_collaborators WHERE invitee_user_id=outsider_id);
  END LOOP;
  IF book_id IS NOT NULL THEN
    PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', owner_id::text, 'role', 'authenticated')::text, true);
    PERFORM set_config('role','authenticated',true);
    IF public.journal_book_access(book_id, owner_id) <> 'owner' OR public.journal_song_access(song_id, owner_id) <> 'owner'
      OR public.journal_book_owner(book_id) IS DISTINCT FROM owner_id THEN
      RAISE EXCEPTION 'Journal owner lost existing access';
    END IF;
    PERFORM set_config('role', previous_role, true);
  END IF;
  IF deal_id IS NOT NULL AND deal_member IS NOT NULL THEN
    PERFORM set_config('request.jwt.claim.sub', deal_member::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', deal_member::text, 'role', 'authenticated')::text, true);
    PERFORM set_config('role','authenticated',true);
    IF public.deal_party(deal_id, deal_member) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Deal participant lost existing access';
    END IF;
    PERFORM set_config('role', previous_role, true);
  END IF;
  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', outsider_id::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('role','authenticated',true);
  IF book_id IS NOT NULL THEN
    IF public.journal_book_access(book_id, owner_id) <> 'none' OR public.journal_song_access(song_id, owner_id) <> 'none'
      OR public.journal_book_owner(book_id) IS NOT NULL THEN
      RAISE EXCEPTION 'Unrelated account can probe journal ownership';
    END IF;
  END IF;
  IF deal_id IS NOT NULL AND deal_member IS NOT NULL AND public.deal_party(deal_id, deal_member) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Unrelated account can probe deal membership';
  END IF;
  PERFORM set_config('role', previous_role, true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(previous_sub,''),true);
  PERFORM set_config('request.jwt.claims', coalesce(previous_claims,''),true);
  FOREACH signature IN ARRAY ARRAY['public.sign_contract_by_link(uuid,text,text,text,jsonb)','public.contract_is_complete(uuid)'] LOOP
    IF has_function_privilege('authenticated', signature,'EXECUTE') OR has_function_privilege('anon', signature,'EXECUTE')
      OR NOT has_function_privilege('service_role', signature,'EXECUTE') THEN
      RAISE EXCEPTION 'Server-only contract helper permissions are incorrect: %', signature;
    END IF;
  END LOOP;
END;
$$;