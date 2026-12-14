-- A split sheet with no owner said the owner's plan was the problem (founder, 2026-12-14). The signer read "Ask the
-- owner to check their plan", but there is no owner to ask. The two calls now name that case first.
--
-- Everything else is the live function, unchanged: the same columns, the same checks in the same order (the email
-- check, then the plan, then the typed name), so a sentence is the only thing this adds.
CREATE OR REPLACE FUNCTION public.get_split_invite(_row_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; result jsonb;
BEGIN
  SELECT s.*, coalesce(c.track_title, s.track_title) AS song_title, coalesce(c.artist_name, s.artist_name) AS song_artist,
    coalesce(c.isrc, s.isrc) AS song_isrc, coalesce(c.user_id, s.owner_id) AS song_owner
  INTO r FROM split_sheets s LEFT JOIN catalogs c ON c.id = s.catalog_id WHERE s.id = _row_id;
  IF r IS NULL OR r.song_owner IS NULL THEN RETURN NULL; END IF;
  IF NOT public._invite_email_ok(r.collaborator_email) THEN RAISE EXCEPTION 'This signature request was sent to a different email.'; END IF;
  IF r.signed_at IS NULL AND NOT public._tier_at_least(r.song_owner, 'collaborate') THEN
    RAISE EXCEPTION 'This split sheet is not open for collaborator signatures right now. Ask the owner to check their plan.';
  END IF;
  SELECT jsonb_build_object(
    'row_id', r.id, 'track_title', r.song_title, 'artist_name', r.song_artist, 'isrc', r.song_isrc,
    'legal_name', r.legal_name, 'performer_name', r.performer_name, 'role', r.role,
    'publisher_name', r.publisher_name, 'publisher_pro', r.publisher_pro, 'publisher_ipi', r.publisher_ipi, 'publisher_percentage', r.publisher_percentage,
    'notes', r.notes, 'percentage', r.assigned_percentage, 'pro', r.pro_affiliation, 'ipi', r.ipi_number, 'signed_at', r.signed_at,
    'collaborators', (SELECT jsonb_agg(jsonb_build_object('name', x.legal_name, 'performer', x.performer_name, 'role', x.role, 'percentage', x.assigned_percentage, 'signed', x.signed_at IS NOT NULL)) FROM split_sheets x WHERE x.catalog_id = r.catalog_id)
  ) INTO result;
  RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.sign_split_invite(_row_id uuid, _signature_name text, _pro text, _ipi text, _hash text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record;
BEGIN
  SELECT s.*, c.user_id AS owner_id INTO r FROM split_sheets s JOIN catalogs c ON c.id = s.catalog_id WHERE s.id = _row_id;
  IF r IS NULL THEN RAISE EXCEPTION 'This split sheet is no longer open for signatures.'; END IF;
  IF NOT public._invite_email_ok(r.collaborator_email) THEN RAISE EXCEPTION 'This signature request was sent to a different email.'; END IF;
  IF r.signed_at IS NOT NULL THEN RAISE EXCEPTION 'Already signed.'; END IF;
  IF r.owner_id IS NULL THEN RAISE EXCEPTION 'This split sheet has no owner, so it cannot take signatures. Ask whoever sent it to add the song to their account.'; END IF;
  IF NOT public._tier_at_least(r.owner_id, 'collaborate') THEN RAISE EXCEPTION 'This split sheet needs the song owner''s account. Ask the owner to check their plan.'; END IF;
  IF lower(trim(_signature_name)) <> lower(trim(coalesce(r.legal_name,''))) THEN RAISE EXCEPTION 'Type your legal name exactly as listed.'; END IF;
  UPDATE split_sheets SET signature_name = trim(_signature_name), signature_hash = _hash, signed_at = now(),
    pro_affiliation = coalesce(nullif(trim(_pro),''), pro_affiliation), ipi_number = coalesce(nullif(trim(_ipi),''), ipi_number)
  WHERE id = _row_id;
END $function$;
