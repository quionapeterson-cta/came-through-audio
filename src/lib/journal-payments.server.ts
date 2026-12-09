/**
 * The journal's side of the payment webhook (founder, 2026-12-07).
 *
 * A hosted checkout only tells this app that money arrived when the buyer comes back. If they pay and close the tab, the
 * deal sat "awaiting payment" and the beat order was never marked paid. Stripe sends `checkout.session.completed` to the
 * webhook whatever the browser did, so the same two writes happen here, keyed by the session's metadata and idempotent.
 *
 * Returns false for every other checkout, so the plan, kit and contract paths keep handling their own sessions exactly
 * as before.
 */
import type Stripe from "stripe";
import type { Db } from "./journal.server";

/**
 * The setup session's webhook half: Stripe has attached a card to the buyer's customer, so record its display details.
 * A failure must not fail the whole webhook (other checkouts ride the same event) — it is logged and the buyer can try
 * again from the offer form.
 */
async function saveCardFromSetupSession(session: Stripe.Checkout.Session) {
  try {
    const setupIntentId =
      typeof session.setup_intent === "string"
        ? session.setup_intent
        : (session.setup_intent?.id ?? "");
    const customerId =
      typeof session.customer === "string" ? session.customer : (session.customer?.id ?? "");
    if (!setupIntentId || !customerId) return;
    const [{ createStripeClient }, { getPaymentsEnvironment }, { saveBuyerCardMethod }] =
      await Promise.all([
        import("@/lib/stripe.server"),
        import("@/lib/payments-env"),
        import("./journal.server"),
      ]);
    const stripe = createStripeClient(getPaymentsEnvironment());
    const intent = await stripe.setupIntents.retrieve(setupIntentId);
    const paymentMethodId =
      typeof intent.payment_method === "string"
        ? intent.payment_method
        : (intent.payment_method?.id ?? "");
    if (!paymentMethodId) return;
    const method = await stripe.paymentMethods.retrieve(paymentMethodId);
    const card = method.card;
    if (!card) return;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await saveBuyerCardMethod(
      supabaseAdmin as unknown as Db,
      customerId,
      paymentMethodId,
      card.brand,
      card.last4,
    );
  } catch (error) {
    console.error("Saving the card from a setup session failed", error);
  }
}

export async function journalCheckoutCompleted(session: Stripe.Checkout.Session): Promise<boolean> {
  // A card-on-file session (founder, 2026-12-07): the buyer saved a card before making a beat offer. Nothing is charged
  // here; the setup intent's payment method is stored so an accepted offer can be charged later.
  if (session.mode === "setup") {
    await saveCardFromSetupSession(session);
    return true;
  }

  const kind = session.metadata?.["kind"];
  if (kind !== "journal_deal" && kind !== "beat_order") return false;

  // A delayed payment method completes unpaid and clears on async_payment_succeeded: the room waits for the money.
  if (session.payment_status !== "paid") return true;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as Db;
  const { recordDealFunded, recordOrderPaid } = await import("./journal.server");
  const intent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? "");

  if (kind === "journal_deal") {
    const dealId = session.metadata?.["dealId"];
    if (!dealId) {
      console.warn(`Journal checkout ${session.id} carries no deal id`);
      return true;
    }
    await recordDealFunded(db, dealId, intent, session.id);
    return true;
  }

  const orderId = session.metadata?.["orderId"];
  if (!orderId) {
    console.warn(`Beat checkout ${session.id} carries no order id`);
    return true;
  }
  await recordOrderPaid(db, orderId, intent, session.id);
  // A beat sale is a direct charge on the producer's connected account (founder, 2026-12-08): the money is already the
  // producer's and Came Through Audio takes 0%, so there is no second transfer to make. The order is simply marked paid,
  // which is also what unlocks the buyer's downloads (recordOrderPaid issued them with the licence email above).
  try {
    const { markDirectOrderPaid } = await import("./payouts.server");
    await markDirectOrderPaid(db, orderId);
  } catch (error) {
    console.error(`Beat order ${orderId} was paid but its order wasn't marked paid:`, error);
  }
  return true;
}
