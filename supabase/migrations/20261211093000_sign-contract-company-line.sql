-- Signing an agreement that is already out no longer refuses after it has locked the wording (founder, 2026-12-11).
--
-- `sign_contract` now answers the company's line before it writes anything: the company's line is the approver's (and
-- the signer an approval would sign, so the two functions pick the same line), and it is signed only when it is approved.
-- It used to lock the contract first ("this contract is not open for signing" on a draft) and then refuse the company
-- line, so the on-screen click that locks and signs in one step always ended in "Could not sign the contract." after
-- the lock had already happened. The same signer rule is used here as in `approve_contract`, so a company agreement
-- whose company line sits at position 0 is signed from its own line in Parties, and never in one step.
--
-- A wrong typed name is checked before the lock too, so nothing is changed when the name does not match.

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

  -- The company's line is signed when the agreement is approved, by the approver, with the name they type there.
  IF p.is_owner AND (
    coalesce(k.is_company, false)
    OR coalesce(p.role, '') ~* 'company|came through audio|representative'
    OR p.position = 0
  ) THEN
    RAISE EXCEPTION 'The company signs this agreement when it is approved.';
  END IF;
  IF p.signed_at IS NOT NULL THEN RAISE EXCEPTION 'Already signed.'; END IF;
  IF k.status <> 'sent' THEN RAISE EXCEPTION 'This contract is not open for signing.'; END IF;
  IF lower(typed) <> lower(trim(p.legal_name)) THEN RAISE EXCEPTION 'Type your legal name exactly as listed.'; END IF;

  PERFORM set_config('cta.signing', 'on', true);
  UPDATE contract_parties SET signature_name = typed, signed_at = ts,
    signature_hash = encode(extensions.digest(k.body_hash || '|' || p.id::text || '|' || typed || '|' || lower(p.email) || '|' || ts::text, 'sha256'), 'hex')
  WHERE id = p.id;
  IF NOT EXISTS (SELECT 1 FROM contract_parties WHERE contract_id = k.id AND signed_at IS NULL) THEN
    UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id;
  END IF;
  PERFORM set_config('cta.signing', 'off', true);
END $function$;
