-- 2026-12-06, founder: Platform Insights — one activity log, and the executive read behind Admin → Platform Insights.
--
-- The log is additive: a row is written as the page loads, a tab opens or an action finishes, and a failed insert never
-- reaches the person doing the work. Nothing existing reads it, no existing table gains a column, and every number the
-- dashboard shows next to it is counted from the tables that already own it (auth.users, profiles, subscriptions,
-- split_sheets, contracts, contract_generations, pdf_packets, artist_seats, support_tickets, purchases).
--
-- Reading is the founder's alone: SELECT is granted to super_admin and the RPC refuses anyone else, so a department
-- lead, an employee or a member cannot read another visitor's path, referrer or session.

create table if not exists public.platform_activity (
  id uuid primary key default gen_random_uuid(),
  -- page_view: an anonymous or signed-in visit to a public page.
  -- signup: an account was created, with the product/tier picked and where it came from.
  -- tab_view / feature_action / doc_created / invite_sent: what happened inside a product or workspace tab.
  event_type text not null check (
    event_type in ('page_view', 'signup', 'tab_view', 'feature_action', 'doc_created', 'invite_sent')
  ),
  module_name text,
  page_path text,
  referrer text,
  device_type text check (device_type in ('mobile', 'tablet', 'desktop', 'unknown')),
  -- A random id kept in the browser's sessionStorage, so a visitor can be counted without being identified.
  session_id text,
  user_id uuid references auth.users (id) on delete set null,
  user_role text,
  tier text,
  product text,
  source text,
  created_at timestamptz not null default now()
);

comment on table public.platform_activity is
  'Non-intrusive product activity log for Admin → Platform Insights. Writing is open to visitors; reading is a super admin''s alone.';

create index if not exists platform_activity_created_at_idx
  on public.platform_activity (created_at desc);
create index if not exists platform_activity_type_created_idx
  on public.platform_activity (event_type, created_at desc);
create index if not exists platform_activity_module_created_idx
  on public.platform_activity (module_name, created_at desc);
create index if not exists platform_activity_session_idx
  on public.platform_activity (session_id);

alter table public.platform_activity enable row level security;

grant insert on public.platform_activity to anon, authenticated;
grant select on public.platform_activity to authenticated;

-- A visitor logs a page view before they have an account, so an anonymous insert is allowed; a signed-in caller may
-- only log as themselves, never on another member's behalf.
drop policy if exists "Anyone can log activity" on public.platform_activity;
create policy "Anyone can log activity" on public.platform_activity for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

-- Reading the log is the founder's alone. Staff and members get nothing, whichever department they hold.
drop policy if exists "Super admins read activity" on public.platform_activity;
create policy "Super admins read activity" on public.platform_activity for select to authenticated
  using (public.has_role(auth.uid(), 'super_admin'));

