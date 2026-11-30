-- Billing and room checks stop answering for other people's accounts (founder, 2026-11-30).
--
-- `can_see_billing(user_id)` says whether an account may read the billing console, and `is_room_member(room_id,
-- user_id)` whether one may enter a video room. Both take somebody else's id, so without a guard anyone signed in could
-- ask about another person's seat or room. They now go through `_may_probe` first, which allows the server (no
-- `auth.uid()`), the caller's own id, and super admins — the same wrap `is_paused` and `is_founder` got in
-- 20261128120100. The public names and their signatures are unchanged, so every policy keeps calling them.
--
-- Both guards went into the live database on 2026-11-30 without a migration, so an environment built from this chain
-- was left unguarded; this file records them. `_may_probe` is created here too, with the same definition as the copy at
-- the top of 20261128120100, so this file can be run on its own.
--
-- Re-runnable: every statement replaces what is already there, and the grants are re-stated.

CREATE OR REPLACE FUNCTION public._may_probe(_uid uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() IS NULL AND coalesce(auth.role(),'') <> 'anon')
      OR _uid = auth.uid()
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'super_admin')
$function$;

-- A session may never run the guard itself: only the SECURITY DEFINER checks below call it.
REVOKE EXECUTE ON FUNCTION public._may_probe(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.can_see_billing(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT public._may_probe(_user_id) AND EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND (role = 'super_admin' OR 'billing' = ANY (departments) OR 'finance' = ANY (departments))
  );
$function$;

REVOKE ALL ON FUNCTION public.can_see_billing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_see_billing(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_room_member(_room_id uuid, _user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$ SELECT public._may_probe(_user_id) AND EXISTS (SELECT 1 FROM public.room_participants WHERE room_id = _room_id AND user_id = _user_id) $function$;

REVOKE EXECUTE ON FUNCTION public.is_room_member(uuid, uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_room_member(uuid, uuid) TO authenticated;
