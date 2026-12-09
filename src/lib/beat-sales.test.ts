import { describe, expect, it } from "vitest";
import { BEAT_TIER_FILES, EXCLUSIVE_TIERS, offeredTiers, saleSplit, shopTier, syncSplit, tierPriceCents } from "./beat-sales";

const independent = { producer_type: "independent_subscriber" as const, is_house_owner: false };
const signed = { producer_type: "label_signed" as const, is_house_owner: false };
const house = { producer_type: "label_signed" as const, is_house_owner: true };

describe("the four tiers", () => {
  it("delivers the founder's files for each tier", () => {
    expect(BEAT_TIER_FILES.non_exclusive).toEqual(["mp3"]);
    expect(BEAT_TIER_FILES.limited_non_exclusive).toEqual(["wav"]);
    expect(BEAT_TIER_FILES.limited_exclusive).toEqual(["wav", "trackout"]);
    expect(BEAT_TIER_FILES.exclusive).toEqual(["wav", "trackout"]);
  });

  it("takes the beat off the store only for Exclusive, as the drawer promises", () => {
    // Limited Exclusive says "while the beat stays listed to other artists".
    expect(EXCLUSIVE_TIERS).toEqual(["exclusive"]);
  });

  it("reads the old trackout tier as Limited Exclusive", () => {
    expect(shopTier("trackout")).toBe("limited_exclusive");
    expect(shopTier("mystery")).toBe("non_exclusive");
  });

  it("prices a beat that only has the old three columns, cheapest first", () => {
    const beat = {
      non_exclusive_price_cents: 2999,
      trackout_price_cents: 9900,
      exclusive_price_cents: 49900,
      limited_non_exclusive_price_cents: 0,
      limited_exclusive_price_cents: 0,
    };
    expect(offeredTiers(beat)).toEqual([
      { tier: "non_exclusive", cents: 2999 },
      { tier: "limited_exclusive", cents: 9900 },
      { tier: "exclusive", cents: 49900 },
    ]);
    expect(tierPriceCents(beat, "limited_non_exclusive")).toBeNull();
  });
});

describe("how one sale splits", () => {
  it("keeps 100% for an independent producer, on every tier", () => {
    for (const tier of ["non_exclusive", "limited_non_exclusive", "limited_exclusive", "exclusive"]) {
      const split = saleSplit({ grossCents: 4000, tier, owner: independent });
      expect(split).toMatchObject({ payoutMode: "settled_direct", ctaCut: 0, producerNet: 4000 });
    }
  });

  it("keeps 25% of gross on a signed producer's two exclusive tiers", () => {
    for (const tier of ["limited_exclusive", "exclusive"]) {
      const split = saleSplit({ grossCents: 4000, tier, owner: signed });
      expect(split).toMatchObject({
        payoutMode: "settled_connect_split",
        applicationFeeCents: 1000,
        ctaCut: 1000,
        producerNet: 3000,
      });
    }
  });

  it("keeps nothing on a signed producer's two non-exclusive tiers", () => {
    for (const tier of ["non_exclusive", "limited_non_exclusive"]) {
      const split = saleSplit({ grossCents: 4000, tier, owner: signed });
      expect(split).toMatchObject({ payoutMode: "settled_connect_split", applicationFeeCents: 0, producerNet: 4000 });
    }
  });

  it("settles the house owner's sale to CTA, and stands in on the house account until CTA can charge", () => {
    const own = saleSplit({ grossCents: 5000, tier: "exclusive", owner: house, platformReady: true });
    expect(own).toMatchObject({ payoutMode: "owner_retained", chargeAccount: "cta", ctaCut: 5000, producerNet: 0 });
    const stand = saleSplit({ grossCents: 5000, tier: "exclusive", owner: house, platformReady: false });
    expect(stand).toMatchObject({
      payoutMode: "owner_retained",
      chargeAccount: "house",
      applicationFeeCents: 5000,
      ctaCut: 5000,
    });
  });

  it("splits a sync deal's net income 50/50 and rounds to whole cents", () => {
    expect(syncSplit(10001)).toEqual({ ctaCut: 5001, producerNet: 5000 });
    expect(syncSplit(0)).toEqual({ ctaCut: 0, producerNet: 0 });
  });
});
