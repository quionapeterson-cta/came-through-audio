-- A collaborator could not sign a split sheet at all (2026-12-14): the two calls the /sign page makes are granted to
-- `service_role` only, so a signed-in collaborator's call came back as "Could not find the function".
--
-- 20261020130000 revoked these from every role but service_role, and 20261022150000 re-revoked them from PUBLIC and anon
-- alone: REVOKE FROM PUBLIC does not take back a grant that was given to `authenticated` earlier. Both functions check the
-- caller themselves — the row's email must match the caller's email — and anonymous visitors stay locked out.
GRANT EXECUTE ON FUNCTION public.get_split_invite(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sign_split_invite(uuid, text, text, text, text) TO authenticated;
