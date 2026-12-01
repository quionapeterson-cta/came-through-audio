-- Who is the company on a signing page (founder, 2026-12-01).
--
-- A company agreement stores its Company party with `is_owner = true`, but `get_contract_invite` sent only the legal
-- name and the role. The role is free text — the founder's own company party reads "Founder & CEO", not "Company" —
-- so the signing page could not tell the company apart and paired signatures by array order again, putting the
-- company's signature on the participant's line: the defect the PDF fixed for the admin's copy.
--
-- `is_owner` now travels with each party, so the page finds the company however its role is worded. A response
-- without the key falls back to the role check, so nothing breaks before this is applied.
--
-- This file also carries `_confirmed_email()` and `_invite_email_ok()`. The deployed project already has both — the
-- generated types list them — but no migration in the repo created them, so a database built from these files alone
-- was missing the confirmation check a contract link makes. They are copied here exactly as they stand, so applying
-- this file changes nothing about them.

CREATE OR REPLACE FUNCTION public._confirmed_email()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT lower(u.email) FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL
$function$;

CREATE OR REPLACE FUNCTION public._invite_email_ok(_email text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF lower(coalesce(_email,'')) = '' THEN RETURN false; END IF;
  IF lower(_email) = coalesce(public._confirmed_email(),'') THEN RETURN true; END IF;
  IF lower(_email) = lower(coalesce(auth.jwt()->>'email','')) THEN
    RAISE EXCEPTION 'Confirm your email address first (check your inbox), then open this link again.';
  END IF;
  RETURN false;
END $function$;

CREATE OR REPLACE FUNCTION public.get_contract_invite(_party_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p record; k record; mine boolean;
BEGIN
  SELECT * INTO p FROM contract_parties WHERE id = _party_id;
  IF p IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO k FROM contracts WHERE id = p.contract_id;
  mine := lower(p.email) = coalesce(public._confirmed_email(), '');
  IF k.user_id <> auth.uid() AND NOT public._invite_email_ok(p.email) THEN
    RAISE EXCEPTION 'This signature request was sent to a different email.';
  END IF;
  IF k.status NOT IN ('sent','signed') THEN RAISE EXCEPTION 'This contract is not ready for signing yet.'; END IF;
  RETURN jsonb_build_object(
    'party_id', p.id, 'contract_id', k.id, 'title', k.title, 'blueprint', k.blueprint, 'body', k.body, 'body_hash', k.body_hash,
    'blocks', k.blocks, 'block_values', k.block_values,
    'status', k.status, 'sent_at', k.sent_at, 'completed_at', k.completed_at,
    'legal_name', p.legal_name, 'role', p.role, 'signed_at', p.signed_at,
    'can_sign', mine,
    'parties', (SELECT jsonb_agg(jsonb_build_object('name', x.legal_name, 'role', x.role, 'signed_at', x.signed_at,
      'signature_name', x.signature_name, 'signature_hash', x.signature_hash, 'is_owner', x.is_owner)
      ORDER BY x.position, x.created_at)
      FROM contract_parties x WHERE x.contract_id = k.id)
  );
END $function$;
