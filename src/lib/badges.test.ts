import { describe, expect, it } from "vitest";
import {
  BADGES,
  BADGE_MIN_TIER,
  BADGE_TAB,
  BADGE_TABS,
  METRIC_UNIT,
  badgeTab,
  badgesAwarded,
  badgesInTab,
  limitText,
} from "@/lib/badges";

// Badges are awarded from Catalog Plus up (founder, 2026-12-09). A Free account may still wear one as its picture, so
// the rule lives in one place and the shelf and the server read it from there.
describe("who is awarded badges", () => {
  it("starts at Catalog Plus and never awards a Free account", () => {
    expect(BADGE_MIN_TIER).toBe("plus");
    expect(badgesAwarded("free")).toBe(false);
    expect(badgesAwarded(null)).toBe(false);
    expect(badgesAwarded(undefined)).toBe(false);
  });

  it("awards every paid tier, including a live trial's own tier", () => {
    expect(badgesAwarded("plus")).toBe(true);
    expect(badgesAwarded("collaborate")).toBe(true);
    expect(badgesAwarded("management")).toBe(true);
  });
});

// A goal is not a limit (founder, 2026-11-21): only a badge that declares a real ceiling prints a fraction.
describe("limitText", () => {
  it("says nothing for an ordinary milestone", () => {
    expect(limitText({}, 5)).toBeUndefined();
    expect(limitText({}, 0)).toBeUndefined();
  });

  it("prints the fraction a genuinely limited badge holds to", () => {
    expect(limitText({ limit: 5 }, 3)).toBe("3/5");
    expect(limitText({ limit: 5 }, 9)).toBe("5/5");
  });

  it("leaves every live badge without a limit today", () => {
    expect(BADGES.filter((b) => b.limit)).toEqual([]);
  });
});

// Every badge's progress line names the count behind it. A metric with no unit printed a bare number in Admin → Badges →
// Repeatable badges and "next step" in the header capsule, so a new badge cannot ship without one. The founder badges
// are left out on purpose: nothing awards them, so they never show a progress line.
describe("badge progress units", () => {
  it("names a count for every live badge's metric", () => {
    const missing = BADGES.filter((b) => !METRIC_UNIT[b.metric]).map(
      (b) => `${b.id} (${b.metric})`,
    );
    expect(missing).toEqual([]);
  });

  it("gives every unit a singular and a plural, never an empty string", () => {
    const empty = Object.entries(METRIC_UNIT)
      .filter(([, pair]) => !pair[0].trim() || !pair[1].trim())
      .map(([metric]) => metric);
    expect(empty).toEqual([]);
  });
});

// Badges are organized by the workspace tab that earns them (founder, 2026-11-21). The mapping is written out per badge
// id, so these tests are what stops a new badge drifting onto a tab by accident.
describe("badges organized by tab", () => {
  it("places every live badge and nothing else", () => {
    const ids = BADGES.map((b) => b.id).sort();
    expect(Object.keys(BADGE_TAB).sort()).toEqual(ids);
  });

  it("files every badge on exactly one tab", () => {
    for (const badge of BADGES) {
      expect(BADGE_TABS.map((t) => t.id)).toContain(badgeTab(badge));
    }
    const filed = BADGE_TABS.reduce((n, t) => n + badgesInTab(t.id).length, 0);
    expect(filed).toBe(BADGES.length);
  });

  it("refuses a badge that was never placed on a tab, instead of filing it under account", () => {
    expect(() => badgeTab({ ...BADGES[0]!, id: "not_a_badge" })).toThrow(
      /not mapped to a workspace tab/,
    );
  });

  it("gives every tab at least one badge", () => {
    for (const tab of BADGE_TABS) expect(badgesInTab(tab.id).length).toBeGreaterThan(0);
  });

  it("names the action that awards each badge", () => {
    for (const badge of BADGES) expect(badge.action.trim().length).toBeGreaterThan(0);
  });

  it("puts the task sets on the tab that does the work", () => {
    const tabOf = (id: string) => badgeTab(BADGES.find((b) => b.id === id)!);
    expect(tabOf("sealed")).toBe("splits");
    expect(tabOf("lyric_locked_gold")).toBe("embed");
    expect(tabOf("embedded")).toBe("embed");
    expect(tabOf("health_report_matched")).toBe("health");
    expect(tabOf("ai_slayer")).toBe("protect");
    expect(tabOf("contract_signed")).toBe("learn");
    expect(tabOf("cover_single")).toBe("catalog");
    expect(tabOf("genesis")).toBe("account");
  });
});
