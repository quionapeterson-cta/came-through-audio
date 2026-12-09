/**
 * Producer payouts through Stripe Connect (founder, 2026-12-07).
 *
 * A producer connects a Stripe Express account once (`startPayoutOnboarding`). When a deal is approved or a beat order is
 * paid, their share is transferred to that account (`releaseDealPayout` / `releaseOrderPayout`). The transfer is keyed to
 * the row that earned it, so a retried approval, a Stripe redelivery or a second click can never pay twice.
 *
 * Money is never moved without a connected, payout-enabled account: until then the row says `pending`, which is the
 * honest state — the work is done and the producer is owed the money, and it moves the moment the account is ready.
 */
import type Stripe from "stripe";
import type { Db } from "./journal.server";
import type { BeatOrder, ProducerDeal } from "./journal-types";
import { BEAT_PLATFORM_FEE_BPS } from "./journal";
import { payoutState, producerShareCents, type PayoutState } from "./payouts";

export type PayoutAccountRow = {
  user_id: string;
  stripe_account_id: string;
  details_submitted: boolean;
  payouts_enabled: boolean;
  charges_enabled: boolean;
  country: string;
  created_at: string;
  updated_at: string;
};

export type PayoutSummary = {
  state: PayoutState;
  detailsSubmitted: boolean;
  payoutsEnabled: boolean;
  /** Earned and waiting for a connected account, in cents. */
  pendingCents: number;
  /** Already transferred, in cents. */
  paidCents: number;
};

async function stripeClient(): Promise<Stripe> {
  const [{ createStripeClient }, { getPaymentsEnvironment }] = await Promise.all([
    import("@/lib/stripe.server"),
    import("@/lib/payments-env"),
  ]);
  return createStripeClient(getPaymentsEnvironment());
}

export async function payoutAccount(db: Db, userId: string): Promise<PayoutAccountRow | null> {
  const { data } = await db
    .from("producer_payout_accounts")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return (data as PayoutAccountRow | null) ?? null;
}

/**
 * A producer's payout state plus what is owed and what has been sent. The two sums are read from the rows themselves, so
 * a transfer that has not happened yet is never counted as paid.
 */
export async function payoutStatus(db: Db, userId: string): Promise<PayoutSummary> {
  const account = await payoutAccount(db, userId);
  const [deals, orders] = await Promise.all([
    db
      .from("producer_deals")
      .select("current_offer_cents, platform_fee_bps, payout_status, paid_out_at")
      .eq("producer_id", userId)
      .eq("status", "completed"),
    db
      .from("beat_orders")
      .select("amount_cents, platform_fee_bps, payout_status, paid_out_at")
      .eq("producer_id", userId)
      .not("paid_at", "is", null),
  ]);
  // A project that has not been through 20261207130000 yet answers an unknown column with an error: the card then shows
  // the connected-account state and no totals, instead of failing the whole journal.
  if (deals.error || orders.error)
    return {
      state: payoutState(account),
      detailsSubmitted: !!account?.details_submitted,
      payoutsEnabled: !!account?.payouts_enabled,
      pendingCents: 0,
      paidCents: 0,
    };
  let pendingCents = 0;
  let paidCents = 0;
  for (const row of (deals.data ?? []) as {
    current_offer_cents: number;
    platform_fee_bps: number;
    payout_status: string | null;
  }[]) {
    const share = producerShareCents(row.current_offer_cents, row.platform_fee_bps);
    if (row.payout_status === "paid") paidCents += share;
    else pendingCents += share;
  }
  for (const row of (orders.data ?? []) as {
    amount_cents: number;
    platform_fee_bps: number | null;
    payout_status: string | null;
  }[]) {
    const share = producerShareCents(
      row.amount_cents,
      row.platform_fee_bps ?? BEAT_PLATFORM_FEE_BPS,
    );
    if (row.payout_status === "paid") paidCents += share;
    else pendingCents += share;
  }
  return {
    state: payoutState(account),
    detailsSubmitted: !!account?.details_submitted,
    payoutsEnabled: !!account?.payouts_enabled,
    pendingCents,
    paidCents,
  };
}

