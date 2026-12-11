import { describe, expect, it } from "vitest";
import {
  activeSubTier,
  assistanceFees,
  assistanceItems,
  assistanceTotal,
  convertShare,
  hasTier,
  refundDaysLeft,
  showsProfilePicture,
  tierFromPrice,
  upgradeNote,
} from "./plans";

describe("plans", () => {
  it("single/EP: $14.99 setup + $4.99 per song per agency", () => {
    expect(assistanceTotal("single", 3, 2)).toBe(44.93);
  });
  it("album up to 20 tracks: one $29.99 setup", () => {
    expect(assistanceTotal("album", 20, 1)).toBe(129.79);
  });
  it("21–26 tracks add a $14.99 Extended Repertoire Fee", () => {
    expect(assistanceFees("album", 21).extended).toBe(14.99);
    expect(assistanceFees("album", 26).extended).toBe(14.99);
    expect(assistanceTotal("album", 21, 1)).toBe(149.77);
  });
  it("27–40 tracks add a $29.99 Extended Repertoire Fee", () => {
    expect(assistanceFees("album", 27).extended).toBe(29.99);
    expect(assistanceFees("album", 40).extended).toBe(29.99);
  });
  it("the cycle repeats after 40 tracks", () => {
    expect(assistanceFees("album", 42).extended).toBe(44.98);
    expect(assistanceFees("album", 48).extended).toBe(59.98);
    expect(assistanceItems("album", 42, 1)).toEqual([
      { priceId: "expert_setup_album", quantity: 2 },
      { priceId: "expert_setup_single", quantity: 1 },
      { priceId: "expert_per_song_agency", quantity: 42 },
    ]);
  });
  it("BMI 200% scale converts to ASCAP 100% scale", () => {
    expect(convertShare(100, "200", "100")).toBe(50);
    expect(convertShare(25, "100", "200")).toBe(50);
  });
  it("tiers unlock in order", () => {
    expect(tierFromPrice("catalog_collaborate_yearly")).toBe("collaborate");
    expect(hasTier("plus", "collaborate")).toBe(false);
    expect(hasTier("management", "collaborate")).toBe(true);
  });
  // The Genesis Crown is every Free account's picture; the picker is paid (founder, 2026-12-11).
  it("locks the profile picture to a paid plan or a paid seat", () => {
    expect(showsProfilePicture("free", false)).toBe(false);
    expect(showsProfilePicture("plus", false)).toBe(true);
    expect(showsProfilePicture("collaborate", false)).toBe(true);
    expect(showsProfilePicture("management", false)).toBe(true);
    // An artist on a paid seat picks their picture even when the account itself reads Free.
    expect(showsProfilePicture("free", true)).toBe(true);
  });

  // A free 30-day trial is a live subscription, so it holds the plan from the day they sign up (founder, 2026-12-09).
  it("reads a live trial as its plan, and an ended one as Free", () => {
    const later = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    const past = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    expect(
      activeSubTier([
        { price_id: "catalog_collaborate_yearly", status: "trialing", current_period_end: later },
      ]),
    ).toBe("collaborate");
    expect(
      activeSubTier([
        { price_id: "catalog_collaborate_yearly", status: "trialing", current_period_end: past },
      ]),
    ).toBe("free");
    expect(activeSubTier(null)).toBe("free");
  });
});

describe("plan comparison", () => {
  it("each plan includes everything below it, so the list only grows", async () => {
    const { PLAN_FEATURES, PLAN_TIERS } = await import("./plans");
    const counts = PLAN_TIERS.map(
      (p) => PLAN_FEATURES.filter((f) => hasTier(p.tier, f.from)).length,
    );
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(counts.at(-1)).toBe(PLAN_FEATURES.length);
  });

  it("buttons follow the viewer's plan", async () => {
    const { planAction } = await import("@/components/PlanComparison");
    const { PLAN_TIERS } = await import("./plans");
    const [free, plus, collab] = PLAN_TIERS;
    const o = { onBuy: () => {}, onSignup: () => {} };
    expect(planAction(collab!, { ...o, tier: undefined }).label).toBe("Sign up & pay");
    expect(planAction(plus!, { ...o, tier: "plus" })).toMatchObject({
      label: "Current plan",
      disabled: true,
    });
    expect(planAction(free!, { ...o, tier: "plus" })).toMatchObject({
      label: "Included",
      disabled: true,
    });
    expect(planAction(collab!, { ...o, tier: "plus" }).label).toBe("Upgrade");
    expect(planAction(collab!, { ...o, tier: "free" }).label).toBe("Get started");
  });
});

describe("refund countdown", () => {
  const now = new Date("2026-10-25T12:00:00Z");
  it("counts down the 30-day full refund window, then stops", () => {
    expect(refundDaysLeft("2026-10-25T10:00:00Z", now)).toBe(30);
    expect(refundDaysLeft("2026-10-01T12:00:00Z", now)).toBe(6);
    expect(refundDaysLeft("2026-09-01T00:00:00Z", now)).toBe(0);
    expect(refundDaysLeft(null, now)).toBe(0);
  });
  it("always says upgrades are prorated, and adds the countdown only inside the window", () => {
    expect(upgradeNote("2026-10-24T12:00:00Z", now)).toBe(
      "Upgrading? You pay only the prorated difference for the rest of your year. Your 30-day full refund window has 29 days left.",
    );
    expect(upgradeNote("2026-08-01T00:00:00Z", now)).toBe(
      "Upgrading? You pay only the prorated difference for the rest of your year.",
    );
  });
  it("claims no more contracts or blueprints than the libraries hold, with room to grow", async () => {
    const { PLAN_FEATURES } = await import("./plans");
    const { BLUEPRINTS } = await import("./contract-blueprints");
    const { BLUEPRINT_GUIDES, CHEAT_SHEETS } = await import("./guides");
    const copy = JSON.stringify(PLAN_FEATURES);
    // Headroom on purpose: the claim stays true as material is added, but never overstates the library.
    const contracts = [...copy.matchAll(/(\d+)\+ ready-to-sign contracts/g)].map((match) =>
      Number(match[1]),
    );
    expect(contracts.length).toBeGreaterThan(0);
    for (const claimed of contracts) expect(claimed).toBeLessThanOrEqual(BLUEPRINTS.length);
    const blueprints = [...copy.matchAll(/(\d+)\+ (?:business )?blueprints?/g)].map((match) =>
      Number(match[1]),
    );
    expect(blueprints.length).toBeGreaterThan(0);
    for (const claimed of blueprints) expect(claimed).toBeLessThanOrEqual(BLUEPRINT_GUIDES.length);
    const cheats = [...copy.matchAll(/(\d+)\+ (?:home recording )?cheat sheets?/g)].map((match) =>
      Number(match[1]),
    );
    expect(cheats.length).toBeGreaterThan(0);
    for (const claimed of cheats) expect(claimed).toBeLessThanOrEqual(CHEAT_SHEETS.length);
  });
});
