-- The founder chooses, on each company agreement, whether her signature is needed (founder, 2026-12-11).
--
-- Every company agreement used to carry the company's line and leave it waiting, so the agreement never read as
-- finished and the Sign button asked nothing. Now the agreement records the choice:
--   complete when every line that is NOT the company's own is signed, and
--   complete when the company's own line is signed on an agreement that needs the founder's name.
--
--   * `contracts.needs_owner_signature` is false by default: recipients only, and the company's line is not required.
--   * An agreement created before this column existed has no choice made: it is signed when every line is signed, so
--     an old agreement is never called finished while its company line still reads "Waiting".
--   * "Platcipant complete" is `all_recipients_signed`: every line except the company's own. Reopening a finished
--     agreement needs it, so a company line left open never holds a reopen back, and a participant's signature still
--     does.
--   * sign_contract, sign_contract_by_link and approve_contract finish on the same test.

ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS needs_owner_signature boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.contracts.needs_owner_signature IS
  'Company agreements: true = the founder''s line is signed too; false = recipients only, never required.';

-- Did this agreement satisfy its own rule? The company's line counts only when the choice says it does.
CREATE OR REPLACE FUNCTION public.contract_is_complete(_contract_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM contract_parties p
    WHERE p.contract_id = _contract_id
      AND p.signed_at IS NULL
      AND (NOT p.is_owner OR coalesce(c.needs_owner_signature, false))
  )
  FROM contracts c WHERE c.id = _contract_id;
$$;

REVOKE ALL ON FUNCTION public.contract_is_complete(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contract_is_complete(uuid) TO authenticated, service_role;

-- Reopening: a finished agreement can be unlocked (founder, 2026-12-10), and a company line left open by the
-- "recipients only" choice does not stand in the way. A participant's signature still does.
CREATE OR REPLACE FUNCTION public.reopen_contract(_contract_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k record;
BEGIN
  SELECT * INTO k FROM contracts WHERE id = _contract_id AND user_id = auth.uid() AND status IN ('sent', 'signed') FOR UPDATE;
  IF k.id IS NULL THEN RAISE EXCEPTION 'Only a sent or signed contract can be reopened.'; END IF;
  IF NOT public.has_role(auth.uid(), 'super_admin') AND NOT k.is_company
     AND EXISTS (SELECT 1 FROM contract_parties WHERE contract_id = _contract_id AND signed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Someone already signed, so this contract can no longer change.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM contract_parties
    WHERE contract_id = _contract_id AND signed_at IS NOT NULL
      AND (NOT is_owner OR coalesce(k.needs_owner_signature, false))
  ) THEN
    RAISE EXCEPTION 'Someone already signed, so this contract can no longer change.';
  END IF;
  PERFORM set_config('cta.signing', 'on', true);
  UPDATE contract_parties SET signed_at = NULL, signature_name = NULL, signature_hash = NULL, consent_at = NULL
    WHERE contract_id = _contract_id AND is_owner AND (NOT coalesce(k.needs_owner_signature, false));
  PERFORM set_config('cta.signing', 'off', true);
  UPDATE contracts SET status = 'draft', body_hash = NULL, sent_at = NULL, completed_at = NULL, updated_at = now() WHERE id = _contract_id;
END $$;

REVOKE ALL ON FUNCTION public.reopen_contract(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reopen_contract(uuid) TO authenticated;

-- Freezing after a send: a company line that the choice does not require may be cleared without signing anyone.
CREATE OR REPLACE FUNCTION public.freeze_sent_contract_parties()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s text; need boolean;
BEGIN
  -- The signing functions set this flag; they are the only writers allowed past the freeze.
  IF current_setting('cta.signing', true) = 'on' THEN RETURN COALESCE(NEW, OLD); END IF;
  SELECT status, coalesce(needs_owner_signature, false) INTO s, need FROM contracts WHERE id = COALESCE(NEW.contract_id, OLD.contract_id);
  IF s IS NULL OR s IN ('draft', 'changes_requested') THEN RETURN COALESCE(NEW, OLD); END IF;
  IF s = 'pending_approval' AND public.has_role(auth.uid(), 'super_admin') THEN RETURN COALESCE(NEW, OLD); END IF;
  -- The company's line is not required on this agreement: it can be set aside (never once it is signed).
  IF TG_OP = 'UPDATE' AND OLD.is_owner AND NOT need AND NEW.is_owner THEN
    IF OLD.signed_at IS NOT NULL THEN
      RAISE EXCEPTION 'This line is already signed.';
    END IF;
    IF NEW.signed_at IS NULL AND NEW.signature_name IS NULL AND NEW.signature_hash IS NULL
       AND NEW.role = OLD.role AND NEW.legal_name = OLD.legal_name AND NEW.email = OLD.email AND NEW.position = OLD.position THEN
      RETURN NEW;
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.role = OLD.role AND NEW.legal_name = OLD.legal_name AND NEW.email = OLD.email
    AND NEW.position = OLD.position AND NEW.signed_at IS NOT DISTINCT FROM OLD.signed_at THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'This contract was sent for signature, so its parties can no longer change.';
END $$;

-- The company's own line is signed in the app (founder, 2026-12-11). A set-aside line leaves this agreement finished.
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
  UPDATE contract_parties SET signature_name = typed, signed_at = ts, consent_at = ts,
    signature_hash = encode(extensions.digest(coalesce(k.body_hash, '') || '|' || p.id::text || '|' || typed || '|' || lower(p.email) || '|' || ts::text, 'sha256'), 'hex')
  WHERE id = p.id;
  IF public.contract_is_complete(k.id) THEN
    UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id;
  END IF;
  PERFORM set_config('cta.signing', 'off', true);
END $function$;

GRANT EXECUTE ON FUNCTION public.sign_contract(uuid, text) TO authenticated;

-- Approve & send. A company draft goes out in one click; the company line is signed only when it was asked for, and it
-- is set aside ("not required") for this agreement when it was not (founder, 2026-12-11).
CREATE OR REPLACE FUNCTION public.approve_contract(_contract_id uuid, _note text DEFAULT NULL, _owner_signature text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k record; n int; bad int; h text; ts timestamptz := now(); typed text := nullif(trim(coalesce(_owner_signature, '')), ''); signer record; done boolean;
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
  IF coalesce(k.needs_owner_signature, false) AND typed IS NULL THEN
    RAISE EXCEPTION 'This agreement needs your signature. Type your legal name and press Sign.';
  END IF;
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
  PERFORM set_config('cta.signing', 'on', true);
  IF typed IS NOT NULL THEN
    UPDATE contract_parties SET signature_name = typed, signed_at = ts, consent_at = ts,
      signature_hash = encode(extensions.digest(h || '|' || signer.id::text || '|' || typed || '|' || lower(signer.email) || '|' || ts::text, 'sha256'), 'hex')
    WHERE id = signer.id;
  ELSIF NOT coalesce(k.needs_owner_signature, false) THEN
    UPDATE contract_parties SET signature_name = NULL, signed_at = NULL, signature_hash = NULL, consent_at = NULL
      WHERE contract_id = k.id AND is_owner AND signed_at IS NULL;
  END IF;
  done := public.contract_is_complete(k.id);
  PERFORM set_config('cta.signing', 'off', true);
  IF done THEN UPDATE contracts SET status = 'signed', completed_at = ts, updated_at = ts WHERE id = k.id; END IF;
  RETURN h;
END $$;

REVOKE ALL ON FUNCTION public.approve_contract(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_contract(uuid, text, text) TO authenticated;
