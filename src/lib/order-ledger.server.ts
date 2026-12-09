/**
 * The store's split of a cleared license sale (founder, 2026-12-09).
 *
 * The rules are in `beat-sales.ts`; this module reads a producer's store type and writes what happened to
 * `order_splits`. A row is written once per cleared checkout, after the payment webhook has marked the order paid, and a
 * refund or a chargeback writes its own negative row. Nothing here changes an order that was already settled, except to
 * park the beat once an exclusive tier clears.
 */
import type Stripe from "stripe";
import type { Db } from "./journal.server";
import { saleSplit, type PayoutMode } from "./beat-sales";
import { payoutState } from "./payouts";

export type ProducerStore = {
  producer_type: "label_signed" | "independent_subscriber";
  is_house_owner: boolean;
};

/**
 * A producer's store type. A producer with no row is an independent subscriber who lists under their own store: nothing
 * in the app can make an account label-signed, so a missing row is never read as one.
 */
export async function producerStore(db: Db, userId: string): Promise<ProducerStore> {
  const { data } = await db
    .from("producer_stores" as never)
    .select("producer_type, is_house_owner")
    .eq("user_id", userId)
    .maybeSingle();
  const row = data as ProducerStore | null;
  return {
    producer_type: row?.producer_type === "label_signed" ? "label_signed" : "independent_subscriber",
    is_house_owner: !!row?.is_house_owner,
  };
}

/**
 * How this beat's sale is routed. A house owner's beat goes to CTA's own account when it can charge, else through the
 * house owner's account; every other beat goes to the producer's Connect account.
 */
export async function beatSaleRouting(db: Db, producerId: string, tier: string, grossCents: number) {
  const { payoutAccount } = await import("./payouts.server");
  const owner = await producerStore(db, producerId);
  const account = await payoutAccount(db, producerId);
  let platformReady = false;
  if (owner.is_house_owner) {
    const { createStripeClient } = await import("./stripe.server");
    const { getPaymentsEnvironment } = await import("./payments-env");
    try {
      const stripe = createStripeClient(getPaymentsEnvironment());
      // The platform's own Connect account, named by `STRIPE_PLATFORM_ACCOUNT_ID`. Without it CTA cannot take a charge
      // on its own, so the house owner's account stands in and CTA keeps the whole amount as the fee.
      const accountId = process.env["STRIPE_PLATFORM_ACCOUNT_ID"];
      if (accountId) {
        const me = (await stripe.accounts.retrieve(accountId)) as Stripe.Account;
        platformReady = !!me.charges_enabled && !!me.details_submitted;
      }
    } catch {
      platformReady = false;
    }
  }
  const split = saleSplit({ grossCents, tier, owner, platformReady });
  return { owner, account, split };
}

/**
 * Writes the ledger row for one cleared order. When the order already has a non-adjustment row the write is skipped, so
 * a webhook retried by Stripe never doubles the ledger.
 */
export async function recordSplit(db: Db, input: {
  orderId: string;
  beatId: string;
  producerId: string;
  storeOwnerType: "cta_label" | "independent";
  licenseTier: string;
  gross: number;
  ctaCut: number;
  producerNet: number;
  payoutMode: PayoutMode;
  payoutReference?: string | null | undefined;
  stripeAccountId?: string | null | undefined;
  note?: string;
}): Promise<boolean> {
  const { data: seen } = await db
    .from("order_splits" as never)
    .select("id")
    .eq("order_id", input.orderId)
    .eq("is_adjustment", false)
    .limit(1);
  if (seen && (seen as unknown[]).length) return false;
  const { error } = await db.from("order_splits" as never).insert({
    order_id: input.orderId,
    beat_id: input.beatId,
    producer_id: input.producerId,
    store_owner_type: input.storeOwnerType,
    license_tier: input.licenseTier,
    kind: "license",
    gross_amount: input.gross,
    stripe_fee: 0,
    cta_cut: input.ctaCut,
    producer_net: input.producerNet,
    is_adjustment: false,
    payout_mode: input.payoutMode,
    payout_reference: input.payoutReference ?? null,
    stripe_account_id: input.stripeAccountId ?? null,
    note: input.note ?? "",
  } as never);
  if (error) console.error(`The split for order ${input.orderId} was not written:`, error);
  return !error;
}

/**
 * A refund or a chargeback writes its own row; the sale's row is never changed. The amounts are stored positive and the
 * row says it is an adjustment, so a ledger read subtracts it.
 */
export async function recordAdjustment(db: Db, input: {
  orderId: string;
  kind: "refund" | "chargeback";
  note?: string;
}) {
  const { data } = await db
    .from("order_splits" as never)
    .select("*")
    .eq("order_id", input.orderId)
    .eq("is_adjustment", false)
    .limit(1)
    .maybeSingle();
  const sale = data as
    | {
        beat_id: string | null;
        producer_id: string | null;
        store_owner_type: "cta_label" | "independent";
        license_tier: string | null;
        gross_amount: number;
        stripe_fee: number;
        cta_cut: number;
        producer_net: number;
        payout_mode: PayoutMode;
      }
    | null;
  if (!sale) return false;
  const { data: seen } = await db
    .from("order_splits" as never)
    .select("id")
    .eq("order_id", input.orderId)
    .eq("kind", input.kind)
    .limit(1);
  if (seen && (seen as unknown[]).length) return false;
  await db.from("order_splits" as never).insert({
    order_id: input.orderId,
    beat_id: sale.beat_id,
    producer_id: sale.producer_id,
    store_owner_type: sale.store_owner_type,
    license_tier: sale.license_tier,
    kind: input.kind,
    gross_amount: sale.gross_amount,
    stripe_fee: sale.stripe_fee,
    cta_cut: sale.cta_cut,
    producer_net: sale.producer_net,
    is_adjustment: true,
    payout_mode: sale.payout_mode,
    note: input.note ?? "",
  } as never);
  return true;
}

/**
 * The beat is off the store once an exclusive tier clears (founder, 2026-12-09): `is_exclusive_sold` is set, and a beat
 * still needed for sync keeps its own sync flag and nothing else.
 */
export async function parkExclusiveBeat(db: Db, beatId: string) {
  const { error } = await db
    .from("producer_beats")
    .update({ is_exclusive_sold: true, is_public: false } as never)
    .eq("id", beatId);
  if (error) console.error(`Beat ${beatId} sold exclusively but was not taken off the store:`, error);
}

/** A signed producer who has not finished Connect cannot sell a label beat (founder, 2026-12-09). */
export function canSellSigned(account: Parameters<typeof payoutState>[0]): boolean {
  return payoutState(account) === "ready";
}
