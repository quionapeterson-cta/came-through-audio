import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartColumn,
  FilePlus2,
  Monitor,
  MousePointerClick,
  Radio,
  RefreshCw,
  Smartphone,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  INSIGHTS_RANGES,
  conversionRate,
  deviceSplit,
  planPurchaseRows,
  productLabel,
  rangeDays,
  signupRows,
  topSignupRow,
  usageRows,
  type ActivityFeedRow,
  type InsightsPayload,
  type InsightsRange,
  type Trend,
} from "@/lib/platform-insights";

/**
 * Admin → Platform Insights (founder, 2026-12-06): the platform's traffic, sign-ups and product usage in one scannable
 * view. It reads only its own log and the tables that already count the work; the tab is a super admin's alone, and the
 * database refuses the read to anyone else even if the tab were reached.
 */
export function PlatformInsightsPanel() {
  const [range, setRange] = useState<InsightsRange>("7d");

  const insights = useQuery({
    queryKey: ["platform-insights", range],
    queryFn: async (): Promise<InsightsPayload> => {
      const days = rangeDays(range);
      const { data, error } = await supabase.rpc("platform_insights", days === null ? {} : { _days: days });
      if (error) throw new Error(error.message);
      return data as unknown as InsightsPayload;
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const data = insights.data;
  const signups = data ? signupRows(data) : [];
  const usage = data ? usageRows(data) : [];
  const top = topSignupRow(signups);
  const devices = data ? deviceSplit(data.mobile_sessions, data.desktop_sessions) : null;
  const plans = data ? planPurchaseRows(data) : [];
  const signupTotal = signups.reduce((n, r) => n + r.count, 0);

  return (
    <div className="space-y-6">
      {/* Date pills and the manual refresh, first: every number below is for the range picked here. */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Date range">
          {INSIGHTS_RANGES.map((option) => {
            const on = option.value === range;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={on}
                onClick={() => setRange(option.value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm",
                  on
                    ? "bg-primary text-primary-foreground shadow-[0_0_18px_-8px_var(--primary)]"
                    : "border border-border text-muted-foreground hover:bg-primary/10 hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void insights.refetch()}
          disabled={insights.isFetching}
          className="w-full shrink-0 sm:w-auto"
        >
          <RefreshCw className={cn("h-4 w-4", insights.isFetching && "animate-spin")} />
          Refresh data
        </Button>
      </div>

      {insights.isError && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="font-semibold text-destructive">Couldn't load platform insights.</p>
          <p className="mt-1 text-muted-foreground">
            {insights.error instanceof Error ? insights.error.message : "Try Refresh data."}
          </p>
        </div>
      )}

      {!data ? (
        <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          {insights.isError ? "Nothing to show until the read succeeds." : "Loading…"}
        </p>
      ) : (
        <>
          {/* Row 1 — the four executive numbers. One column on a phone, two on a tablet, four on a desktop. */}
          <section
            aria-label="Key numbers"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Kpi
              icon={<MousePointerClick />}
              label="Visitors & sessions"
              value={fmt(data.page_views)}
            >
              <p>
                <b className="text-foreground">{fmt(data.sessions)}</b>{" "}
                {data.sessions === 1 ? "unique session" : "unique sessions"} ·{" "}
                <b className="text-foreground">{fmt(data.page_views)}</b>{" "}
                {data.page_views === 1 ? "page view" : "page views"}
              </p>
              {devices && devices.total > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Badge variant="outline" className="gap-1 border-primary/40 text-primary">
                    <Smartphone className="h-3 w-3" /> Mobile {devices.mobile}%
                  </Badge>
                  <Badge variant="outline" className="gap-1 border-border text-muted-foreground">
                    <Monitor className="h-3 w-3" /> Desktop {devices.desktop}%
                  </Badge>
                </div>
              ) : (
                <p>No device split yet.</p>
              )}
            </Kpi>

            <Kpi icon={<UserPlus />} label="Sign-ups & conversion" value={fmt(data.signups_new)}>
              <p>
                <b className="text-foreground">
                  {conversionRate(data.signups_new, data.sessions)}%
                </b>{" "}
                of unique sessions became an account
              </p>
              <p>{fmt(data.profiles_total)} accounts on the platform</p>
            </Kpi>

            <Kpi icon={<TrendingUp />} label="Sign-ups by product" value={fmt(signupTotal)}>
              {top ? (
                <p>
                  Top: <b className="text-foreground">{top.label}</b> · {fmt(top.count)} (
                  {top.share}%)
                </p>
              ) : (
                <p>No sign-up named a product yet.</p>
              )}
              {plans.length > 0 && (
                <p>
                  Paid plans started:{" "}
                  <b className="text-foreground">
                    {plans.map((p) => `${p.label} ${p.count}`).join(" · ")}
                  </b>
                </p>
              )}
            </Kpi>

            <Kpi icon={<Radio />} label="Active workspace sessions" value={fmt(data.active_24h)}>
              <p>
                signed-in members in the last <b className="text-foreground">24 hours</b>
              </p>
              <p>
                <b className="text-foreground">{fmt(data.active_7d)}</b> in the last 7 days
              </p>
            </Kpi>
          </section>

          {/* Row 2 — sign-ups by product and tier, with the growth against the window before it. */}
          <Card
            title="Sign-ups by product"
            hint={`${fmt(signupTotal)} account${signupTotal === 1 ? "" : "s"} in this range`}
          >
            {signups.length === 0 ? (
              <Empty>No sign-ups in this range.</Empty>
            ) : (
              <ul className="space-y-4">
                {signups.map((row) => (
                  <li key={row.key} className="min-w-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 break-words text-sm font-semibold">{row.label}</span>
                      <span className="shrink-0 text-sm tabular-nums">
                        {fmt(row.count)} · {row.share}%
                      </span>
                    </div>
                    <Progress
                      value={row.share}
                      className="mt-1.5 h-2"
                      aria-label={`${row.label} share`}
                    />
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        {row.previous === null
                          ? "No earlier window"
                          : `${fmt(row.previous)} in the window before`}
                      </span>
                      <TrendBadge trend={row.trend} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Row 3 — the product and workspace tab leaderboard. */}
          <Card title="Product & workspace tab usage" hint="Most used and underutilized, by views">
            <ul className="space-y-2.5">
              {usage.map((row) => (
                <li
                  key={row.module}
                  className="min-w-0 rounded-xl border border-border bg-background/40 p-3 sm:p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {row.rank + 1}
                      </span>
                      <span className="min-w-0 break-words text-sm font-semibold">
                        {row.module}
                      </span>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "shrink-0 text-[11px]",
                        row.status === "Most used" && "border-primary/50 text-primary",
                        row.status === "Underutilized" && "border-amber-500/50 text-amber-500",
                        row.status === "Steady" && "border-border text-muted-foreground",
                      )}
                    >
                      {row.status}
                    </Badge>
                  </div>
                  <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <div className="min-w-0">
                      <dt className="truncate">Views</dt>
                      <dd className="text-base font-bold tabular-nums text-foreground">
                        {fmt(row.views)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="truncate">Active users</dt>
                      <dd className="text-base font-bold tabular-nums text-foreground">
                        {fmt(row.users)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="truncate">Key actions</dt>
                      <dd className="text-base font-bold tabular-nums text-foreground">
                        {fmt(row.actions)}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-2 flex items-center gap-3">
                    <Progress
                      value={row.share}
                      className="h-2 flex-1"
                      aria-label={`${row.module} share`}
                    />
                    <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                      {row.share}%
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          {/* Row 4 — the live feed: sign-ups and product actions, newest first. */}
          <Card title="Live activity feed" hint="Latest 25 actions, newest first">
            {data.feed.length === 0 ? (
              <Empty>Nothing logged yet in this range.</Empty>
            ) : (
              <ul className="-mx-1 max-h-[26rem] divide-y divide-border overflow-y-auto px-1">
                {data.feed.map((row, i) => (
                  <li
                    key={`${row.created_at}-${i}`}
                    className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="mt-0.5 shrink-0 text-primary">{feedIcon(row)}</span>
                      <div className="min-w-0">
                        <p className="break-words text-sm font-medium">{feedTitle(row)}</p>
                        <p className="text-xs text-muted-foreground">{feedMeta(row)}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {relative(row.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="text-xs text-muted-foreground">
            Traffic is counted from anonymous session ids held only for the life of the browser tab.
            No email, name or address is stored with a page view, and this tab is visible to the
            founder alone.
          </p>
        </>
      )}
    </div>
  );
}

const fmt = (n: number) => (Number.isFinite(n) ? n.toLocaleString() : "—");

function Kpi({
  icon,
  label,
  value,
  children,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2 text-primary [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0">
        {icon}
        <span className="min-w-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {label}
        </span>
      </div>
      <div className="mt-2 break-words text-2xl font-bold tabular-nums text-foreground sm:text-3xl">
        {value}
      </div>
      <div className="mt-2 space-y-1 text-xs text-muted-foreground">{children}</div>
    </div>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-2 text-base font-bold tracking-tight">
          <ChartColumn className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 break-words">{title}</span>
        </h2>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function TrendBadge({ trend }: { trend: Trend }) {
  if (trend.pct === null) {
    return trend.direction === "up" ? (
      <span className="inline-flex items-center gap-1 font-semibold text-primary">
        <ArrowUpRight className="h-3 w-3" /> New
      </span>
    ) : (
      <span className="text-muted-foreground">No trend</span>
    );
  }
  if (trend.direction === "flat") {
    return <span className="text-muted-foreground">0%</span>;
  }
  const up = trend.direction === "up";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-semibold tabular-nums",
        up ? "text-primary" : "text-amber-500",
      )}
    >
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {Math.abs(trend.pct)}%
    </span>
  );
}

function feedIcon(row: ActivityFeedRow) {
  if (row.event_type === "signup") return <UserPlus className="h-4 w-4" />;
  if (row.event_type === "doc_created") return <FilePlus2 className="h-4 w-4" />;
  if (row.event_type === "invite_sent") return <Users className="h-4 w-4" />;
  if (row.device_type === "mobile") return <Smartphone className="h-4 w-4" />;
  return <MousePointerClick className="h-4 w-4" />;
}

function feedTitle(row: ActivityFeedRow) {
  if (row.event_type === "signup") return `${productLabel(row.product)} sign-up`;
  if (row.event_type === "tab_view") return `${row.module_name ?? "Workspace tab"} opened`;
  if (row.event_type === "doc_created") return `${row.module_name ?? "Document"} created`;
  if (row.event_type === "invite_sent") return `${row.module_name ?? "Invite"} sent`;
  return `${row.module_name ?? "Product action"} · ${actionLabel(row.product)}`;
}

function actionLabel(product: string | null) {
  return product ? productLabel(product) : "action";
}

function feedMeta(row: ActivityFeedRow) {
  const bits = [
    row.tier ? productLabel(row.tier) : null,
    row.user_role ? userRoleLabel(row.user_role) : null,
    row.device_type ?? null,
  ].filter(Boolean);
  return bits.length ? bits.join(" · ") : "visitor";
}

function userRoleLabel(role: string) {
  return role
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function relative(timestamp: string) {
  try {
    return formatDistanceToNow(new Date(timestamp), { addSuffix: true });
  } catch {
    return "—";
  }
}
