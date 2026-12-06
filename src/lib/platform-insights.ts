import { PRICE_TIER, TIER_LABEL, type Tier } from "./plans";

/**
 * The rules behind Admin → Platform Insights (founder, 2026-12-06). The panel renders what these functions decide, so a
 * share, a trend or a "underutilized" label is never worked out inline in a component.
 */

export type InsightsRange = "today" | "7d" | "30d" | "all";

/** The date pills above the dashboard. `days: null` is All Time. */
export const INSIGHTS_RANGES: { value: InsightsRange; label: string; days: number | null }[] = [
  { value: "today", label: "Today", days: 1 },
  { value: "7d", label: "Last 7 Days", days: 7 },
  { value: "30d", label: "Last 30 Days", days: 30 },
  { value: "all", label: "All Time", days: null },
];

export function rangeDays(range: InsightsRange): number | null {
  return INSIGHTS_RANGES.find((r) => r.value === range)?.days ?? null;
}

/** One row of the activity log, as the RPC returns it. */
export type ActivityFeedRow = {
  event_type: string;
  module_name: string | null;
  product: string | null;
  tier: string | null;
  user_role: string | null;
  device_type: string | null;
  page_path: string | null;
  created_at: string;
};

export type ModuleUsage = {
  module_name: string | null;
  views: number;
  users: number;
  actions: number;
};

/** Everything one read of `platform_insights` returns. */
export type InsightsPayload = {
  range_days: number | null;
  page_views: number;
  sessions: number;
  mobile_sessions: number;
  desktop_sessions: number;
  signups_new: number;
  /** Null for All Time, which has no window before it, so a share is never given a false trend. */
  signups_previous: number | null;
  profiles_total: number;
  signups_by_tier: { tier: string; count: number }[];
  signups_by_tier_previous: { tier: string; count: number }[] | null;
  signup_events: { product: string; tier: string; source: string; count: number }[];
  signup_events_previous: { product: string; count: number }[] | null;
  subscriptions: { price_id: string; count: number }[];
  modules: ModuleUsage[];
  key_actions: Record<string, number>;
  active_24h: number;
  active_7d: number;
  feed: ActivityFeedRow[];
};

/** Visitor-to-sign-up conversion: sign-ups over unique sessions, one decimal, and never above 100. */
export function conversionRate(signups: number, sessions: number): number {
  if (!sessions || sessions <= 0) return 0;
  const pct = (signups / sessions) * 100;
  return Math.round(Math.min(pct, 100) * 10) / 10;
}

/** A count's share of a total, as a whole percentage. */
export function shareOf(count: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((count / total) * 100);
}

/** Phone vs desktop, as percentages of the sessions that named a device. Tablets stay out of both. */
export function deviceSplit(
  mobile: number,
  desktop: number,
): { mobile: number; desktop: number; total: number } {
  const total = mobile + desktop;
  return { mobile: shareOf(mobile, total), desktop: shareOf(desktop, total), total };
}

export type Trend = { pct: number | null; direction: "up" | "down" | "flat" };

/** Change against the equal window before it. `null` when there is no earlier window to compare with. */
export function trendOf(current: number, previous: number | null | undefined): Trend {
  if (previous === null || previous === undefined) return { pct: null, direction: "flat" };
  if (previous === 0)
    return current > 0 ? { pct: null, direction: "up" } : { pct: 0, direction: "flat" };
  const pct = Math.round(((current - previous) / previous) * 100);
  return { pct, direction: pct > 0 ? "up" : pct < 0 ? "down" : "flat" };
}

