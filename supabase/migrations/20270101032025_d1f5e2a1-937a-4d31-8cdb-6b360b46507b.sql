ALTER POLICY "Store types are public" ON public.producer_stores
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
ALTER POLICY "Store types are public" ON public.producer_stores
  RENAME TO "Producers can read their own store";

-- Exercise the actual row policy as an authenticated owner and an unrelated account.
-- No store rows or accounts are created or changed by these regression checks.
DO $$
DECLARE
  owner_id uuid;
  outsider_id uuid;
  previous_role text := current_setting('role');
  previous_sub text := current_setting('request.jwt.claim.sub', true);
  previous_claims text := current_setting('request.jwt.claims', true);
  visible_count bigint;
BEGIN
  SELECT user_id INTO owner_id FROM public.producer_stores LIMIT 1;
  LOOP
    outsider_id := gen_random_uuid();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.producer_stores WHERE user_id = outsider_id);
  END LOOP;

  IF owner_id IS NOT NULL THEN
    PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', owner_id::text, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
    SELECT count(*) INTO visible_count FROM public.producer_stores WHERE user_id = owner_id;
    IF visible_count <> 1 THEN
      RAISE EXCEPTION 'Store owner cannot read their own store';
    END IF;
    IF EXISTS (SELECT 1 FROM public.producer_stores WHERE user_id <> owner_id) THEN
      RAISE EXCEPTION 'Store owner can read another producer store';
    END IF;
    PERFORM set_config('role', previous_role, true);
  END IF;

  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', outsider_id::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  SELECT count(*) INTO visible_count FROM public.producer_stores;
  IF visible_count <> 0 THEN
    RAISE EXCEPTION 'Unrelated account can read producer stores';
  END IF;
  PERFORM set_config('role', previous_role, true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(previous_sub, ''), true);
  PERFORM set_config('request.jwt.claims', coalesce(previous_claims, ''), true);
END;
$$;