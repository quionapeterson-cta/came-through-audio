-- The name a party types is the signature (founder, 2026-12-10). The signing functions checked that it matched the party's
-- legal name, then wrote the legal name to the database instead: a signer who typed their own name found the printed name
-- on the line afterwards ("his signature field was pre signed with my name"). The typed name is now stored and hashed.
-- "Approve & send" also no longer loses the owner's typed signature: approving a waiting agreement signs the owner with
-- the name typed in the box, the same way locking and signing does.
-- Additive: the functions are replaced, no row is changed. Signatures already recorded keep the name they were stored with.

CREATE OR REPLACE FUNCTION public.sign_contract(_party_id uuid, _signature_name text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; k record; ts timestamptz := now(); typed text := trim(_signature_name);
BEGIN
  SELECT * INTO p FROM contract_parties WHERE id = _party_id FOR UPDATE;
  IF p IS NULL THEN RAISE EXCEPTION 'Signature request not found.'; END IF;
  IF p.signed_at IS NOT NULL THEN RAISE EXCEPTION 'Already signed.'; END IF;
  -- A signer may only sign their own line; the company's line is the approver's alone (signatures start on position 1).
  IF p.is_owner THEN RAISE EXCEPTION 'The company signs this agreement when it is approved.'; END IF;
  SELECT * INTO k FROM contracts WHERE id = p.contract_id FOR UPDATE;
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
END $$;

CREATE OR REPLACE FUNCTION public.sign_contract_by_link(
  _party_id uuid,
  _signature_name text,
  _ip_hash text,
  _user_agent text,
  _values jsonb DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  IF NOT EXISTS (SELECT 1 FROM contract_parties WHERE contract_id = k.id AND signed_at IS NULL) THEN
    UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id;
    done := true;
  END IF;
  PERFORM set_config('cta.signing', 'off', true);
  RETURN jsonb_build_object('completed', done);
END $$;

-- Approve & send: the wording is locked and sent, and the owner signs with the name typed in the box when one is given.
DROP FUNCTION IF EXISTS public.approve_contract(uuid, text);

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
  h := encode(extensions.digest(k.body, 'sha256'), 'hex');
  UPDATE contracts
    SET status = 'sent', body_hash = h, sent_at = now(), approved_at = now(), approved_by = auth.uid(),
        reviewer_note = nullif(trim(coalesce(_note, '')), ''), updated_at = now()
    WHERE id = k.id;
  IF typed IS NOT NULL THEN
    -- The company's own line: the represented party, never the artist who was asked to sign.
    SELECT * INTO signer FROM contract_parties
      WHERE contract_id = k.id AND is_owner AND signed_at IS NULL
        AND (coalesce(role, '') ~* 'company|came through audio|representative' OR position = 0)
      ORDER BY position LIMIT 1;
    IF signer.id IS NOT NULL THEN
      IF lower(typed) <> lower(trim(signer.legal_name)) THEN RAISE EXCEPTION 'Type your legal name exactly as listed.'; END IF;
      PERFORM set_config('cta.signing', 'on', true);
      UPDATE contract_parties SET signature_name = typed, signed_at = ts, consent_at = ts,
        signature_hash = encode(extensions.digest(h || '|' || signer.id::text || '|' || typed || '|' || lower(signer.email) || '|' || ts::text, 'sha256'), 'hex')
      WHERE id = signer.id;
      IF NOT EXISTS (SELECT 1 FROM contract_parties WHERE contract_id = k.id AND signed_at IS NULL) THEN
        UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id;
      END IF;
      PERFORM set_config('cta.signing', 'off', true);
    END IF;
  END IF;
  RETURN h;
END $$;

REVOKE ALL ON FUNCTION public.approve_contract(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_contract(uuid, text, text) TO authenticated;
