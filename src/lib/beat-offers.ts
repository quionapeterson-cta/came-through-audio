/**
 * Beat licence offers (founder, 2026-12-07): a buyer can name their own price for one licence instead of paying the
 * listed one, and the producer decides. The rules are here, pure and tested, so the server and the browser agree on what
 * an offer may be before anything reaches Stripe.
 *
 * An offer is never a sale. Only an accepted offer opens a checkout, and only a paid checkout delivers files.
 */
import type { ShopTier } from "./beat-sales";
import { tierPriceCents } from "./beat-sales";

/** The checkout refuses an amount under a dollar (`amount < 100`), so an offer may not start below the same floor. */
export const MIN_OFFER_CENTS = 100;
export const MAX_OFFER_MESSAGE = 500;

export type BeatOfferStatus = "pending" | "accepted" | "declined" | "withdrawn";

/** Only these moves exist: a pending offer is answered once, and an answered offer is never reopened. */
const TRANSITIONS: Record<BeatOfferStatus, readonly BeatOfferStatus[]> = {
  pending: ["accepted", "declined", "withdrawn"],
  accepted: [],
  declined: [],
  withdrawn: [],
};

export function canTransitionOffer(from: BeatOfferStatus, to: BeatOfferStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** The listed price of the tier the buyer wants, or null when the producer does not offer that licence at all. */
export function offeredTierPrice(
  beat: {
    non_exclusive_price_cents?: number | null;
    limited_non_exclusive_price_cents?: number | null;
    limited_exclusive_price_cents?: number | null;
    trackout_price_cents?: number | null;
    exclusive_price_cents?: number | null;
  },
  tier: ShopTier,
): number | null {
  const cents = tierPriceCents(beat, tier);
  return cents !== null && cents >= MIN_OFFER_CENTS ? cents : null;
}

export type OfferCheck =
  { ok: true; amountCents: number; message: string } | { ok: false; error: string };

/**
 * An offer has to name a licence the beat actually sells, at a whole-cent price of at least a dollar. The buyer's words
 * are trimmed and capped; no number here is a discount rule, because the producer alone decides what to accept.
 */
export function checkOffer(input: {
  tier: ShopTier;
  amountCents: number;
  message?: string | null;
  beat: {
    non_exclusive_price_cents?: number | null;
    limited_non_exclusive_price_cents?: number | null;
    limited_exclusive_price_cents?: number | null;
    trackout_price_cents?: number | null;
    exclusive_price_cents?: number | null;
  };
}): OfferCheck {
  const listed = offeredTierPrice(input.beat, input.tier);
  if (listed === null) return { ok: false, error: "That licence isn't offered on this beat." };
  const amountCents = Math.round(input.amountCents);
  if (!Number.isFinite(amountCents) || amountCents < MIN_OFFER_CENTS)
    return { ok: false, error: "Name an offer of at least $1." };
  const message = (input.message ?? "").trim().slice(0, MAX_OFFER_MESSAGE);
  return { ok: true, amountCents, message };
}

/**
 * What happens when a producer accepts an offer (founder, 2026-12-07). With a saved card the acceptance charges it
 * off-session; a card that needs the buyer present, or no card at all, falls back to sending the buyer a checkout link.
 * A successful charge is the only path that says paid — a decline, an authentication request or an API error never does.
 */
export type ChargeOutcome = "succeeded" | "authentication_required" | "declined" | "failed";
export type OfferSettlement = "paid" | "needs_payment";

export function offerSettlement(charge: ChargeOutcome | "no_card"): OfferSettlement {
  return charge === "succeeded" ? "paid" : "needs_payment";
}

/** Stripe's failure codes that mean "the buyer has to finish this", read into the four outcomes above. */
export function chargeOutcome(stripeCode: string | null | undefined): ChargeOutcome {
  if (!stripeCode) return "failed";
  if (stripeCode === "authentication_required") return "authentication_required";
  if (
    stripeCode === "card_declined" ||
    stripeCode === "expired_card" ||
    stripeCode === "incorrect_cvc"
  )
    return "declined";
  return "failed";
}

/** What the producer's list calls an offer, and what the buyer's list calls the same row. */
export function offerStatusLabel(status: BeatOfferStatus): string {
  if (status === "accepted") return "Accepted · waiting for payment";
  if (status === "declined") return "Declined";
  if (status === "withdrawn") return "Withdrawn";
  return "Waiting on the producer";
}
