-- Files sent with an agreement (founder, 2026-12-10): approved artwork, a press kit or a finished video goes to a
-- testimonial signer with their agreement. The files live in a private bucket; a reader gets a signed link that lasts
-- an hour. Who may send, read and remove a file is decided here, so the screen is not the rule.
-- Additive: one table, one bucket, its policies. Nothing existing changes.

CREATE TABLE IF NOT EXISTS public.contract_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  path text NOT NULL UNIQUE,
  bytes bigint NOT NULL CHECK (bytes > 0),
  type text NOT NULL DEFAULT '',
  uploaded_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS contract_files_contract_idx ON public.contract_files (contract_id, created_at);

ALTER TABLE public.contract_files ENABLE ROW LEVEL SECURITY;

-- Who may read an agreement's row: its sender, staff who may send company agreements, and the agreement's own parties.
CREATE OR REPLACE FUNCTION public.can_read_contract_file(_contract_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM contracts k
    WHERE k.id = _contract_id
      AND (
        k.user_id = auth.uid()
        OR EXISTS (SELECT 1 FROM contract_parties p WHERE p.contract_id = k.id AND lower(p.email) = lower(coalesce(auth.jwt()->>'email', '')))
      )
  ) OR public.has_role(auth.uid(), 'super_admin');
$$;

-- The sender writes the row. A sent or signed agreement's files are kept: nothing may be added after the wording locks.
CREATE OR REPLACE FUNCTION public.can_send_contract_file(_contract_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM contracts k
    WHERE k.id = _contract_id
      AND k.user_id = auth.uid()
      AND k.status IN ('draft', 'pending_approval', 'changes_requested')
  ) OR public.has_role(auth.uid(), 'super_admin');
$$;

DROP POLICY IF EXISTS contract_files_read ON public.contract_files;
CREATE POLICY contract_files_read ON public.contract_files FOR SELECT TO authenticated
  USING (public.can_read_contract_file(contract_id));

DROP POLICY IF EXISTS contract_files_write ON public.contract_files;
CREATE POLICY contract_files_write ON public.contract_files FOR INSERT TO authenticated
  WITH CHECK (uploaded_by = auth.uid() AND public.can_send_contract_file(contract_id));

DROP POLICY IF EXISTS contract_files_delete ON public.contract_files;
CREATE POLICY contract_files_delete ON public.contract_files FOR DELETE TO authenticated
  USING (uploaded_by = auth.uid() OR public.has_role(auth.uid(), 'super_admin'));

REVOKE ALL ON public.contract_files FROM anon;
-- The rows are read and written by the app, and appointments are made in the storage rules. The server's own role needs
-- its rights, or every upload and every list failed with "permission denied" (found by the 2026-12-10 walk-through);
-- the member's own rights come from GRANT SELECT, INSERT, DELETE below, widened or narrowed by the policies above.
GRANT SELECT, INSERT, DELETE ON public.contract_files TO authenticated, service_role;

-- The files themselves: one private bucket, 25 MB a file, the types the app accepts.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('contract-files', 'contract-files', false, 26214400, ARRAY[
  'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv','text/plain','application/rtf','application/vnd.oasis.opendocument.text',
  'image/png','image/jpeg','image/gif','image/webp','image/heic','image/tiff',
  'audio/mpeg','audio/wav','audio/x-wav','audio/aiff','audio/mp4','video/mp4','video/quicktime','application/zip'
])
ON CONFLICT (id) DO UPDATE SET file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- The first folder of a path is the agreement's id.
DROP POLICY IF EXISTS contract_files_storage_read ON storage.objects;
CREATE POLICY contract_files_storage_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'contract-files' AND public.can_read_contract_file((storage.foldername(name))[1]::uuid));

DROP POLICY IF EXISTS contract_files_storage_write ON storage.objects;
CREATE POLICY contract_files_storage_write ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'contract-files' AND public.can_send_contract_file((storage.foldername(name))[1]::uuid));

DROP POLICY IF EXISTS contract_files_storage_delete ON storage.objects;
CREATE POLICY contract_files_storage_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'contract-files' AND public.can_read_contract_file((storage.foldername(name))[1]::uuid));
