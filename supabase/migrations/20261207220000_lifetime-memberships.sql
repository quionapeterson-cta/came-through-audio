-- A super admin can give someone a lifetime membership (founder, 2026-12-07): a comped plan with no renewal, no end
-- date and no Stripe row. It lives in its own table rather than a fake `subscriptions` row, so billing never tries to
-- renew it, a refund never touches it, and the payment environment does not decide whether it works.
create table if not exists public.lifetime_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- The address the grant was made for, kept so the admin list never needs an auth lookup to name the person.
  email text not null,
  tier text not null check (tier in ('plus', 'collaborate', 'management')),
  note text,
  granted_by uuid references auth.users(id) on delete set null,
  granted_by_email text,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null
);

-- One live grant per account: a second grant is a typo or a change of plan, never a second membership.
create unique index if not exists lifetime_memberships_one_live_per_user
  on public.lifetime_memberships (user_id) where revoked_at is null;

create index if not exists lifetime_memberships_granted_at
  on public.lifetime_memberships (granted_at desc);

alter table public.lifetime_memberships enable row level security;
-- No policy on purpose: only the server's service role reads or writes a grant, and the browser never sees the table.
revoke all on public.lifetime_memberships from anon, authenticated;
grant all on public.lifetime_memberships to service_role;

-- paid_tier: a live lifetime membership is paid-for access for good, in either payment mode. It was never a Stripe
-- payment, so the environment filter deliberately does not apply to it; the highest live grant wins.
CREATE OR REPLACE FUNCTION public.paid_tier(_uid uuid, _env text DEFAULT NULL)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH env AS (
    SELECT coalesce(_env, (SELECT content->>'environment' FROM site_settings WHERE id = 'payments' AND content->>'environment' IN ('live', 'sandbox'))) AS e
  ), active AS (
    SELECT s.price_id FROM subscriptions s
    WHERE s.user_id = _uid
      AND ((SELECT e FROM env) IS NULL OR s.environment = (SELECT e FROM env))
      AND (
        (s.status IN ('active', 'trialing', 'past_due') AND (s.current_period_end IS NULL OR s.current_period_end > now()))
        OR (s.status = 'canceled' AND s.current_period_end > now())
      )
  )
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM lifetime_memberships m
                 WHERE m.user_id = _uid AND m.revoked_at IS NULL AND m.tier = 'management') THEN 'management'
    WHEN EXISTS (SELECT 1 FROM lifetime_memberships m
                 WHERE m.user_id = _uid AND m.revoked_at IS NULL AND m.tier = 'collaborate') THEN 'collaborate'
    WHEN EXISTS (SELECT 1 FROM lifetime_memberships m
                 WHERE m.user_id = _uid AND m.revoked_at IS NULL AND m.tier = 'plus') THEN 'plus'
    WHEN EXISTS (SELECT 1 FROM active WHERE price_id = 'catalog_management_yearly') THEN 'management'
    WHEN EXISTS (SELECT 1 FROM active WHERE price_id = 'catalog_collaborate_yearly') THEN 'collaborate'
    WHEN EXISTS (SELECT 1 FROM active WHERE price_id = 'catalog_plus_yearly') THEN 'plus'
    ELSE 'free'
  END
$$;
REVOKE ALL ON FUNCTION public.paid_tier(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.paid_tier(uuid, text) TO service_role;

COMMENT ON TABLE public.lifetime_memberships IS
  'Comped lifetime plan grants written by a super admin; paid_tier reads a live row as access with no end date.';
