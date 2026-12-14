-- A collaborator could not sign a split sheet at all (2026-12-14): the two calls the /sign page makes are granted to
-- `service_role` only, so a signed-in collaborator's call came back as "Could not find the function".
--
-- 20261020130000 revoked these from every role but service_role, and 20261022150000 re-revoked them from PUBLIC and anon
-- alone: REVOKE FROM PUBLIC does not take back a grant that was given to `authenticated` earlier. Both functions check the
-- caller themselves — the row's email must match the caller's email — and anonymous visitors stay locked out.
--
-- The live copies of the two functions also call three helpers (_confirmed_email, _invite_email_ok, _tier_at_least), and
-- those were granted to the owner only: the same "permission denied for function" stopped the sign page even with the two
-- grants in place. Each helper reads no data the caller cannot already read; _confirmed_email returns only the caller's own
-- confirmed address.
GRANT EXECUTE ON FUNCTION public._confirmed_email() TO authenticated;
GRANT EXECUTE ON FUNCTION public._invite_email_ok(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public._tier_at_least(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_split_invite(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sign_split_invite(uuid, text, text, text, text) TO authenticated;
