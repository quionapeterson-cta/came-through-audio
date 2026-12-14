-- A contract's other party could not sign it (founder, 2026-12-14). The signing page signed in as the invited account,
-- typed the right legal name, and the database answered "This line is not yours to sign."
--
-- 20261211113000_company-sign-choice-per-contract.sql added the company-signature choice and, with it, a branch that
-- let only the account owner or a super admin sign any line. That took the invited party's own line away: every
-- participant's signature has to come from the address the request was sent to.
--
-- The owner branch stays exactly as it was. A line that is not the owner's now needs the same thing it always needed
-- in 7c2e4a10-contracts.sql: the signer's confirmed email is the address on that line. Nothing else changes: the typed
-- name check, the consent time, the hash and the "is it complete" test are the live versions.
--
-- A non-owner line is the invited party's own, so `_invite_email_ok` (a confirmed address equal to the line's email)
-- is the only proof that is accepted. The owner keeps the owner branch, so nobody can sign the owner's line by email.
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
  IF p.signed_at IS NOT NULL THEN RAISE EXCEPTION 'Already signed.'; END IF;

  IF p.is_owner THEN
    IF k.user_id <> auth.uid() AND NOT public.has_role(auth.uid(), 'super_admin') THEN
      RAISE EXCEPTION 'Only the account owner or a Super Admin can sign this line.';
    END IF;
  ELSIF k.user_id <> auth.uid() AND NOT public._invite_email_ok(p.email) AND NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'This signature request was sent to a different email.';
  END IF;
  IF k.status NOT IN ('draft', 'sent') THEN RAISE EXCEPTION 'This contract is already signed. Reopen it first.'; END IF;
  IF lower(typed) <> lower(trim(p.legal_name)) THEN RAISE EXCEPTION 'Type your legal name exactly as listed.'; END IF;

  PERFORM set_config('cta.signing', 'on', true);
  UPDATE contract_parties SET signature_name = typed, signed_at = ts, consent_at = ts,
    signature_hash = encode(extensions.digest(coalesce(k.body_hash, '') || '|' || p.id::text || '|' || typed || '|' || lower(p.email) || '|' || ts::text, 'sha256'), 'hex')
  WHERE id = p.id;
  IF public.contract_is_complete(k.id) THEN
    UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id;
  END IF;
  PERFORM set_config('cta.signing', 'off', true);
END $function$;

GRANT EXECUTE ON FUNCTION public.sign_contract(uuid, text) TO authenticated;
