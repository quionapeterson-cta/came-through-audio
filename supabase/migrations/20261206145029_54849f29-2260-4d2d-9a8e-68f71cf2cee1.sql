CREATE OR REPLACE FUNCTION public.my_contract_invites()
RETURNS TABLE(
  party_id uuid,
  title text,
  role text,
  status text,
  signed_at timestamp with time zone,
  sent_at timestamp with time zone,
  completed_at timestamp with time zone
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, k.title, p.role, k.status, p.signed_at, k.sent_at, k.completed_at
  FROM public.contract_parties p
  JOIN public.contracts k ON k.id = p.contract_id
  WHERE public._confirmed_email() IS NOT NULL
    AND lower(p.email) = public._confirmed_email()
    AND k.user_id <> auth.uid()
    AND k.status IN ('sent', 'signed')
  ORDER BY k.sent_at DESC;
$$;

DROP POLICY IF EXISTS "Staff read the win feed" ON public.staff_wins;
CREATE POLICY "Staff read non-super-admin wins"
ON public.staff_wins
FOR SELECT
TO authenticated
USING (
  (public.is_staff(auth.uid()) OR public.in_department(auth.uid(), 'hr'))
  AND (
    public.has_role(auth.uid(), 'super_admin')
    OR NOT public.has_role(staff_wins.user_id, 'super_admin')
  )
);