import { describe, expect, it } from "vitest";
import { BEAT_LEASE_TERMS, beatTierAvailable, beatTierOffers } from "./beat-lease-terms";

describe("beat lease terms", () => {
  it("has files, permissions and limits for every tier", () => {
    for (const terms of Object.values(BEAT_LEASE_TERMS)) {
      expect(terms.summary.length).toBeGreaterThan(20);
      expect(terms.files.length).toBeGreaterThan(0);
      expect(terms.may.length).toBeGreaterThan(0);
      expect(terms.mayNot.length).toBeGreaterThan(0);
    }
    expect(BEAT_LEASE_TERMS.non_exclusive.exclusive).toBe(false);
    expect(BEAT_LEASE_TERMS.trackout.exclusive).toBe(false);
    expect(BEAT_LEASE_TERMS.exclusive.exclusive).toBe(true);
  });

  it("treats a price checkout would refuse as unavailable, never $0.00", () => {
    expect(beatTierAvailable(1499)).toBe(true);
    expect(beatTierAvailable(100)).toBe(true);
    expect(beatTierAvailable(0)).toBe(false);
    expect(beatTierAvailable(99)).toBe(false);
    expect(beatTierAvailable(null)).toBe(false);
    expect(beatTierAvailable(undefined)).toBe(false);
    expect(beatTierAvailable(Number.NaN)).toBe(false);
  });

  it("builds the three tiles in order with their availability", () => {
    const offers = beatTierOffers({
      nonExclusiveCents: 1499,
      trackoutCents: 0,
      exclusiveCents: 25000,
    });
    expect(offers.map((o) => o.tier)).toEqual(["non_exclusive", "trackout", "exclusive"]);
    expect(offers.map((o) => o.available)).toEqual([true, false, true]);
    expect(offers[1]!.cents).toBeNull();
    expect(offers[2]!.name).toBe("Exclusive license");
  });
});
