import { describe, expect, it } from "vitest";
import {
  PAYOUT_STATE,
  payoutDue,
  payoutState,
  payoutStatusLabel,
  platformFeeCents,
  producerShareCents,
} from "./payouts";

describe("producer payouts", () => {
  it("gives the producer the agreed amount less the recorded platform fee", () => {
    expect(producerShareCents(100_000, 1000)).toBe(90_000);
    expect(producerShareCents(29_900, 1000)).toBe(26_910);
    expect(platformFeeCents(100_000, 1000)).toBe(10_000);
    // A whole-cent split never leaves a stray fraction behind.
    expect(producerShareCents(1, 1000)).toBe(1);
    expect(producerShareCents(999, 1000)).toBe(899);
  });

  it("never invents a negative share or a fee above the payment", () => {
    expect(producerShareCents(-500, 1000)).toBe(0);
    expect(producerShareCents(5000, 20_000)).toBe(0);
    expect(producerShareCents(5000, -100)).toBe(5000);
    expect(platformFeeCents(5000, 20_000)).toBe(5000);
    expect(producerShareCents(Number.NaN, 1000)).toBe(0);
  });

  it("reads the connected account: missing, unfinished, ready, or paused by Stripe", () => {
    expect(payoutState(null)).toBe("not_connected");
    expect(payoutState({ details_submitted: false, payouts_enabled: false })).toBe("onboarding");
    expect(payoutState({ details_submitted: true, payouts_enabled: true })).toBe("ready");
    expect(payoutState({ details_submitted: true, payouts_enabled: false })).toBe("restricted");
    for (const state of ["not_connected", "onboarding", "ready", "restricted"] as const) {
      expect(PAYOUT_STATE[state].label.trim()).not.toBe("");
      expect(PAYOUT_STATE[state].note.trim()).not.toBe("");
    }
  });

  it("labels a payout row and only pays a row that has not been paid", () => {
    expect(payoutStatusLabel("unpaid")).toBe("Not earned yet");
    expect(payoutStatusLabel("pending")).toBe("Waiting for a payout account");
    expect(payoutStatusLabel("paid")).toBe("Paid out");
    expect(payoutStatusLabel("something-else")).toBe("something-else");
    expect(payoutDue({ payout_status: "pending" })).toBe(true);
    expect(payoutDue({ payout_status: "failed" })).toBe(true);
    expect(payoutDue({ payout_status: "paid" })).toBe(false);
  });
});