/** Creates the Express account on first use; a second request finds the row the first one wrote. */
async function ensurePayoutAccount(
  db: Db,
  userId: string,
  email: string,
): Promise<PayoutAccountRow> {
  const existing = await payoutAccount(db, userId);
  if (existing) return existing;
  const stripe = await stripeClient();
  const account = await stripe.accounts.create({
    type: "express",
    email,
    country: "US",
    // A beat sale is a direct charge on this account (founder, 2026-12-08), so it needs card payments as well as
    // transfers. Asking for both at creation is what lets Stripe collect the right details in one onboarding.
    capabilities: { transfers: { requested: true }, card_payments: { requested: true } },
    metadata: { userId, kind: "journal_producer" },
  });
  const { data, error } = await db
    .from("producer_payout_accounts")
    .insert({ user_id: userId, stripe_account_id: account.id })
    .select("*")
    .single();
  if (!error && data) return data as PayoutAccountRow;
  // A double click can create two accounts at the provider; the first row wins and the extra one is never linked.
  const raced = await payoutAccount(db, userId);
  if (raced) return raced;
  throw new Error("Couldn't start the payout setup. Try again.");
}

/** A one-time Stripe link where the producer gives their bank and identity details. */
export async function startPayoutOnboarding(
  db: Db,
  userId: string,
  email: string,
  origin: string,
): Promise<{ url: string }> {
  const account = await ensurePayoutAccount(db, userId, email);
  const stripe = await stripeClient();
  const link = await stripe.accountLinks.create({
    account: account.stripe_account_id,
    refresh_url: `${origin}/workspace?tab=journal&journal=deals&payout=refresh`,
    return_url: `${origin}/workspace?tab=journal&journal=deals&payout=return`,
    type: "account_onboarding",
  });
  if (!link.url) throw new Error("Stripe didn't return a setup link.");
  return { url: link.url };
}

/** Re-reads the account from Stripe after the producer comes back from onboarding. */
export async function syncPayoutAccount(db: Db, userId: string): Promise<PayoutSummary> {
  const account = await payoutAccount(db, userId);
  if (!account) return payoutStatus(db, userId);
  const stripe = await stripeClient();
  const fresh = await stripe.accounts.retrieve(account.stripe_account_id);
  await applyAccountFlags(db, fresh);
  return payoutStatus(db, userId);
}

