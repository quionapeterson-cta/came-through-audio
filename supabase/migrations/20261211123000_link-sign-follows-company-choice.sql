-- The emailed link follows the same finish rule as signing in the app (founder, 2026-12-11).
--
-- sign_contract_by_link finished an agreement as soon as no line was left unsigned, so on a "Recipients only" company
-- agreement the founder signing her own line from the email marked the whole agreement signed while the recipient had
-- not signed. It now asks the one rule, `contract_is_complete`, which counts the company's line only when
-- `needs_owner_signature` says so, exactly like sign_contract and approve_contract.

CREATE OR REPLACE FUNCTION public.sign_contract_by_link(_party_id uuid, _signature_name text, _ip_hash text, _user_agent text, _values jsonb DEFAULT NULL::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE p record; k record; ts timestamptz := now(); done boolean := false; typed text := trim(_signature_name);
BEGIN
  SELECT * INTO p FROM contract_parties WHERE id = _party_id FOR UPDATE;
  IF p IS NULL THEN RAISE EXCEPTION 'Signature request not found.'; END IF;
  IF p.signed_at IS NOT NULL THEN RAISE EXCEPTION 'Already signed.'; END IF;
  SELECT * INTO k FROM contracts WHERE id = p.contract_id FOR UPDATE;
  IF NOT k.is_company THEN RAISE EXCEPTION 'This contract is signed by logging in.'; END IF;
  IF k.status <> 'sent' THEN RAISE EXCEPTION 'This contract is not open for signing.'; END IF;
  IF lower(typed) <> lower(trim(p.legal_name)) THEN RAISE EXCEPTION 'Type your legal name exactly as listed.'; END IF;
  IF _values IS NOT NULL AND jsonb_typeof(_values) = 'object' THEN
    UPDATE contracts SET block_values = k.block_values || _values, updated_at = ts WHERE id = k.id;
  END IF;
  PERFORM set_config('cta.signing', 'on', true);
  UPDATE contract_parties SET signature_name = typed, signed_at = ts, consent_at = ts,
    ip_hash = _ip_hash, user_agent = left(_user_agent, 400),
    signature_hash = encode(extensions.digest(k.body_hash || '|' || p.id::text || '|' || typed || '|' || lower(p.email) || '|' || ts::text, 'sha256'), 'hex')
  WHERE id = p.id;
  done := public.contract_is_complete(k.id);
  PERFORM set_config('cta.signing', 'off', true);
  IF done THEN
    UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id;
  END IF;
  RETURN jsonb_build_object('completed', done);
END $function$;

REVOKE ALL ON FUNCTION public.sign_contract_by_link(uuid, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sign_contract_by_link(uuid, text, text, text, jsonb) TO authenticated, service_role;
