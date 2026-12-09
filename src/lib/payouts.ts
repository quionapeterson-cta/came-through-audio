/**
 * Producer payouts, the rules (founder, 2026-12-07).
 *
 * The deal room and the beat store take the money on the platform and pay the producer their share from it. This module
 * holds the arithmetic and the words, so the UI, the server functions and the webhook cannot disagree about them; the
 * Stripe calls live in `payouts.server.ts`.
 *
 * The platform fee is the row's own `platform_fee_bps`: a producer deal records 10%, and a beat order records
 * `BEAT_PLATFORM_FEE_BPS`, which is 0% because a beat sale is a direct charge on the producer's own account. The
 * producer's share is what is left of the agreed amount after that fee.
 */

export type PayoutState = "not_connected" | "onboarding" | "ready" | "restricted";

export const PAYOUT_STATE: Record<PayoutState, { label: string; note: string }> = {
  not_connected: {
    label: "Payouts not set up",
    note: "Connect a bank account with Stripe and the money owed to you is paid straight into it.",
  },
  onboarding: {
    label: "Payout setup unfinished",
    note: "Stripe still needs a few details before it can send money to your bank.",
  },
  ready: {
    label: "Payouts ready",
    note: "Your share is transferred to your bank account as soon as the work is approved.",
  },
  restricted: {
    label: "Payouts paused by Stripe",
    note: "Stripe has paused transfers on this account. Finish the request in your Stripe dashboard, or contact support.",
  },
};

/** The producer's share of a gross amount, in cents, after the platform fee. */
export function producerShareCents(grossCents: number, feeBps: number): number {
  const gross = Math.max(0, Math.round(Number.isFinite(grossCents) ? grossCents : 0));
  const bps = Math.min(10_000, Math.max(0, Math.round(Number.isFinite(feeBps) ? feeBps : 0)));
  return Math.max(0, Math.round((gross * (10_000 - bps)) / 10_000));
}

/** What is left for the platform, for a deal or order row. */
export function platformFeeCents(grossCents: number, feeBps: number): number {
  return Math.max(0, Math.round(grossCents)) - producerShareCents(grossCents, feeBps);
}

/**
 * The connected account's state. A missing account is not connected; an account that has not submitted its details is
 * still onboarding; one Stripe has paused is restricted, whatever it asked for before.
 */
export function payoutState(
  account: { details_submitted: boolean; payouts_enabled: boolean } | null | undefined,
): PayoutState {
  if (!account) return "not_connected";
  if (!account.details_submitted) return "onboarding";
  return account.payouts_enabled ? "ready" : "restricted";
}

/** Labels for the payout row on a deal or an order. */
export const PAYOUT_STATUS_LABEL = {
  unpaid: "Not earned yet",
  pending: "Waiting for a payout account",
  paid: "Paid out",
  failed: "Payout failed",
} as const;
export type PayoutStatus = keyof typeof PAYOUT_STATUS_LABEL;

export function payoutStatusLabel(status: string): string {
  return PAYOUT_STATUS_LABEL[status as PayoutStatus] ?? status;
}

/** A payout can only be sent once the work is approved and the row has not already been paid. */
export function payoutDue(row: { payout_status?: string | null }): boolean {
  return row.payout_status !== "paid";
}
