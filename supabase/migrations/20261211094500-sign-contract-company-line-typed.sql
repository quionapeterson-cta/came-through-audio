-- `sign_contract` compares the name it is given with the company's rule exactly as `approve_contract` does (founder,
-- 2026-12-11). The two disagreed for a party whose role said Company but whose position was not 0: the approval would
-- sign that line, while the sign button was allowed to try, and refused with "The company signs this agreement when it is
-- approved." after the wording had already locked. Now the company's line is decided by one rule in both functions, and it
-- also means "already signed", so a second click never locks anything twice.
--
-- A typed name is checked for whitespace the same way, so a name typed with a space at the end matches the stored one.

CREATE OR REPLACE FUNCTION public.sign_contract(_party_id uuid, _signature_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE p record; k record; ts timestamptz := now(); typed text := trim(coalesce(_signature_name, ''));
BEGIN
  SELECT * INTO p FROM contract_parties WHERE id = _party_id FOR UPDATE;
  IF p IS NULL THEN RAISE EXCEPTION 'Signature request not found.'; END IF;
  SELECT * INTO k FROM contracts WHERE id = p.contract_id FOR UPDATE;
  IF k.id IS NULL THEN RAISE EXCEPTION 'Signature request not found.'; END IF;

  -- The company's own line: the represented party, never the artist who was asked to sign. The same test selects the
  -- signer in approve_contract, so the two functions can never pick different lines.
  IF p.is_owner AND (
    coalesce(k.is_company, false)
    OR coalesce(p.role, '') ~* 'company|came through audio|representative'
    OR p.position = 0
  ) THEN
    RAISE EXCEPTION 'The company signs this agreement when it is approved.';
  END IF;
  IF p.signed_at IS NOT NULL THEN RAISE EXCEPTION 'Already signed.'; END IF;
  IF k.status <> 'sent' THEN RAISE EXCEPTION 'This contract is not open for signing.'; END IF;
  IF lower(trim(typed)) <> lower(trim(p.legal_name)) THEN RAISE EXCEPTION 'Type your legal name exactly as listed.'; END IF;

  PERFORM set_config('cta.signing', 'on', true);
  UPDATE contract_parties SET signature_name = typed, signed_at = ts,
    signature_hash = encode(extensions.digest(k.body_hash || '|' || p.id::text || '|' || typed || '|' || lower(p.email) || '|' || ts::text, 'sha256'), 'hex')
  WHERE id = p.id;
  IF NOT EXISTS (SELECT 1 FROM contract_parties WHERE contract_id = k.id AND signed_at IS NULL) THEN
    UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id;
  END IF;
  PERFORM set_config('cta.signing', 'off', true);
END $function$;

GRANT EXECUTE ON FUNCTION public.sign_contract(uuid, text) TO authenticated;
