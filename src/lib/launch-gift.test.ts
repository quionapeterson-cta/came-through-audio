import { describe, expect, it } from "vitest";
import {
  giftDay,
  launchGiftEnd,
  launchGiftId,
  LAUNCH_GIFT_MONTHS,
  LAUNCH_GIFT_PLAN,
  LAUNCH_GIFT_PRICE_ID,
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

  it("links one gift row to one signer", () => {
    const id = "7b0c1c5e-2a43-4a94-9f0e-3f1c5a2d1e11";
    expect(launchGiftId(id)).toBe(`launch_gift_${id}`);
  });

  it("writes the date a member reads", () => {
    expect(giftDay("2027-02-28T10:00:00.000Z")).toBe("February 28, 2027");
  });
});
