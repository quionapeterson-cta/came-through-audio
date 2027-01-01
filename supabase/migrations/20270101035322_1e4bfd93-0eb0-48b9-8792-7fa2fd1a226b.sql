ALTER FUNCTION public.norm_artist_name(text) SET search_path = public, pg_temp;
ALTER FUNCTION public.brand_kits_paid_key_guard() SET search_path = public, pg_temp;
ALTER FUNCTION public.touch_updated_at() SET search_path = public, pg_temp;
ALTER FUNCTION public.journal_version_immutable() SET search_path = public, pg_temp;
ALTER FUNCTION public.producer_beats_files() SET search_path = public, pg_temp;
ALTER FUNCTION public.order_splits_immutable() SET search_path = public, pg_temp;

-- Trigger invocation is independent of the caller's EXECUTE privilege. Do not
-- change trigger bodies, owners, attachments, or their automatic protections.
REVOKE EXECUTE ON FUNCTION public.badge_events_guard(), public.guard_artist_name(), public.guard_soundcloud_submission(), public.health_songs_guard(), public.journal_memo_guard(), public.mark_soundcloud_approval() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.badge_events_guard(), public.guard_artist_name(), public.guard_soundcloud_submission(), public.health_songs_guard(), public.journal_memo_guard(), public.mark_soundcloud_approval() TO service_role;

-- These helpers back signed-in policies, not signed-out invitation/signing pages.
REVOKE EXECUTE ON FUNCTION public.can_read_contract_file(uuid), public.can_send_contract_file(uuid), public.deal_party(uuid, uuid), public.delete_contract(uuid), public.journal_book_access(uuid, uuid), public.journal_book_owner(uuid), public.journal_song_access(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_contract_file(uuid), public.can_send_contract_file(uuid), public.deal_party(uuid, uuid), public.delete_contract(uuid), public.journal_book_access(uuid, uuid), public.journal_book_owner(uuid), public.journal_song_access(uuid, uuid) TO authenticated, service_role;

-- has_tier and the verified split-invite functions call this as their definer.
-- Keep their existing cross-account entitlement checks, without exposing the raw lookup.
REVOKE EXECUTE ON FUNCTION public._tier_at_least(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._tier_at_least(uuid, text) TO service_role;

DO $$
DECLARE
  signature text;
  role_name text;
BEGIN
  FOREACH signature IN ARRAY ARRAY['public.norm_artist_name(text)', 'public.brand_kits_paid_key_guard()', 'public.touch_updated_at()', 'public.journal_version_immutable()', 'public.producer_beats_files()', 'public.order_splits_immutable()'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid = signature::regprocedure AND proconfig @> ARRAY['search_path=public, pg_temp']) THEN
      RAISE EXCEPTION 'Helper lookup path is not pinned: %', signature;
    END IF;
  END LOOP;
  FOREACH signature IN ARRAY ARRAY['public.badge_events_guard()', 'public.guard_artist_name()', 'public.guard_soundcloud_submission()', 'public.health_songs_guard()', 'public.journal_memo_guard()', 'public.mark_soundcloud_approval()', 'public._tier_at_least(uuid,text)'] LOOP
    FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF has_function_privilege(role_name, signature, 'EXECUTE') THEN
        RAISE EXCEPTION 'Internal helper is directly callable: %, %', role_name, signature;
      END IF;
    END LOOP;
    IF NOT has_function_privilege('service_role', signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'Trusted server lost helper access: %', signature;
    END IF;
  END LOOP;
  FOREACH signature IN ARRAY ARRAY['public.can_read_contract_file(uuid)', 'public.can_send_contract_file(uuid)', 'public.deal_party(uuid,uuid)', 'public.delete_contract(uuid)', 'public.journal_book_access(uuid,uuid)', 'public.journal_book_owner(uuid)', 'public.journal_song_access(uuid,uuid)'] LOOP
    IF has_function_privilege('anon', signature, 'EXECUTE') OR NOT has_function_privilege('authenticated', signature, 'EXECUTE') OR NOT has_function_privilege('service_role', signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'Signed-in helper permissions are incorrect: %', signature;
    END IF;
  END LOOP;
  FOREACH signature IN ARRAY ARRAY['public.founding_spots(text)', 'public.get_artist_seat_invite(uuid)', 'public.pdf_packet_signing(uuid)', 'public.pdf_packet_submit(uuid,jsonb,jsonb,text,text)'] LOOP
    IF NOT has_function_privilege('anon', signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'Existing public invitation or signing feature lost access: %', signature;
    END IF;
  END LOOP;
END;
$$;