/** The same update from the `account.updated` webhook, when a producer changes their bank or Stripe reviews them. */
export async function syncPayoutAccountFromStripe(
  db: Db,
  account: Stripe.Account,
): Promise<boolean> {
  const { data, error } = await db
    .from("producer_payout_accounts")
    .select("user_id")
    .eq("stripe_account_id", account.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return false;
  await applyAccountFlags(db, account);
  return true;
}

async function applyAccountFlags(db: Db, account: Stripe.Account): Promise<void> {
  await db
    .from("producer_payout_accounts")
    .update({
      details_submitted: !!account.details_submitted,
      payouts_enabled: !!account.payouts_enabled,
      charges_enabled: !!account.charges_enabled,
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_account_id", account.id);
}

type ReleaseResult = "paid" | "waiting" | "nothing" | "failed";

async function markPayout(
  db: Db,
  table: "producer_deals" | "beat_orders",
  id: string,
  patch: {
    payout_status: "pending" | "paid" | "failed";
    stripe_transfer_id?: string | null;
    paid_out_at?: string | null;
    payout_error?: string | null;
  },
) {
  await db.from(table).update(patch).eq("id", id);
}

/**
 * Moves a completed deal's producer share. Called when the songwriter approves the stems, from the webhook when a
 * retried event lands, and from the producer's own "try the payout again" button. One transfer per deal.
 */
export async function releaseDealPayout(db: Db, dealId: string): Promise<ReleaseResult> {
  const { data } = await db.from("producer_deals").select("*").eq("id", dealId).maybeSingle();
  const deal = data as ProducerDeal | null;
  if (!deal) return "nothing";
  if (deal.status !== "completed") return "nothing";
  if (deal.payout_status === "paid") return "paid";
  if (!deal.producer_id) {
    await markPayout(db, "producer_deals", deal.id, {
      payout_status: "pending",
      payout_error: "No producer account is linked to this deal yet.",
    });
    return "waiting";
  }
  const share = producerShareCents(deal.current_offer_cents, deal.platform_fee_bps);
  if (share <= 0) {
    await markPayout(db, "producer_deals", deal.id, {
      payout_status: "paid",
      paid_out_at: new Date().toISOString(),
      payout_error: null,
    });
    return "paid";
  }
  const account = await payoutAccount(db, deal.producer_id);
  if (payoutState(account) !== "ready") {
    await markPayout(db, "producer_deals", deal.id, {
      payout_status: "pending",
      payout_error: null,
    });
    return "waiting";
  }
  try {
    const stripe = await stripeClient();
    const transfer = await stripe.transfers.create(
      {
        amount: share,
        currency: "usd",
        destination: account!.stripe_account_id,
        transfer_group: `journal_deal_${deal.id}`,
        metadata: {
          kind: "journal_deal",
          dealId: deal.id,
          producerId: deal.producer_id,
        },
      },
      { idempotencyKey: `journal-deal-payout-${deal.id}` },
    );
    await markPayout(db, "producer_deals", deal.id, {
      payout_status: "paid",
      stripe_transfer_id: transfer.id,
      paid_out_at: new Date().toISOString(),
      payout_error: null,
    });
    return "paid";
  } catch (error) {
    const message = error instanceof Error ? error.message : "Stripe refused the transfer.";
    console.error(`Producer payout for deal ${deal.id} failed:`, error);
    // A deployment without Stripe keys is not a failed payout, it is a payout that cannot be sent yet. It stays could-be
    // paid, so nothing reads as "we lost your money" and the next attempt after the keys are set sends it.
    const notConfigured = /is not configured$/.test(message);
    await markPayout(db, "producer_deals", deal.id, {
      payout_status: notConfigured ? "pending" : "failed",
      payout_error: message.slice(0, 300),
    });
    return notConfigured ? "waiting" : "failed";
  }
}

/**
 * A beat order paid straight into the producer's connected account (founder, 2026-12-08). The label takes 0%, so there
 * is no transfer to make: the money is already the producer's, and the row says `paid` with no transfer id because none
 * happened. `payoutStatus` reads the order's own share, so the shelf still counts what the producer earned.
 */
export async function markDirectOrderPaid(db: Db, orderId: string): Promise<void> {
  await markPayout(db, "beat_orders", orderId, {
    payout_status: "paid",
    paid_out_at: new Date().toISOString(),
    payout_error: null,
  });
}

/** The same for a paid beat order: the producer's share of the license, once the buyer's payment is recorded. */
export async function releaseOrderPayout(db: Db, orderId: string): Promise<ReleaseResult> {
  const { data } = await db.from("beat_orders").select("*").eq("id", orderId).maybeSingle();
  const order = data as BeatOrder | null;
  if (!order) return "nothing";
  if (!order.paid_at) return "nothing";
  if (order.payout_status === "paid") return "paid";
  const share = producerShareCents(
    order.amount_cents,
    order.platform_fee_bps ?? BEAT_PLATFORM_FEE_BPS,
  );
  if (share <= 0) {
    await markPayout(db, "beat_orders", order.id, {
      payout_status: "paid",
      paid_out_at: new Date().toISOString(),
      payout_error: null,
    });
    return "paid";
  }
  const account = await payoutAccount(db, order.producer_id);
  if (payoutState(account) !== "ready") {
    await markPayout(db, "beat_orders", order.id, {
      payout_status: "pending",
      payout_error: null,
    });
    return "waiting";
  }
  try {
    const stripe = await stripeClient();
    const transfer = await stripe.transfers.create(
      {
        amount: share,
        currency: "usd",
        destination: account!.stripe_account_id,
        transfer_group: `beat_order_${order.id}`,
        metadata: { kind: "beat_order", orderId: order.id, producerId: order.producer_id },
      },
      { idempotencyKey: `beat-order-payout-${order.id}` },
    );
    await markPayout(db, "beat_orders", order.id, {
      payout_status: "paid",
      stripe_transfer_id: transfer.id,
      paid_out_at: new Date().toISOString(),
      payout_error: null,
    });
    return "paid";
  } catch (error) {
    const message = error instanceof Error ? error.message : "Stripe refused the transfer.";
    console.error(`Producer payout for beat order ${order.id} failed:`, error);
    const notConfigured = /is not configured$/.test(message);
    await markPayout(db, "beat_orders", order.id, {
      payout_status: notConfigured ? "pending" : "failed",
      payout_error: message.slice(0, 300),
    });
    return notConfigured ? "waiting" : "failed";
  }
}
