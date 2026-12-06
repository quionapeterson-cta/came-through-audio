import { describe, expect, it } from "vitest";
import {
  conversionRate,
  deviceSplit,
  planPurchaseRows,
  productLabel,
  rangeDays,
  shareOf,
  signupRows,
  topSignupRow,
  trendOf,
  usageRows,
} from "./platform-insights";

describe("the Platform Insights numbers", () => {
  it("counts conversion against sessions and never above 100%", () => {
    expect(conversionRate(25, 200)).toBe(12.5);
    expect(conversionRate(4, 3)).toBe(100);
    expect(conversionRate(3, 0)).toBe(0);
  });

  it("shares a count over its total as whole percentages", () => {
    expect(shareOf(1, 4)).toBe(25);
    expect(shareOf(0, 0)).toBe(0);
  });

  it("splits sessions between phone and desktop only", () => {
    expect(deviceSplit(30, 70)).toEqual({ mobile: 30, desktop: 70, total: 100 });
    expect(deviceSplit(0, 0)).toEqual({ mobile: 0, desktop: 0, total: 0 });
  });

  it("reads a trend against the window before it, and has none for All Time", () => {
    expect(trendOf(12, 10)).toEqual({ pct: 20, direction: "up" });
    expect(trendOf(5, 10)).toEqual({ pct: -50, direction: "down" });
    expect(trendOf(5, 5)).toEqual({ pct: 0, direction: "flat" });
    expect(trendOf(5, null)).toEqual({ pct: null, direction: "flat" });
  });

  it("labels a plan tier, and leaves a product's own words readable", () => {
    expect(productLabel("plus")).toBe("Catalog Plus");
    expect(productLabel("free")).toBe("Free");
    expect(productLabel("branding_session")).toBe("Branding Session");
    expect(productLabel(null)).toBe("Unattributed");
  });

  it("keeps a sign-up that named no plan as the Free tier rather than losing it", () => {
    const rows = signupRows({
      signups_by_tier: [
        { tier: "free", count: 6 },
        { tier: "plus", count: 2 },
      ],
      signups_by_tier_previous: [
        { tier: "free", count: 3 },
        { tier: "plus", count: 2 },
      ],
      signup_events: [],
      signup_events_previous: [],
    });
    expect(rows.map((r) => r.label)).toEqual(["Free", "Catalog Plus"]);
    expect(rows[0]).toMatchObject({ count: 6, share: 75, previous: 3 });
    expect(rows[0]?.trend).toEqual({ pct: 100, direction: "up" });
    expect(topSignupRow(rows)?.label).toBe("Free");
  });

  it("adds a product that is not a tier without counting it twice", () => {
    const rows = signupRows({
      signups_by_tier: [{ tier: "free", count: 3 }],
      signups_by_tier_previous: [],
      signup_events: [
        { product: "Split Sheets", tier: "free", source: "plans", count: 2 },
        { product: "Split Sheets", tier: "free", source: "pricing", count: 1 },
        { product: "Free", tier: "free", source: "signup_form", count: 3 },
      ],
      signup_events_previous: [{ product: "Split Sheets", count: 1 }],
    });
    const split = rows.find((r) => r.label === "Split Sheets");
    expect(split).toMatchObject({ count: 3, previous: 1 });
    expect(rows.filter((r) => r.label === "Free")).toHaveLength(1);
    expect(rows.reduce((n, r) => n + r.count, 0)).toBe(6);
  });

  // All Time has no window before it: a share reads "No earlier window", never a "New" trend on an old account.
  it("gives All Time no previous window at all", () => {
    const rows = signupRows({
      signups_by_tier: [{ tier: "free", count: 3 }],
      signups_by_tier_previous: null,
      signup_events: [{ product: "Branding Session", tier: "free", source: "plans", count: 1 }],
      signup_events_previous: null,
    });
    expect(rows.map((r) => r.previous)).toEqual([null, null]);
    expect(rows.every((r) => r.trend.pct === null && r.trend.direction === "flat")).toBe(true);
  });

  // The earlier window's product is stored as the form named it, so its count has to match by its label.
  it("matches an earlier product count across the way its name is written", () => {
    const rows = signupRows({
      signups_by_tier: [],
      signups_by_tier_previous: [],
      signup_events: [{ product: "branding_session", tier: "free", source: "plans", count: 4 }],
      signup_events_previous: [{ product: "branding_session", count: 2 }],
    });
    expect(rows[0]).toMatchObject({ label: "Branding Session", count: 4, previous: 2 });
    expect(rows[0]?.trend).toEqual({ pct: 100, direction: "up" });
  });

  it("names a paid plan from its price id", () => {
    expect(
      planPurchaseRows({ subscriptions: [{ price_id: "catalog_plus_yearly", count: 2 }] }),
    ).toEqual([{ label: "Catalog Plus", count: 2 }]);
  });

  it("ranks usage, lists every workspace tab even at zero and calls a tiny share underutilized", () => {
    const rows = usageRows({
      modules: [
        { module_name: "My Catalog", views: 80, users: 4, actions: 9 },
        { module_name: "Split Sheets", views: 20, users: 2, actions: 1 },
      ],
      key_actions: { split_invites: 3, splits_signed: 2, contracts_signed: 1 },
    });
    expect(rows[0]).toMatchObject({
      module: "My Catalog",
      views: 80,
      share: 80,
      status: "Most used",
    });
    expect(rows.find((r) => r.module === "Split Sheets")).toMatchObject({
      views: 20,
      share: 20,
      actions: 5,
      status: "Steady",
    });
    const untouched = rows.find((r) => r.module === "Contracts & Blueprints");
    expect(untouched).toMatchObject({ views: 0, actions: 1, share: 0, status: "Underutilized" });
  });

  it("turns a pill into the days it counts", () => {
    expect(rangeDays("today")).toBe(1);
    expect(rangeDays("7d")).toBe(7);
    expect(rangeDays("30d")).toBe(30);
    expect(rangeDays("all")).toBeNull();
  });
});
