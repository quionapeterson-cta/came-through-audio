-- A contract out for signature can be deleted by its sender, or by a super admin (founder, 2026-12-10).
-- The button only showed on a draft: the draft screen is the only one that has it, and once an agreement is sent its
-- parties are frozen, so a plain row delete meets the freeze trigger and the agreement stays behind. This function
-- deletes the whole agreement in one step: signing codes, files, parties, then the agreement itself.
-- The title, the parties and the date of deletion are kept in contract_deletions, because an agreement that went out is a
-- record that it existed. Files are left in the private bucket, unreadable because their rows are gone.
-- Additive: one table, one function.

CREATE TABLE IF NOT EXISTS public.contract_deletions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL,
  title text NOT NULL,
  status text NOT NULL,
  sent_at timestamptz,
  deleted_by uuid NOT NULL DEFAULT auth.uid(),
  deleted_by_email text,
  parties jsonb NOT NULL DEFAULT '[]'::jsonb,
  files text[] NOT NULL DEFAULT '{}',
  deleted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS contract_deletions_contract_idx ON public.contract_deletions (contract_id);
ALTER TABLE public.contract_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contract_deletions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.delete_contract(_contract_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k record; staff boolean;
BEGIN
  staff := public.has_role(auth.uid(), 'super_admin');
  SELECT * INTO k FROM contracts WHERE id = _contract_id;
  IF k IS NULL THEN RETURN; END IF;
  IF k.user_id <> auth.uid() AND NOT staff THEN RAISE EXCEPTION 'Contract not found.'; END IF;

  INSERT INTO contract_deletions (contract_id, title, status, sent_at, deleted_by, deleted_by_email, parties, files)
  VALUES (k.id, k.title, k.status, k.sent_at, auth.uid(), auth.jwt()->>'email',
    coalesce((SELECT jsonb_agg(jsonb_build_object('name', p.legal_name, 'role', p.role, 'signed_at', p.signed_at,
      'signature_name', p.signature_name, 'signature_hash', p.signature_hash) ORDER BY p.position)
      FROM contract_parties p WHERE p.contract_id = k.id), '[]'::jsonb),
    ARRAY(SELECT f.path FROM contract_files f WHERE f.contract_id = k.id));

  -- The freeze lets a signing function past it; this delete is not a signature.
  PERFORM set_config('cta.signing', 'on', true);
  DELETE FROM contract_sign_codes WHERE party_id IN (SELECT id FROM contract_parties WHERE contract_id = k.id);
  DELETE FROM contract_files WHERE contract_id = k.id;
  DELETE FROM contract_parties WHERE contract_id = k.id;
  DELETE FROM contracts WHERE id = k.id;
END $$;

REVOKE ALL ON FUNCTION public.delete_contract(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.delete_contract(uuid) TO authenticated;
