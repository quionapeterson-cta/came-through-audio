-- A super admin can correct a signer's email on a company agreement that is already out for signature (founder,
-- 2026-11-28). A typo'd address silently blocks the whole release: the signer never gets the link, and the launch gift
-- the release promises can never be matched to an account. The freeze trigger already refuses party changes once a
-- contract is sent, so this is the one guarded door through it — the same `cta.signing` flag the signing functions use.
--
-- Only an unsigned party can be corrected. A signature's hash is built from the email that signed (see
-- sign_contract_by_link), so rewriting the address afterwards would break the evidence it recorded.

CREATE OR REPLACE FUNCTION public.fix_contract_party_email(_party_id uuid, _email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; k record; e text := lower(btrim(coalesce(_email, '')));
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only super admins can correct a signer''s email.';
  END IF;
  SELECT * INTO p FROM contract_parties WHERE id = _party_id FOR UPDATE;
  IF p IS NULL THEN RAISE EXCEPTION 'That signer is no longer on the agreement.'; END IF;
  SELECT * INTO k FROM contracts WHERE id = p.contract_id;
  IF k IS NULL OR NOT k.is_company THEN
    RAISE EXCEPTION 'Only the company''s own agreements can be corrected here.';
  END IF;
  IF p.is_owner THEN
    RAISE EXCEPTION 'That party is the company''s own signature, not an invited signer.';
  END IF;
  IF p.signed_at IS NOT NULL THEN
    RAISE EXCEPTION 'This signer has already signed, and their signature is tied to the email they signed with.';
  END IF;
  IF e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION 'That is not a usable email address.';
  END IF;
  IF e = lower(btrim(p.email)) THEN
    RETURN jsonb_build_object('party_id', p.id, 'name', p.legal_name, 'email', e, 'changed', false);
  END IF;
  -- The signing functions set this flag to get past freeze_sent_contract_parties; nothing else may change here.
  PERFORM set_config('cta.signing', 'on', true);
  UPDATE contract_parties SET email = e WHERE id = p.id;
  PERFORM set_config('cta.signing', 'off', true);
  RETURN jsonb_build_object('party_id', p.id, 'name', p.legal_name, 'email', e, 'was', p.email, 'changed', true);
END $$;

REVOKE ALL ON FUNCTION public.fix_contract_party_email(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fix_contract_party_email(uuid, text) TO authenticated;
