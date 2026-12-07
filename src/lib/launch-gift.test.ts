import { describe, expect, it } from "vitest";
import {
  giftDay,
  launchGiftEnd,
  launchGiftId,
  launchGiftTerms,
  LAUNCH_GIFT_MONTHS,
  LAUNCH_GIFT_PLAN,
  LAUNCH_GIFT_PRICE_ID,
  LAUNCH_GIFT_TERMS,
} from "./launch-gift";

describe("launch gift", () => {
  it("gives the top plan, for three months", () => {
    expect(LAUNCH_GIFT_PLAN).toBe("Catalog Management");
    expect(LAUNCH_GIFT_PRICE_ID).toBe("catalog_management_yearly");
    expect(LAUNCH_GIFT_MONTHS).toBe(3);
  });

  it("runs three calendar months from the day it starts, leaving the start alone", () => {
    const start = new Date("2026-11-28T10:00:00.000Z");
    const end = launchGiftEnd(start);
    expect(end.getMonth()).toBe(1); // February
    expect(end.getDate()).toBe(28);
    expect(end.getFullYear()).toBe(2027);
    expect(start.toISOString()).toBe("2026-11-28T10:00:00.000Z");
  });

  it("gives a release that names its own terms that plan and length, by the address it was signed with", () => {
    const written = launchGiftTerms("DrewStarproductions@gmail.com");
    expect(written).toEqual({
      plan: "Catalog Plus",
      priceId: "catalog_plus_yearly",
      months: null,
      days: 30,
      label: "30 days",
    });
    // The address is matched without case or surrounding space; anyone else gets the standard release gift.
    expect(launchGiftTerms("  drewstarproductions@gmail.com ").days).toBe(30);
    expect(launchGiftTerms("someone@else.com")).toEqual(LAUNCH_GIFT_TERMS);
    expect(LAUNCH_GIFT_TERMS.plan).toBe(LAUNCH_GIFT_PLAN);
    expect(LAUNCH_GIFT_TERMS.label).toBe("3 months");
  });

  it("runs a day-count gift that many days from the day it starts", () => {
    const start = new Date("2026-12-20T10:00:00.000Z");
    const end = launchGiftEnd(start, launchGiftTerms("drewstarproductions@gmail.com"));
    expect(Math.round((end.getTime() - start.getTime()) / 86_400_000)).toBe(30);
    expect(start.toISOString()).toBe("2026-12-20T10:00:00.000Z");
  });

  it("links one gift row to one signer", () => {
    const id = "7b0c1c5e-2a43-4a94-9f0e-3f1c5a2d1e11";
    expect(launchGiftId(id)).toBe(`launch_gift_${id}`);
  });

  it("writes the date a member reads", () => {
    expect(giftDay("2027-02-28T10:00:00.000Z")).toBe("February 28, 2027");
  });
});
