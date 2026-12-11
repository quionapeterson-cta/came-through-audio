-- Signing a draft that had never been saved must work (founder, 2026-12-11).
--
-- The screen creates a contract (INSERT on `contracts`) and it creates and edits the lines for its people (INSERT and
-- UPDATE on `contract_parties`). The signed-in role was missing all three grants, so every new draft, every new line and
-- every changed name was refused by the database. The row rules (RLS) still decide whose contract each row may be.

GRANT INSERT ON public.contracts TO authenticated;
GRANT INSERT, UPDATE ON public.contract_parties TO authenticated;
