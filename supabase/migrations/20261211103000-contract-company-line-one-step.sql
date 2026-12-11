-- The company's line can be signed in the one step that locks an agreement (founder, 2026-12-11).
--
-- The founder kept getting "Could not sign the contract" on a company agreement. Two refusals caused it:
--   1. sign_contract refused the company's line before any other check, so the one click that locks the wording and then
--      signs it could never finish, and it also refused a draft.
--   2. approve_contract locked and hashed the agreement, then checked the typed name on the company's line and raised if
--      it did not match: the agreement stayed locked with a refusal.
-- Now the name is checked before the lock, and a signature is written only when it was asked for.
--
-- Who may sign a line is unchanged. Your own line: you may sign it. Another person's line: only the Super Admin may.
-- The company's line is never required: an agreement can be locked, approved and sent with no company signature.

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
  ELSIF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'This line is not yours to sign.';
  END IF;
  IF k.status NOT IN ('draft', 'sent') THEN RAISE EXCEPTION 'This contract is already signed. Reopen it first.'; END IF;
  IF lower(typed) <> lower(trim(p.legal_name)) THEN RAISE EXCEPTION 'Type your legal name exactly as listed.'; END IF;

  PERFORM set_config('cta.signing', 'on', true);
  UPDATE contract_parties SET signature_name = typed, signed_at = ts,
    signature_hash = encode(extensions.digest(coalesce(k.body_hash, '') || '|' || p.id::text || '|' || typed || '|' || lower(p.email) || '|' || ts::text, 'sha256'), 'hex')
  WHERE id = p.id;
  IF NOT EXISTS (SELECT 1 FROM contract_parties WHERE contract_id = k.id AND signed_at IS NULL) THEN
    UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id;
  END IF;
  PERFORM set_config('cta.signing', 'off', true);
END $function$;

GRANT EXECUTE ON FUNCTION public.sign_contract(uuid, text) TO authenticated;

-- Approve & send: the typed name is checked before the wording locks, and the signature is written only when asked for.
CREATE OR REPLACE FUNCTION public.approve_contract(_contract_id uuid, _note text DEFAULT NULL, _owner_signature text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k record; n int; bad int; h text; ts timestamptz := now(); typed text := nullif(trim(coalesce(_owner_signature, '')), ''); signer record;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Only a Super Admin can approve a company agreement.'; END IF;
  SELECT * INTO k FROM contracts WHERE id = _contract_id FOR UPDATE;
  IF k.id IS NULL THEN RAISE EXCEPTION 'Contract not found.'; END IF;
  IF k.status <> 'pending_approval' THEN RAISE EXCEPTION 'That contract is not waiting for approval.'; END IF;
  IF char_length(trim(k.body)) = 0 THEN RAISE EXCEPTION 'Add the contract text first.'; END IF;
  SELECT count(*), count(*) FILTER (WHERE trim(legal_name) = '' OR email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$') INTO n, bad FROM contract_parties WHERE contract_id = k.id;
  IF n < 2 THEN RAISE EXCEPTION 'Add at least two parties.'; END IF;
  IF bad > 0 THEN RAISE EXCEPTION 'Every party needs a legal name and a valid email.'; END IF;
  IF typed IS NOT NULL THEN
    SELECT * INTO signer FROM contract_parties
      WHERE contract_id = k.id AND is_owner AND signed_at IS NULL
        AND (coalesce(role, '') ~* 'company|came through audio|representative' OR position = 0)
      ORDER BY position LIMIT 1;
    IF signer.id IS NULL THEN
      RAISE EXCEPTION 'There is no company line left to sign on this agreement.';
    END IF;
    IF lower(typed) <> lower(trim(signer.legal_name)) THEN RAISE EXCEPTION 'Type your legal name exactly as listed: %', signer.legal_name; END IF;
  END IF;
  h := encode(extensions.digest(k.body, 'sha256'), 'hex');
  UPDATE contracts
    SET status = 'sent', body_hash = h, sent_at = now(), approved_at = now(), approved_by = auth.uid(),
        reviewer_note = nullif(trim(coalesce(_note, '')), ''), updated_at = now()
    WHERE id = k.id;
  IF typed IS NOT NULL THEN
    PERFORM set_config('cta.signing', 'on', true);
    UPDATE contract_parties SET signature_name = typed, signed_at = ts, consent_at = ts,
      signature_hash = encode(extensions.digest(h || '|' || signer.id::text || '|' || typed || '|' || lower(signer.email) || '|' || ts::text, 'sha256'), 'hex')
    WHERE id = signer.id;
    IF NOT EXISTS (SELECT 1 FROM contract_parties WHERE contract_id = k.id AND signed_at IS NULL) THEN
      UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id;
    END IF;
    PERFORM set_config('cta.signing', 'off', true);
  END IF;
  RETURN h;
END $$;

REVOKE ALL ON FUNCTION public.approve_contract(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_contract(uuid, text, text) TO authenticated;
