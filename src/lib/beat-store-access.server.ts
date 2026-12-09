/**
 * The Beat Store access pass, read on the server (founder, 2026-12-08).
 *
 * A Free account can use the whole workspace, but listing a beat for sale needs a pass: a monthly or yearly
 * subscription, a lifetime purchase, or a staff seat. Payment state always comes from rows the payment webhook wrote —
 * never from the browser — so a pass cannot be forged. The rule itself is `hasBeatStoreEntitlement` in plans.ts.
 */
import type Stripe from "stripe";
import type { Db } from "./journal.server";
import type { StripeSubscriptionLike } from "./stripe-mapping";
import { BEAT_STORE_LIFETIME_KEY, hasBeatStoreEntitlement, isBeatStorePassKey } from "./plans";
import { getPaymentsEnvironment } from "./payments-env";
import type { StripeEnv } from "./stripe.server";

/** The staff seats that may list without paying (super admins, employees and department leads). */
const STAFF_ROLES = ["super_admin", "employee", "department_lead"] as const;

async function isStaff(db: Db, userId: string): Promise<boolean> {
  for (const role of STAFF_ROLES) {
    const { data, error } = await db.rpc("has_role" as never, {
      _user_id: userId,
      _role: role,
    } as never);
    if (!error && data === true) return true;
  }
  return false;
}

/**
 * Whether this account may list a beat for sale. Staff and super admins always may; everyone else needs an active
 * beat store subscription or the lifetime purchase. An unreadable database answers "no", so a broken read never hands
 * out a paid shelf.
 */
export async function hasBeatStoreAccess(
  db: Db,
  userId: string | null | undefined,
): Promise<boolean> {
  if (!userId) return false;
  if (await isStaff(db, userId)) return true;
  // Only the passes bought in the environment this build sells in (founder, 2026-12-09). A test-mode pass is not a live
  // pass, which is the same rule the database applies to a plan and a seat; without it a sandbox purchase opened a live
  // shelf.
  const env = getPaymentsEnvironment();
  const [subs, purchases] = await Promise.all([
    db
      .from("subscriptions")
      .select("price_id, status, current_period_end")
      .eq("user_id", userId)
      .eq("environment", env),
    db.from("purchases").select("price_ids").eq("user_id", userId).eq("environment", env),
  ]);
  if (subs.error || purchases.error) return false;
  return hasBeatStoreEntitlement({
    subscriptions: (subs.data ?? []) as {
      price_id: string | null;
      status: string;
      current_period_end: string | null;
    }[],
    purchases: (purchases.data ?? []) as { price_ids: string[] | null }[],
  });
}

const iso = (unix: number | null | undefined) =>
  unix ? new Date(unix * 1000).toISOString() : null;
const idOf = (v: string | { id: string } | null | undefined) =>
  typeof v === "string" ? v : (v?.id ?? null);

/**
 * A beat store subscription's own row. It is not a plan: it never maps to a tier and never replaces the member's plan,
 * it only says this account may list beats while it is paid. Returns false for every other subscription.
 */
export async function saveBeatStoreSubscription(
  db: Db,
  userId: string,
  sub: StripeSubscriptionLike,
  env: StripeEnv,
  deleted = false,
): Promise<boolean> {
  const item = sub.items.data.find((i) => isBeatStorePassKey(i.price.lookup_key ?? ""));
  if (!item) return false;
  const priceId = item.price.lookup_key!;
  const row = {
    user_id: userId,
    stripe_subscription_id: sub.id,
    stripe_customer_id: idOf(sub.customer),
    product_id: idOf(item.price.product) ?? priceId,
    price_id: priceId,
    status: deleted ? "canceled" : sub.status,
    current_period_start: iso(item.current_period_start ?? sub.current_period_start),
    current_period_end: deleted
      ? (iso(sub.ended_at) ?? new Date().toISOString())
      : iso(item.current_period_end ?? sub.current_period_end),
    cancel_at_period_end: !!sub.cancel_at_period_end || !!sub.cancel_at,
    environment: env,
    updated_at: new Date().toISOString(),
  };
  const { error } = await db
    .from("subscriptions")
    .upsert(row as never, { onConflict: "stripe_subscription_id" });
  if (error) throw error;
  return true;
}

/**
 * The lifetime pass's half of the webhook: one `purchases` row, keyed to its checkout session so a retried event can
 * never file it twice. A subscription session is left to the subscription event, and every other checkout returns false
 * so the plan, kit and contract paths keep handling their own sessions.
 */
export async function beatStoreCheckoutCompleted(
  session: Stripe.Checkout.Session,
  env: StripeEnv,
): Promise<boolean> {
  const md = session.metadata ?? {};
  if (md["kind"] !== "beat_store_pass") return false;
  // Monthly and yearly passes are subscriptions: `customer.subscription.created` writes their row.
  if (session.mode !== "payment") return true;
  if (session.payment_status !== "paid") return true;
  const userId = md["userId"];
  const priceId = md["priceId"] ?? "";
  if (!userId) {
    console.warn(`Beat store checkout ${session.id} carries no user id`);
    return true;
  }
  if (priceId !== BEAT_STORE_LIFETIME_KEY) {
    console.warn(`Beat store checkout ${session.id} has no lifetime price on it`);
    return true;
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as Db;
  const { error } = await db.from("purchases").upsert(
    {
      user_id: userId,
      stripe_session_id: session.id,
      kind: "beat_store_pass",
      price_ids: [priceId],
      details: { pass: priceId },
      environment: env,
    } as never,
    { onConflict: "stripe_session_id" },
  );
  if (error) throw error;
  return true;
}
