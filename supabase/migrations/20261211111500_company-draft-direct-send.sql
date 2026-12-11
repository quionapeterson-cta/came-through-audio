-- A Super Admin's own company draft goes out in one click, from the Sign button (founder, 2026-12-11).
--
-- approve_contract only accepts a contract that already waits for approval, and the lead's submit step refuses a Super
-- Admin's own agreement ("A Super Admin sends their own agreements directly"). Nothing carried that draft to `sent`, so
-- the button ended in "Could not sign the contract." One function now covers both: `approve_contract` sends a draft, and
-- sends a waiting agreement, with the same checks and the same optional company signature.

CREATE OR REPLACE FUNCTION public.approve_contract(_contract_id uuid, _note text DEFAULT NULL, _owner_signature text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k record; n int; bad int; h text; ts timestamptz := now(); typed text := nullif(trim(coalesce(_owner_signature, '')), ''); signer record;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Only a Super Admin can approve a company agreement.'; END IF;
  SELECT * INTO k FROM contracts WHERE id = _contract_id FOR UPDATE;
  IF k.id IS NULL THEN RAISE EXCEPTION 'Contract not found.'; END IF;
  IF k.status NOT IN ('pending_approval', 'draft', 'changes_requested') THEN
    RAISE EXCEPTION 'That contract is not waiting for approval.';
  END IF;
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