-- The dashboard's whole read, in one round trip. `_days` null is All Time; anything else counts from that many days
-- back, and the equal window before it supplies the growth trend. Security definer so the founder's own read can join
-- auth.users (a sign-up's real date) and the product tables; the super admin check is the gate, repeated here rather
-- than trusted to the policy alone.
create or replace function public.platform_insights(_days integer default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  since timestamptz;
  prev_since timestamptz;
begin
  if not public.has_role(auth.uid(), 'super_admin') then
    raise exception 'Platform Insights is a super admin''s alone.' using errcode = '42501';
  end if;

  if _days is not null and _days > 0 then
    since := now() - make_interval(days => _days);
    prev_since := since - make_interval(days => _days);
  end if;

  return jsonb_build_object(
    'range_days', _days,
    'page_views', (
      select count(*) from platform_activity
      where event_type = 'page_view' and (since is null or created_at >= since)
    ),
    'sessions', (
      select count(distinct session_id) from platform_activity
      where event_type = 'page_view' and session_id is not null and (since is null or created_at >= since)
    ),
    'mobile_sessions', (
      select count(distinct session_id) from platform_activity
      where event_type = 'page_view' and device_type = 'mobile' and session_id is not null
        and (since is null or created_at >= since)
    ),
    'desktop_sessions', (
      select count(distinct session_id) from platform_activity
      where event_type = 'page_view' and device_type = 'desktop' and session_id is not null
        and (since is null or created_at >= since)
    ),
    'signups_new', (
      select count(*) from auth.users u where (since is null or u.created_at >= since)
    ),
    -- All Time has no earlier window, so the trend is left empty rather than told every account is "new".
    'signups_previous', (
      case when since is null then null else (
        select count(*) from auth.users u
        where u.created_at >= prev_since and u.created_at < since
      ) end
    ),
    'profiles_total', (select count(*) from profiles),
    'signups_by_tier', (
      select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select coalesce(p.tier::text, 'free') as tier, count(*)::int as count
        from auth.users u
        left join profiles p on p.id = u.id
        where (since is null or u.created_at >= since)
        group by 1
      ) x
    ),
    'signups_by_tier_previous', (
      case when since is null then null else (
        select coalesce(jsonb_agg(x), '[]'::jsonb) from (
          select coalesce(p.tier::text, 'free') as tier, count(*)::int as count
          from auth.users u
          left join profiles p on p.id = u.id
          where u.created_at >= prev_since and u.created_at < since
          group by 1
        ) x
      ) end
    ),
    'signup_events', (
      select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select coalesce(product, 'Unattributed') as product, coalesce(tier, 'free') as tier,
          coalesce(source, 'direct') as source, count(*)::int as count
        from platform_activity
        where event_type = 'signup' and (since is null or created_at >= since)
        group by 1, 2, 3
      ) x
    ),
    'signup_events_previous', (
      case when since is null then null else (
        select coalesce(jsonb_agg(x), '[]'::jsonb) from (
          select coalesce(product, 'Unattributed') as product, count(*)::int as count
          from platform_activity
          where event_type = 'signup' and created_at >= prev_since and created_at < since
          group by 1
        ) x
      ) end
    ),
    'subscriptions', (
      select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select s.price_id, count(*)::int as count
        from subscriptions s
        where (since is null or s.created_at >= since)
        group by 1
      ) x
    ),
    'modules', (
      select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select module_name,
          count(*) filter (where event_type = 'tab_view')::int as views,
          count(distinct user_id)::int as users,
          count(*) filter (where event_type in ('feature_action', 'doc_created', 'invite_sent'))::int as actions
        from platform_activity
        where module_name is not null
          and event_type in ('tab_view', 'feature_action', 'doc_created', 'invite_sent')
          and (since is null or created_at >= since)
        group by 1
      ) x
    ),
    -- The actions the product already records, counted where they are written rather than re-derived from clicks.
    'key_actions', jsonb_build_object(
      'split_invites', (select count(*) from invite_sends where (since is null or sent_at >= since)),
      'splits_signed', (
        select count(*) from split_sheets
        where signed_at is not null and not is_owner and (since is null or signed_at >= since)
      ),
      'contracts_created', (select count(*) from contracts where (since is null or created_at >= since)),
      'contracts_signed', (
        select count(*) from contracts
        where completed_at is not null and (since is null or completed_at >= since)
      ),
      'contract_drafts', (
        select count(*) from contract_generations where (since is null or created_at >= since)
      ),
      'pdf_packets_sent', (select count(*) from pdf_packets where (since is null or sent_at >= since)),
      'seat_invites', (
        select count(*) from artist_seats
        where invited_at is not null and (since is null or invited_at >= since)
      ),
      'support_tickets', (select count(*) from support_tickets where (since is null or created_at >= since)),
      'purchases', (select count(*) from purchases where (since is null or created_at >= since))
    ),
    'active_24h', (
      select count(distinct user_id) from platform_activity
      where user_id is not null and event_type in ('tab_view', 'feature_action', 'doc_created', 'invite_sent')
        and created_at >= now() - interval '24 hours'
    ),
    'active_7d', (
      select count(distinct user_id) from platform_activity
      where user_id is not null and event_type in ('tab_view', 'feature_action', 'doc_created', 'invite_sent')
        and created_at >= now() - interval '7 days'
    ),
    -- The live feed: everything except a page view, newest first, so it reads as sign-ups and product work.
    'feed', (
      select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select event_type, module_name, product, tier, user_role, device_type, page_path, created_at
        from platform_activity
        where event_type <> 'page_view' and (since is null or created_at >= since)
        order by created_at desc
        limit 25
      ) x
    )
  );
end
$function$;

revoke all on function public.platform_insights(integer) from public;
grant execute on function public.platform_insights(integer) to authenticated;
