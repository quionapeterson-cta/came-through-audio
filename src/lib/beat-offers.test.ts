import { describe, expect, it } from "vitest";
import {
  MAX_OFFER_MESSAGE,
  MIN_OFFER_CENTS,
  canTransitionOffer,
  chargeOutcome,
  checkOffer,
  offerSettlement,
  offerStatusLabel,
  offeredTierPrice,
} from "./beat-offers";

const beat = {
  non_exclusive_price_cents: 1499,
  trackout_price_cents: 9900,
  exclusive_price_cents: 25000,
};

describe("beat offers", () => {
  it("prices each tier from its own column", () => {
    expect(offeredTierPrice(beat, "non_exclusive")).toBe(1499);
    expect(offeredTierPrice(beat, "limited_exclusive")).toBe(9900);
    expect(offeredTierPrice(beat, "exclusive")).toBe(25000);
    expect(
      offeredTierPrice({ ...beat, limited_non_exclusive_price_cents: 4900 }, "limited_non_exclusive"),
    ).toBe(4900);
  });

  it("treats an unpriced tier as not offered", () => {
    expect(offeredTierPrice({ ...beat, trackout_price_cents: 0 }, "limited_exclusive")).toBeNull();
    expect(
      checkOffer({
        beat: { ...beat, exclusive_price_cents: 0 },
        tier: "exclusive",
        amountCents: 5000,
      }),
    ).toEqual({
      ok: false,
      error: "That licence isn't offered on this beat.",
    });
  });

  it("refuses an offer under a dollar and accepts the floor", () => {
    expect(checkOffer({ beat, tier: "non_exclusive", amountCents: 99 }).ok).toBe(false);
    expect(checkOffer({ beat, tier: "non_exclusive", amountCents: MIN_OFFER_CENTS })).toEqual({
      ok: true,
      amountCents: 100,
      message: "",
    });
  });

  it("rounds to whole cents and trims the message", () => {
    expect(checkOffer({ beat, tier: "limited_exclusive", amountCents: 5000.6, message: "  hey  " })).toEqual(
      {
        ok: true,
        amountCents: 5001,
        message: "hey",
      },
    );
  });

  it("caps a long message", () => {
    const result = checkOffer({
      beat,
      tier: "exclusive",
      amountCents: 10000,
      message: "x".repeat(900),
    });
    expect(result.ok && result.message.length).toBe(MAX_OFFER_MESSAGE);
  });

  it("allows an offer to be answered once", () => {
    expect(canTransitionOffer("pending", "accepted")).toBe(true);
    expect(canTransitionOffer("pending", "declined")).toBe(true);
    expect(canTransitionOffer("pending", "withdrawn")).toBe(true);
    expect(canTransitionOffer("accepted", "pending")).toBe(false);
    expect(canTransitionOffer("declined", "accepted")).toBe(false);
  });

  it("labels a status for both sides", () => {
    expect(offerStatusLabel("pending")).toContain("producer");
    expect(offerStatusLabel("accepted")).toContain("payment");
  });

  it("only a succeeded charge says paid", () => {
    expect(offerSettlement("succeeded")).toBe("paid");
    expect(offerSettlement("authentication_required")).toBe("needs_payment");
    expect(offerSettlement("declined")).toBe("needs_payment");
    expect(offerSettlement("failed")).toBe("needs_payment");
    expect(offerSettlement("no_card")).toBe("needs_payment");
  });

  it("reads a Stripe failure as a buyer-visible outcome", () => {
    expect(chargeOutcome("authentication_required")).toBe("authentication_required");
    expect(chargeOutcome("card_declined")).toBe("declined");
    expect(chargeOutcome("expired_card")).toBe("declined");
    expect(chargeOutcome(undefined)).toBe("failed");
  });
});
