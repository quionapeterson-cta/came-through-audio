DO $$
DECLARE src text;
BEGIN
  SELECT pg_get_functiondef('public.user_tier(uuid)'::regprocedure) INTO src;
  src := replace(src, 'public.user_tier(_uid uuid)', 'public._user_tier_raw(_uid uuid)');
  src := replace(src, 'public.staff_plan_active(_uid)', 'public._staff_plan_active_raw(_uid)');
  -- create raw helper first
  CREATE OR REPLACE FUNCTION public._staff_plan_active_raw(_uid uuid)
   RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
  AS $f$ select exists (select 1 from public.staff_plan_grants g where g.user_id = _uid and g.status = 'active'
      and g.ended_at is null and g.starts_at is not null and g.ends_at is not null
      and g.starts_at <= now() and g.ends_at > now()) $f$;
  EXECUTE src;
END $$;

CREATE OR REPLACE FUNCTION public._seat_is_live_raw(_owner uuid, _member uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT EXISTS (SELECT 1 FROM public.artist_seats s WHERE s.owner_id = _owner AND s.member_user_id = _member
  AND s.status IN ('active','canceled') AND (s.current_period_end IS NULL OR s.current_period_end > now())) $f$;

REVOKE EXECUTE ON FUNCTION public._user_tier_raw(uuid), public._staff_plan_active_raw(uuid), public._seat_is_live_raw(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._user_tier_raw(uuid), public._staff_plan_active_raw(uuid), public._seat_is_live_raw(uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.user_tier(_uid uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT CASE WHEN public._may_probe(_uid) THEN public._user_tier_raw(_uid) ELSE 'free' END $f$;

CREATE OR REPLACE FUNCTION public.staff_plan_active(_uid uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT public._may_probe(_uid) AND public._staff_plan_active_raw(_uid) $f$;

CREATE OR REPLACE FUNCTION public.seat_is_live(_owner uuid, _member uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT (public._may_probe(_owner) OR public._may_probe(_member)) AND public._seat_is_live_raw(_owner, _member) $f$;

CREATE OR REPLACE FUNCTION public.staff_offboarded(_uid uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ select public._may_probe(_uid) and exists (select 1 from public.staff_departures d where d.user_id = _uid
  and d.cancelled_at is null and d.deleted_at is null and d.access_ended_at <= now()) $f$;

CREATE OR REPLACE FUNCTION public.sees_all_teams(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT public._may_probe(_user_id) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role::text IN ('super_admin','project_manager')) $f$;

-- Internal tier checks (used by policies for seat owners acting as their artists) keep reading the real tier.
CREATE OR REPLACE FUNCTION public._tier_at_least(_uid uuid, _needed text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT array_position(ARRAY['free','plus','collaborate','management'], public._user_tier_raw(_uid))
    >= array_position(ARRAY['free','plus','collaborate','management'], _needed) $f$;

DO $$
DECLARE src text;
BEGIN
  SELECT pg_get_functiondef('public.catalog_lapse_candidates()'::regprocedure) INTO src;
  EXECUTE replace(src, 'public.user_tier(o.user_id)', 'public._user_tier_raw(o.user_id)');
END $$;