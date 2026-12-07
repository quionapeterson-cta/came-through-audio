-- The JWT helper existed only to diagnose the insert-returning policy during the journal build. Nothing in the app calls
-- it, and a function that reports a caller's claims should not outlive the debugging session.
drop function if exists public.debug_jwt();