/** "Catalog Plus", "Free", or the product's own words when it is not a plan tier. */
export function productLabel(value: string | null | undefined): string {
  if (!value) return "Unattributed";
  const tier = value.trim().toLowerCase() as Tier;
  if (TIER_LABEL[tier]) return TIER_LABEL[tier];
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export type SignupRow = {
  key: string;
  label: string;
  count: number;
  share: number;
  previous: number | null;
  trend: Trend;
};

/**
 * Sign-ups by product and tier: every plan tier the accounts sit on, plus any product the sign-up form named that is not
 * a tier (a Split Sheet or Branding Session sign-up). Counted from auth.users joined to profiles, so the total is real
 * accounts rather than only the events the browser managed to send.
 */
export function signupRows(
  payload: Pick<
    InsightsPayload,
    "signups_by_tier" | "signups_by_tier_previous" | "signup_events" | "signup_events_previous"
  >,
): SignupRow[] {
  // All Time has no earlier window, and the RPC says so by sending null: every row then reads "No earlier window"
  // instead of a 0 that invents a "New" trend on the platform's oldest accounts.
  const hasPreviousWindow = payload.signups_by_tier_previous !== null;
  const previousTiers = new Map(
    (payload.signups_by_tier_previous ?? []).map((r) => [r.tier, Number(r.count) || 0]),
  );
  const rows: Omit<SignupRow, "share" | "trend">[] = payload.signups_by_tier.map((r) => ({
    key: r.tier,
    label: productLabel(r.tier),
    count: Number(r.count) || 0,
    previous: hasPreviousWindow ? (previousTiers.get(r.tier) ?? 0) : null,
  }));

  const known = new Set(rows.map((r) => r.label.toLowerCase()));
  // Keyed by the label the panel shows, so an earlier window's `branding_session` still matches its own row.
  const previousProducts = new Map<string, number>();
  for (const row of payload.signup_events_previous ?? []) {
    const label = productLabel(row.product);
    previousProducts.set(label, (previousProducts.get(label) ?? 0) + (Number(row.count) || 0));
  }
  const byProduct = new Map<string, number>();
  for (const event of payload.signup_events) {
    const label = productLabel(event.product);
    if (known.has(label.toLowerCase())) continue;
    byProduct.set(label, (byProduct.get(label) ?? 0) + (Number(event.count) || 0));
  }
  for (const [label, count] of byProduct) {
    rows.push({
      key: label.toLowerCase(),
      label,
      count,
      previous: hasPreviousWindow ? (previousProducts.get(label) ?? 0) : null,
    });
  }

  rows.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const total = rows.reduce((n, r) => n + r.count, 0);
  return rows.map((r) => ({
    ...r,
    share: shareOf(r.count, total),
    trend: trendOf(r.count, r.previous),
  }));
}

/** The plan a paid sign-up started, for the small "plans purchased" line under the breakdown. */
export function planPurchaseRows(
  payload: Pick<InsightsPayload, "subscriptions">,
): { label: string; count: number }[] {
  const byLabel = new Map<string, number>();
  for (const row of payload.subscriptions) {
    const label = productLabel(PRICE_TIER[row.price_id] ?? row.price_id);
    byLabel.set(label, (byLabel.get(label) ?? 0) + (Number(row.count) || 0));
  }
  return [...byLabel.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Every workspace tab is listed whether or not it has been used, so an underused tab is visible rather than absent.
 * The ticketing, PDF and contract products are the member-facing surfaces the founder asked to watch.
 */
export const WORKSPACE_MODULES = [
  "Embed Metadata",
  "My Catalog",
  "Royalties and Registrations",
  "AI Protection Hub",
  "Split Sheets",
  "Contracts & Blueprints",
  "PDF Fill & Sign",
  "Support",
] as const;

/**
 * Actions the product already writes down, so a module's count is the real paperwork rather than only the clicks that
 * happened to be logged. A key listed here replaces the logged actions for that module (never added to them), because a
 * signed contract appears in both.
 */
const MODULE_ACTION_KEYS: Record<string, string[]> = {
  "Split Sheets": ["split_invites", "splits_signed"],
  "Contracts & Blueprints": ["contracts_created", "contracts_signed"],
  "PDF Fill & Sign": ["pdf_packets_sent"],
  Support: ["support_tickets"],
};

export type UsageRow = {
  module: string;
  views: number;
  users: number;
  actions: number;
  share: number;
  rank: number;
  status: "Most used" | "Underutilized" | "Steady";
};

/** The leaderboard: views and users from the log, actions from the product's own tables where they exist. */
export function usageRows(payload: Pick<InsightsPayload, "modules" | "key_actions">): UsageRow[] {
  const logged = new Map<string, ModuleUsage>();
  for (const row of payload.modules) {
    const name = row.module_name?.trim();
    if (!name) continue;
    const current = logged.get(name);
    logged.set(name, {
      module_name: name,
      views: (current?.views ?? 0) + (Number(row.views) || 0),
      users: (current?.users ?? 0) + (Number(row.users) || 0),
      actions: (current?.actions ?? 0) + (Number(row.actions) || 0),
    });
  }

  const names = [...new Set([...WORKSPACE_MODULES, ...logged.keys()])];
  const raw = names.map((name) => {
    const row = logged.get(name);
    const keys = MODULE_ACTION_KEYS[name];
    const tableActions = keys?.length
      ? keys.reduce((n, key) => n + (Number(payload.key_actions[key]) || 0), 0)
      : null;
    return {
      module: name,
      views: row?.views ?? 0,
      users: row?.users ?? 0,
      actions: tableActions ?? row?.actions ?? 0,
    };
  });

  const totalViews = raw.reduce((n, r) => n + r.views, 0);
  const sorted = [...raw].sort(
    (a, b) => b.views - a.views || b.actions - a.actions || a.module.localeCompare(b.module),
  );
  return sorted.map((row, rank) => {
    const share = shareOf(row.views, totalViews);
    return {
      ...row,
      share,
      rank,
      status: rank === 0 && row.views > 0 ? "Most used" : share < 5 ? "Underutilized" : "Steady",
    };
  });
}

/** The single busiest product, for the third KPI card. */
export function topSignupRow(rows: SignupRow[]): SignupRow | null {
  const used = rows.filter((r) => r.count > 0);
  return used.length ? used.reduce((best, r) => (r.count > best.count ? r : best)) : null;
}
