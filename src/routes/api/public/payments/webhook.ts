import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import {
  createStripeClient,
  MissingWebhookSecretError,
  verifyWebhook,
  type StripeEnv,
} from "@/lib/stripe.server";
import { purchaseRow, subscriptionRow, type StripeSubscriptionLike } from "@/lib/stripe-mapping";
import { PRICE_TIER, SEAT_MAX, SEAT_TIER, isBeatStorePassKey } from "@/lib/plans";
import { BRANDING_LOOKUP_KEY } from "@/lib/brand-kit";
import { isBrandingSubscription, kitYearRow } from "@/lib/branding-subscription";
import { purchaseKind } from "@/lib/purchase-receipt";
import { earlyRenewalTarget, VAULT_LOOKUP_KEY } from "@/lib/retention";
import {
  isVaultSubscription,
  vaultCollectionGaveUp,
  vaultMonthKey,
  vaultMonthRow,
} from "@/lib/vault-subscription";
import { sendPurchaseReceipt } from "@/lib/purchase-emails.server";
import { sendSeatHandoffEmails } from "@/lib/seat-handoff.server";
import { supabaseServiceKey } from "@/integrations/supabase/service-key.server";

let _sb: ReturnType<typeof createClient> | null = null;
function db() {
  if (!_sb)
    _sb = createClient(process.env["SUPABASE_URL"]!, supabaseServiceKey()!);
  return _sb;
}

/** The member's own address, for a confirmation when the session didn't carry one. */
async function userEmail(userId: string | undefined): Promise<string | null> {
  if (!userId) return null;
  const { data } = await db().auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

/**
 * One confirmation per checkout, keyed to its session so a retried event can't send it twice. Never fails the event:
 * the purchase is already recorded by the time this runs, and the email is a courtesy.
 */
async function sendReceipt(session: Stripe.Checkout.Session, env: StripeEnv) {
  try {
    // A delayed payment method completes unpaid and clears on async_payment_succeeded: the receipt waits for the money.
    if (session.mode === "payment" && session.payment_status !== "paid") return;
    const md = session.metadata ?? {};
    const kind = md["kind"] || (session.mode === "subscription" ? "plan" : "");
    if (!purchaseKind(kind))
      return console.warn(`Checkout ${session.id} has no purchase kind to confirm`);
    const email = session.customer_details?.email || (await userEmail(md["userId"]));
    if (!email) return console.warn(`Checkout ${session.id} has no email to confirm`);
    const res = await sendPurchaseReceipt({
      sessionId: session.id,
      email,
      kind,
      priceIds: (md["priceIds"] ?? "").split(",").filter(Boolean),
      amount: session.amount_total ?? null,
      currency: session.currency ?? null,
      managed: md["managed_payments"] === "true",
      // Renew now: the session carries the renewal it paid for, so the confirmation names the date the plan now
      // renews on rather than leaving the member to guess (founder, 2026-11-08).
      renewsOn:
        kind === "renew" && md["renews"] ? earlyRenewalTarget(md["renews"]).toISOString() : null,
      // A pause's confirmation carries the monthly schedule, so it never claims a lump sum was taken. There is no end
      // date: it runs until the member resumes (founder, 2026-11-21).
      pauseStarts: kind === "vault" ? (md["pauseStarts"] ?? null) : null,
    });
    if (!res.sent)
      console.warn(`Purchase confirmation for ${session.id} (${env}) not sent: ${res.reason}`);
  } catch (e) {
    console.error(`Purchase confirmation for ${session.id} failed:`, e);
  }
}

/** Writes the subscription's current state. Fetched fresh from Stripe so out-of-order events can't roll it back. */
async function syncSubscription(env: StripeEnv, subscriptionId: string) {
  const sub = await createStripeClient(env).subscriptions.retrieve(subscriptionId);
  await saveSubscription(sub as unknown as StripeSubscriptionLike, env);
}

/**
 * An add-on artist seat is a subscription too, but it is never a plan: it is filed on artist_seats, so the owner's own
 * tier can't move and the invited artist's seat can live or die on its own (founder, 2026-11-04).
 */
async function saveSeatSubscription(sub: StripeSubscriptionLike, env: StripeEnv, deleted: boolean) {
  const end = sub.items.data[0]?.current_period_end ?? sub.current_period_end;
  const periodEnd = end ? new Date(end * 1000).toISOString() : null;
  const ownerId = sub.metadata?.["userId"] ?? null;
  // One row per artist bought, so each artist gets their own invite, name, acceptance and catalog, and cancelling one
  // seat never touches the others. The tier comes from the line that paid for that artist, because one purchase can
  // mix tiers (founder, 2026-11-04).
  const bought: string[] = [];
  for (const item of sub.items.data) {
    const tier = SEAT_TIER[item.price.lookup_key ?? ""];
    if (!tier) continue;
    const count = Math.max(0, Math.min(SEAT_MAX, item.quantity ?? 1));
    for (let i = 0; i < count; i++) bought.push(tier);
  }
  const { data: found, error: readErr } = await db()
    .from("artist_seats")
    .select("id, seat_index, member_user_id, invite_email, status")
    .eq("stripe_subscription_id", sub.id)
    .order("seat_index", { ascending: true });
  if (readErr) throw readErr;
  const rows = (found ?? []) as {
    id: string;
    seat_index: number | null;
    member_user_id: string | null;
    invite_email: string | null;
    status: string;
  }[];
  if (!rows.length && !ownerId)
    return console.warn(`Seat subscription ${sub.id} has no owner to credit`);

  const seatStatus = (seat?: (typeof rows)[number]) =>
    seat?.status === "handed_off"
      ? // The artist pays for their own plan now; nothing the old seat subscription does can reopen the owner's access.
        "handed_off"
      : seat?.status === "ended"
        ? // An ended seat is finished. Buying seats again must never revive it, or the owner's access to that artist's
          // catalog would reopen without the artist ever accepting a new seat (2026-11-08).
          "ended"
        : deleted
          ? // Cancelled keeps the seat until the paid period ends; an unclaimed seat simply ends.
            seat?.member_user_id || seat?.invite_email
            ? "canceled"
            : "ended"
          : seat?.status && ["invited", "active", "unclaimed"].includes(seat.status)
            ? seat.status
            : seat?.member_user_id
              ? "active"
              : seat?.invite_email
                ? "invited"
                : "unclaimed";

  // A handed-off seat is the artist's own plan now, and an ended seat is finished. Neither takes one of this
  // subscription's paid places any more, and neither is ever written to again: the rest stay in order, so a handoff or
  // a seat ending can never shift the paid units onto the wrong artist (2026-11-08).
  const live = rows.filter((r) => r.status !== "handed_off" && r.status !== "ended");
  for (let i = 0; i < bought.length; i++) {
    const seat = live[i];
    const patch = {
      tier: bought[i]!,
      environment: env,
      current_period_end: periodEnd,
      status: seatStatus(seat),
      seat_index: i,
      updated_at: new Date().toISOString(),
    };
    if (seat) {
      const { error } = await db()
        .from("artist_seats")
        .update(patch as never)
        .eq("id", seat.id);
      if (error) throw error;
    } else {
      const { error } = await db()
        .from("artist_seats")
        .insert({
          ...patch,
          owner_id: ownerId,
          stripe_subscription_id: sub.id,
          seat_index: i,
        } as never);
      if (error) throw error;
    }
  }
  // Bought fewer than before: the seats past the paid count end. An artist who already accepted keeps theirs until the
  // paid period ends, so they never lose their catalog mid-year.
  for (const seat of live.slice(bought.length)) {
    const { error } = await db()
      .from("artist_seats")
      .update({
        status: seat.member_user_id ? "canceled" : "ended",
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id", seat.id);
    if (error) throw error;
  }
}

/**
 * The artist's own plan replaced the seat (founder, 2026-11-08). The seat becomes handed_off: the owner's access to that
 * artist's catalog ends here, and the owner's seat subscription is set to stop at the period already paid for. Nothing
 * is refunded or credited, and nothing is charged twice.
 */
async function completeSeatHandoff(
  env: StripeEnv,
  sub: StripeSubscriptionLike,
  seatId: string,
  userId: string,
) {
  const { data, error } = await db()
    .from("artist_seats")
    .select(
      "id, owner_id, artist_name, tier, status, member_user_id, stripe_subscription_id, current_period_end",
    )
    .eq("id", seatId)
    .maybeSingle();
  if (error) throw error;
  const seat = data as {
    id: string;
    owner_id: string;
    artist_name: string;
    tier: string;
    status: string;
    member_user_id: string | null;
    stripe_subscription_id: string | null;
    current_period_end: string | null;
  } | null;
  if (!seat) return console.warn(`Seat handoff ${sub.id}: seat ${seatId} was not found`);
  if (seat.member_user_id && seat.member_user_id !== userId) {
    return console.warn(`Seat handoff ${sub.id}: seat ${seatId} belongs to another artist`);
  }
  const periodEnd =
    seat.current_period_end ??
    (sub.items.data[0]?.current_period_end
      ? new Date(sub.items.data[0].current_period_end * 1000).toISOString()
      : null);
  // Two Stripe events for the same handoff can arrive at once. Only the update that actually moves the row does the
  // billing change and the emails, so a retry can never take a second seat off the bill or send twice.
  const { data: marked, error: seatErr } = await db()
    .from("artist_seats")
    .update({
      status: "handed_off",
      handed_off_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as never)
    .eq("id", seat.id)
    .neq("status", "handed_off")
    .select("id");
  if (seatErr) throw seatErr;
  if (!marked?.length) return;

  // The owner already paid for this period. Take this one seat out of what renews — never a refund or a credit for the
  // time paid for — and never cancel their other artists: one subscription can carry several seats (founder, 2026-11-08).
  if (seat.stripe_subscription_id && seat.stripe_subscription_id !== sub.id) {
    try {
      const stripe = createStripeClient(env);
      const ownerSub = await stripe.subscriptions.retrieve(seat.stripe_subscription_id);
      const items = ownerSub.items.data;
      const line = items.find((i) => SEAT_TIER[i.price.lookup_key ?? ""] === seat.tier);
      const units = items.reduce((n, i) => n + (i.quantity ?? 1), 0);
      if (!line) {
        console.warn(`Seat ${seat.id}: no ${seat.tier} line on ${ownerSub.id} to stop`);
      } else if (units <= 1) {
        await stripe.subscriptions.update(ownerSub.id, { cancel_at_period_end: true });
      } else {
        const quantity = line.quantity ?? 1;
        await stripe.subscriptions.update(ownerSub.id, {
          items:
            quantity <= 1
              ? [{ id: line.id, deleted: true }]
              : [{ id: line.id, quantity: quantity - 1 }],
          proration_behavior: "none",
        });
      }
    } catch (e) {
      console.error(`Seat ${seat.id}: the owner's seat could not be taken off the renewal`, e);
    }
  }
  try {
    await sendSeatHandoffEmails({
      artistEmail: await userEmail(userId),
      ownerEmail: await userEmail(seat.owner_id),
      artistName: seat.artist_name,
      tier: seat.tier,
      periodEnd,
    });
  } catch (e) {
    console.error(`Seat ${seat.id}: handoff emails failed`, e);
  }
}

/** The payment intent behind an invoice, in whichever shape this Stripe API version reports it. */
function invoicePaymentIntent(invoice: unknown): string | null {
  const i = invoice as {
    payment_intent?: string | { id: string } | null;
    payments?: {
      data?: { payment?: { payment_intent?: string | { id: string } | null } | null }[];
    } | null;
  } | null;
  const value = i?.payment_intent ?? i?.payments?.data?.[0]?.payment?.payment_intent;
  return typeof value === "string" ? value : (value?.id ?? null);
}

/**
 * The pause's monthly Vault subscription (founder, 2026-11-20, open-ended since 2026-11-21). It is never a plan: it
 * writes no `subscriptions` row and sends no plan email, it only starts the pause it was bought for and keeps billing
 * $1.99 a month until the member resumes, which cancels it.
 */
async function saveVaultSubscription(
  sub: StripeSubscriptionLike,
  env: StripeEnv,
  deleted: boolean,
): Promise<boolean> {
  if (!isVaultSubscription(sub, VAULT_LOOKUP_KEY)) return false;
  const { subscriptionId, starts, userId } = {
    subscriptionId: sub.id,
    starts: sub.metadata?.["pauseStarts"],
    userId: sub.metadata?.["userId"],
  };
  const { admin, closeVaultPause, startVaultPause } = await import("@/lib/retention.server");
  const db = await admin();
  // Cancelled from Stripe (a refund, a failed month, or a resume): the pause is closed, and the daily pass agrees.
  if (deleted) {
    await closeVaultPause(db, subscriptionId, new Date().toISOString());
    return true;
  }
  if (!userId || !starts) {
    console.warn(
      `Vault subscription ${subscriptionId} has no pause start on it, so no pause was started.`,
    );
    return true;
  }
  await startVaultPause(db, { user_id: userId, subscriptionId, starts }, env);
  return true;
}

/** The pause's subscription, or null when this id belongs to a plan, a seat or a kit. */
async function vaultSub(
  env: StripeEnv,
  subscriptionId: string,
): Promise<StripeSubscriptionLike | null> {
  const sub = (await createStripeClient(env).subscriptions.retrieve(
    subscriptionId,
  )) as unknown as StripeSubscriptionLike;
  return isVaultSubscription(sub, VAULT_LOOKUP_KEY) ? sub : null;
}

/** The end of the month an invoice paid for: the line's period in newer API versions, the invoice's own otherwise. */
function invoicePeriodEnd(invoice: Stripe.Invoice): number | null {
  const i = invoice as unknown as {
    period_end?: number | null;
    lines?: { data?: { period?: { end?: number | null } | null }[] } | null;
  };
  return i.lines?.data?.[0]?.period?.end ?? i.period_end ?? null;
}

/**
 * One paid month of a pause is one `purchases` row, keyed to its invoice: the Billing Console can then refund a single
 * month, and a $0 trial invoice writes nothing. Returns true when the invoice belongs to a pause.
 */
async function saveVaultMonth(
  env: StripeEnv,
  invoice: Stripe.Invoice,
  subscriptionId: string,
): Promise<boolean> {
  const sub = await vaultSub(env, subscriptionId);
  if (!sub) return false;
  const userId = sub.metadata?.["userId"] ?? null;
  if (!userId || !invoice.id) {
    console.warn(`Vault invoice ${invoice.id ?? "(no id)"}: nothing to file for ${subscriptionId}`);
    return true;
  }
  const key = vaultMonthKey(invoice.id);
  const { data } = await db()
    .from("purchases")
    .select("details")
    .eq("stripe_session_id", key)
    .maybeSingle();
  const row = vaultMonthRow(
    {
      subscriptionId,
      invoiceId: invoice.id,
      amountPaid: invoice.amount_paid ?? null,
      currency: invoice.currency ?? null,
      paymentIntent: invoicePaymentIntent(invoice),
      periodEnd: invoicePeriodEnd(invoice),
    },
    data as { details?: Record<string, string> | null } | null,
  );
  if (!row) return true;
  const { error } = await db()
    .from("purchases")
    .upsert(
      {
        user_id: userId,
        stripe_session_id: row.key,
        kind: "vault",
        price_ids: [VAULT_LOOKUP_KEY],
        details: row.details,
        environment: env,
      } as never,
      { onConflict: "stripe_session_id" },
    );
  if (error) throw error;
  return true;
}

/**
 * A Personal Branding kit is its own yearly subscription (founder, 2026-11-19, replacing the one-time twelve-month
 * purchase). It is still filed on `purchases`, one paid year at a time, so everything already built keeps working: the
 * kit is on for the year that was paid for, a refund ends it, and a plan change can neither end nor extend it. The row
 * is keyed to the subscription (`sub:<id>`) rather than a checkout session, and carries the invoice's payment intent so
 * the Billing Console can refund the year.
 *
 * What the row may say is `kitYearRow` in `branding-subscription.ts` with its test: an unpaid period never unlocks a
 * kit, and a refunded year can't be reopened by a late renewal or cancellation.
 */
async function saveBrandingSubscription(
  sub: StripeSubscriptionLike,
  env: StripeEnv,
  deleted: boolean,
) {
  if (!isBrandingSubscription(sub, BRANDING_LOOKUP_KEY)) return false;
  const item =
    sub.items.data.find((i) => i.price.lookup_key === BRANDING_LOOKUP_KEY) ?? sub.items.data[0];
  const userId = sub.metadata?.["userId"] ?? null;
  const start = item?.current_period_start ?? sub.current_period_start ?? null;
  const end = item?.current_period_end ?? sub.current_period_end ?? null;
  let paymentIntent: string | null = null;
  let invoiceId: string | null = null;
  let paid = false;
  try {
    const invoices = await createStripeClient(env).invoices.list({
      subscription: sub.id,
      status: "paid",
      limit: 1,
    });
    const invoice = invoices.data[0] ?? null;
    invoiceId = invoice?.id ?? null;
    paymentIntent = invoicePaymentIntent(invoice);
    // Paid, and for this period rather than an older year: nothing unlocks on an invoice that hasn't cleared.
    paid =
      !!invoice &&
      (invoice.amount_paid ?? 0) > 0 &&
      (!start || (invoice.period_start ?? 0) >= start);
  } catch (e) {
    console.warn(`Branding subscription ${sub.id}: its paid invoice could not be read`, e);
  }
  const key = `sub:${sub.id}`;
  const { data: existing, error: readErr } = await db()
    .from("purchases")
    .select("id, details")
    .eq("stripe_session_id", key)
    .maybeSingle();
  if (readErr) throw readErr;
  const row = kitYearRow(
    {
      subscriptionId: sub.id,
      periodStart: start,
      periodEnd: end,
      invoiceId,
      paymentIntent,
      paid,
      // A cancellation keeps the paid year; it only stops the page promising another one (founder, 2026-11-19).
      renews:
        !deleted &&
        !sub.cancel_at_period_end &&
        sub.status !== "canceled" &&
        sub.status !== "incomplete_expired",
      canceledAt: deleted ? new Date().toISOString() : null,
    },
    existing as { details?: Record<string, string> | null } | null,
  );
  // Nothing paid yet and nothing filed: a checkout whose payment failed never unlocks a kit.
  if (!row) return true;
  if (!userId) {
    // Created outside our checkout (e.g. in the Stripe dashboard): only update a row we already know.
    if (existing) {
      const { error } = await db()
        .from("purchases")
        .update({ details: row.details } as never)
        .eq("stripe_session_id", key);
      if (error) throw error;
    }
    return true;
  }
  const saved = {
    user_id: userId,
    stripe_session_id: row.key,
    kind: "branding",
    price_ids: [BRANDING_LOOKUP_KEY],
    details: row.details,
    environment: env,
    // The paid year starts at the period's start, so the kit's twelve months count from the money, not the event.
    ...(row.created_at ? { created_at: row.created_at } : {}),
  };
  const { error } = await db()
    .from("purchases")
    .upsert(saved as never, { onConflict: "stripe_session_id" });
  if (error) throw error;
  // The kit the year was bought for, named at checkout (founder, 2026-11-19): the link is exact, so the paid year
  // unlocks that kit and no other. A year bought without a kit waits for the next kit the member creates.
  const kitId = sub.metadata?.["kitId"];
  if (kitId && paid) {
    const { error: linkErr } = await db()
      .from("brand_kits")
      .update({ paid_key: row.key } as never)
      .eq("id", kitId)
      .eq("user_id", userId);
    if (linkErr) console.warn(`Branding kit ${kitId} could not be linked to ${row.key}`, linkErr);
  }
  return true;
}

/** The kit's own subscription, or null when this id belongs to a plan or a seat. */
async function brandingSub(
  env: StripeEnv,
  subscriptionId: string,
): Promise<StripeSubscriptionLike | null> {
  const sub = (await createStripeClient(env).subscriptions.retrieve(
    subscriptionId,
  )) as unknown as StripeSubscriptionLike;
  return isBrandingSubscription(sub, BRANDING_LOOKUP_KEY) ? sub : null;
}

/** A renewal charge for a kit's year: one email per invoice. Never fails the event. */
async function sendKitRenewal(env: StripeEnv, invoice: Stripe.Invoice, subscriptionId: string) {
  // The first year has its purchase receipt; this is about the years after it.
  if (invoice.billing_reason !== "subscription_cycle") return;
  const { data } = await db()
    .from("purchases")
    .select("user_id, details")
    .eq("stripe_session_id", `sub:${subscriptionId}`)
    .maybeSingle();
  const row = data as { user_id: string; details: Record<string, string> } | null;
  // A refunded year is closed, and a plan's invoice has no kit row at all.
  if (!row || row.details["refunded_at"]) return;
  const email =
    (invoice as unknown as { customer_email?: string | null }).customer_email ||
    (await userEmail(row.user_id));
  if (!email) return console.warn(`Kit renewal ${invoice.id}: there is no email to send to`);
  const { sendKitRenewalEmail } = await import("@/lib/branding-emails.server");
  const res = await sendKitRenewalEmail({
    subscriptionId,
    invoiceId: invoice.id ?? subscriptionId,
    email,
    amount: invoice.amount_paid ?? null,
    currency: invoice.currency ?? null,
    renewsOn: row.details["period_end"] ?? null,
  });
  if (!res.sent) console.warn(`Kit renewal email for ${subscriptionId} not sent: ${res.reason}`);
}

/**
 * A kit's charge that didn't go through, first year or renewal. Returns true when the subscription is a kit's, so the
 * plan's own failed-payment email never fires for it.
 */
async function sendKitPaymentFailed(
  env: StripeEnv,
  invoice: Stripe.Invoice,
  subscriptionId: string,
): Promise<boolean> {
  const sub = await brandingSub(env, subscriptionId);
  if (!sub) return false;
  const { data } = await db()
    .from("purchases")
    .select("details")
    .eq("stripe_session_id", `sub:${subscriptionId}`)
    .maybeSingle();
  const details = (data as { details?: Record<string, string> } | null)?.details ?? null;
  // A refunded year is closed: no payment notice goes out for it.
  if (details?.["refunded_at"]) return true;
  let email = (invoice as unknown as { customer_email?: string | null }).customer_email ?? null;
  if (!email) {
    // A failed first payment never wrote a row, so the subscription's own metadata names the buyer.
    const userId = sub.metadata?.["userId"] ?? null;
    if (userId) email = await userEmail(userId);
  }
  if (!email) {
    console.warn(`Kit payment failure ${invoice.id}: there is no email to send to`);
    return true;
  }
  const { sendKitPaymentFailedEmail } = await import("@/lib/branding-emails.server");
  const res = await sendKitPaymentFailedEmail({
    subscriptionId,
    invoiceId: invoice.id ?? subscriptionId,
    email,
    attempt: invoice.attempt_count ?? 1,
    amount: invoice.amount_due ?? null,
    currency: invoice.currency ?? null,
  });
  if (!res.sent)
    console.warn(`Kit failed-payment email for ${subscriptionId} not sent: ${res.reason}`);
  return true;
}

async function saveSubscription(sub: StripeSubscriptionLike, env: StripeEnv, deleted = false) {
  // A pause's Vault subscription is neither a plan nor a seat: it starts and closes the pause it was bought for, and
  // must never write a plan row or send the "your plan ends" email when it is cancelled (a resume, a refund, a
  // failed month, or a dated pause reaching its end).
  if (await saveVaultSubscription(sub, env, deleted)) return;
  // A kit subscription is neither a plan nor a seat: it unlocks one branding kit for the year it pays for.
  if (await saveBrandingSubscription(sub, env, deleted)) return;
  // A Beat Store access pass is not a plan either (founder, 2026-12-08): its row only says this account may list beats
  // while it is paid, so it never changes the member's tier.
  if (isBeatStorePassKey(sub.items.data[0]?.price.lookup_key)) {
    const userId = sub.metadata?.["userId"];
    if (userId) {
      const { saveBeatStoreSubscription } = await import("@/lib/beat-store-access.server");
      await saveBeatStoreSubscription(
        db() as unknown as Parameters<typeof saveBeatStoreSubscription>[0],
        userId,
        sub,
        env,
        deleted,
      );
      return;
    }
  }
  // Any seat line makes this a seat subscription, whatever else was bought alongside it.
  const seatKey = sub.items.data.find((i) => SEAT_TIER[i.price.lookup_key ?? ""])?.price.lookup_key;
  if (seatKey && SEAT_TIER[seatKey]) return saveSeatSubscription(sub, env, deleted);
  const row = subscriptionRow(sub, env, deleted);
  if (!row) return console.warn(`Skipping subscription ${sub.id}: price has no plan lookup key`);
  const userId = sub.metadata?.["userId"];
  if (userId) {
    const { error } = await db()
      .from("subscriptions")
      .upsert({ ...row, user_id: userId } as never, { onConflict: "stripe_subscription_id" });
    if (error) throw error;
    // The artist's plan replaced their seat: record the handoff once the subscription exists, so their tier never dips.
    const seatId = sub.metadata?.["seatId"];
    if (sub.metadata?.["kind"] === "seat_handoff" && seatId)
      await completeSeatHandoff(env, sub, seatId, userId);
  } else {
    // Created outside our checkout (e.g. in the Stripe dashboard): only update a row we already know.
    const { error } = await db()
      .from("subscriptions")
      .update(row as never)
      .eq("stripe_subscription_id", sub.id);
    if (error) throw error;
  }
}

async function checkoutCompleted(session: Stripe.Checkout.Session, env: StripeEnv) {
  if (session.mode === "subscription" && session.subscription) {
    return syncSubscription(
      env,
      typeof session.subscription === "string" ? session.subscription : session.subscription.id,
    );
  }
  const row = purchaseRow(session as Parameters<typeof purchaseRow>[0], env);
  if (!row) return console.warn(`Checkout ${session.id} has no paid one-time purchase to record`);
  const { data: saved, error } = await db()
    .from("purchases")
    .upsert(row as never, { onConflict: "stripe_session_id" })
    .select("id, user_id, details")
    .single();
  if (error) throw error;
  const purchase = saved as unknown as {
    id: string;
    user_id: string;
    details: Record<string, string>;
  } | null;
  // Renew now paid: move the next charge a year past the renewal it paid for. 500 on failure so Stripe retries.
  if (row.kind === "renew" && purchase) {
    const { admin, applyEarlyRenewal } = await import("@/lib/retention.server");
    await applyEarlyRenewal(await admin(), purchase, env);
    return;
  }
  // Legacy: a pause bought before 2026-11-20 was one one-time payment, and its session may still complete. New pauses
  // are monthly subscriptions and start through saveVaultSubscription. A failure returns 500 so Stripe retries.
  if (row.kind === "vault" && purchase) {
    const { admin, startPause } = await import("@/lib/retention.server");
    await startPause(await admin(), purchase, env);
    return;
  }
  // Generated contract paid: create it in the buyer's My Contracts. A failure returns 500 so Stripe retries (it's paid for).
  if (row.kind === "contract" && purchase) {
    const { contractFromPurchase } = await import("@/lib/contract-generator.server");
    await contractFromPurchase(db() as never, purchase);
    return;
  }
  // Expert Assistance: set up the intake, check every paid song and alert the user right away.
  if (row.kind === "expert" && purchase) {
    // Never fails the payment: if this can't run now, the checklist sets it up when the user opens it.
    try {
      const { admin, startRegistration } = await import("@/lib/registration.server");
      await startRegistration(await admin(), purchase);
    } catch (e) {
      console.error(`Registration intake for ${purchase.id} failed:`, e);
    }
  }
}

/**
 * A refund or a chargeback on a beat license writes a negative row in `order_splits`; the sale's own row is never
 * touched (founder, 2026-12-09). Every other charge has no ledger row and is left alone.
 */
async function recordBeatAdjustment(
  env: StripeEnv,
  kind: "refund" | "chargeback",
  charge: string | Stripe.Charge | null,
  note: string,
) {
  const paymentIntent =
    typeof charge === "string" ? charge : typeof charge?.payment_intent === "string" ? charge.payment_intent : null;
  if (!paymentIntent) return;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const stripe = createStripeClient(env);
    // A beat license's payment intent carries its order id, which is what the sale's ledger row is keyed by.
    const intent = await stripe.paymentIntents.retrieve(paymentIntent);
    const orderId = intent.metadata?.["kind"] === "beat_order" ? intent.metadata["orderId"] : null;
    if (!orderId) return;
    const { recordAdjustment } = await import("@/lib/order-ledger.server");
    await recordAdjustment(supabaseAdmin as never, { orderId, kind, note });
  } catch (e) {
    console.error(`A beat ${kind} was not written to the ledger:`, e);
  }
}

/** Marks the one-time purchase paid by this charge as refunded (kept for history, no longer unlocks anything). */
async function markRefunded(env: StripeEnv, charge: Stripe.Charge) {
  const pi =
    typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  const stripe = createStripeClient(env);
  // Newer Stripe API versions put the invoice on the payment intent rather than the charge, so read both shapes.
  const invoiceOf = (value: unknown) => {
    const v = (value as { invoice?: string | { id: string } | null } | null)?.invoice;
    return typeof v === "string" ? v : (v?.id ?? null);
  };
  let invoiceId: string | null = null;
  if (pi) {
    try {
      invoiceId = invoiceOf(await stripe.paymentIntents.retrieve(pi));
    } catch (e) {
      console.warn(`Charge ${charge.id}: its payment intent could not be read`, e);
    }
  }
  invoiceId ??= invoiceOf(charge);
  // A branding kit is a subscription, so its year is found through the refunded invoice rather than a checkout session.
  if (invoiceId) {
    const invoice = await stripe.invoices.retrieve(invoiceId);
    const subId = invoiceSubscriptionId(invoice);
    // A pause's month is its own purchase row (`vault:<invoice id>`): refunding it also cancels the Vault subscription,
    // so no later month is charged, while the pause itself keeps running to its end (founder, 2026-11-20).
    const { data: monthRow } = await db()
      .from("purchases")
      .select("id, details")
      .eq("stripe_session_id", vaultMonthKey(invoiceId))
      .maybeSingle();
    const vaultMonth = monthRow as { id: string; details: Record<string, string> } | null;
    if (vaultMonth) {
      const { error } = await db()
        .from("purchases")
        .update({
          details: { ...vaultMonth.details, refunded_at: new Date().toISOString() },
        } as never)
        .eq("id", vaultMonth.id);
      if (error) throw error;
      const vaultSubId = vaultMonth.details["subscription"];
      if (vaultSubId) {
        try {
          await stripe.subscriptions.cancel(vaultSubId);
        } catch (e) {
          console.error(
            `Vault subscription ${vaultSubId}: could not be cancelled after its month was refunded`,
            e,
          );
        }
      }
      return;
    }
    if (subId) {
      const { data } = await db()
        .from("purchases")
        .select("id, details")
        .eq("stripe_session_id", `sub:${subId}`)
        .maybeSingle();
      const purchase = data as { id: string; details: Record<string, string> } | null;
      if (purchase) {
        const { error } = await db()
          .from("purchases")
          .update({
            details: { ...purchase.details, refunded_at: new Date().toISOString() },
          } as never)
          .eq("id", purchase.id);
        if (error) throw error;
        // A refund ends that kit right away, so the year it paid for must not renew (founder, 2026-11-19).
        try {
          await stripe.subscriptions.cancel(subId);
        } catch (e) {
          console.error(
            `Branding subscription ${subId}: could not be cancelled after its refund`,
            e,
          );
        }
      }
      return;
    }
  }
  if (!pi) return;
  const sessions = await createStripeClient(env).checkout.sessions.list({
    payment_intent: pi,
    limit: 1,
  });
  const sessionId = sessions.data[0]?.id;
  if (!sessionId) return;
  const { data: row } = await db()
    .from("purchases")
    .select("id, user_id, kind, details")
    .eq("stripe_session_id", sessionId)
    .maybeSingle();
  const purchase = row as {
    id: string;
    user_id: string;
    kind: string;
    details: Record<string, string>;
  } | null;
  if (!purchase) return;
  const { error } = await db()
    .from("purchases")
    .update({ details: { ...purchase.details, refunded_at: new Date().toISOString() } } as never)
    .eq("id", purchase.id);
  if (error) throw error;
  // A refunded generated contract that hasn't gone out yet goes back to needing payment; sent ones stay as they are.
  if (purchase.kind === "contract") {
    await db()
      .from("contracts")
      .update({ paid_purchase_id: null } as never)
      .eq("paid_purchase_id" as never, purchase.id as never)
      .eq("status" as never, "draft" as never);
  }
  if (purchase.kind === "renew") {
    const { undoEarlyRenewal } = await import("@/lib/retention.server");
    await undoEarlyRenewal(purchase, env);
  }
}

/** A subscription just set to cancel (it wasn't before this event) gets the "your plan ends on DATE" email once. */
async function cancelNotice(
  env: StripeEnv,
  sub: StripeSubscriptionLike,
  previous: Record<string, unknown> | undefined,
) {
  // A kit's own subscription is not the plan, so its cancellation never sends the "your plan ends" email, and neither
  // does a pause's Vault subscription, which is cancelled whenever a pause ends.
  if (sub.items.data.some((i) => i.price.lookup_key === BRANDING_LOOKUP_KEY)) return;
  if (isVaultSubscription(sub, VAULT_LOOKUP_KEY)) return;
  // A Beat Store pass is not a plan, so its cancellation never sends the "your plan ends" email.
  if (sub.items.data.some((i) => isBeatStorePassKey(i.price.lookup_key))) return;
  const now = !!sub.cancel_at_period_end || !!sub.cancel_at;
  const was =
    previous &&
    (("cancel_at_period_end" in previous && previous["cancel_at_period_end"] === false) ||
      ("cancel_at" in previous && previous["cancel_at"] === null));
  if (!now || !was) return;
  const row = subscriptionRow(sub, env);
  let userId = sub.metadata?.["userId"];
  if (!userId) {
    const { data } = await db()
      .from("subscriptions")
      .select("user_id")
      .eq("stripe_subscription_id", sub.id)
      .maybeSingle();
    userId = (data as { user_id?: string } | null)?.user_id;
  }
  const endsOn = sub.cancel_at
    ? new Date(sub.cancel_at * 1000).toISOString()
    : row?.current_period_end;
  if (!userId || !endsOn) return;
  const { admin, sendCancelledEmail } = await import("@/lib/retention.server");
  await sendCancelledEmail(await admin(), userId, sub.id, endsOn);
}

/** Renewals: the invoice points at its subscription (location differs by Stripe API version). */
function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const i = invoice as unknown as {
    subscription?: string | { id: string } | null;
    parent?: { subscription_details?: { subscription?: string | { id: string } } | null } | null;
  };
  const s = i.parent?.subscription_details?.subscription ?? i.subscription;
  return typeof s === "string" ? s : (s?.id ?? null);
}

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const env: StripeEnv =
          new URL(request.url).searchParams.get("env") === "live" ? "live" : "sandbox";
        let event: {
          type: string;
          data: { object: unknown; previous_attributes?: Record<string, unknown> };
        };
        try {
          event = await verifyWebhook(request, env);
        } catch (e) {
          // A missing signing secret is our fault, not the event's (founder, 2026-12-03): 500 with its own message, so an
          // endpoint that can never verify is never mistaken for one that received a bad signature. The response stays
          // free of variable names; the log says which one the deployment has to set.
          if (e instanceof MissingWebhookSecretError) {
            console.error(`Webhook for ${e.env} can verify nothing: ${e.message}`);
            return new Response("Webhook signing secret is not configured", { status: 500 });
          }
          console.error("Webhook signature check failed:", e);
          return new Response("Invalid webhook signature", { status: 400 });
        }
        try {
          switch (event.type) {
            // A delayed payment method completes unpaid and clears later: both events are handled, or a bank debit
            // buyer pays and gets nothing. checkoutCompleted is idempotent (both writes upsert on their Stripe id).
            case "checkout.session.completed":
            case "checkout.session.async_payment_succeeded": {
              const session = event.data.object as Stripe.Checkout.Session;
              // A Beat Store lifetime pass is filed by its own handler (founder, 2026-12-08). The monthly and yearly
              // passes are subscriptions and arrive through the subscription events instead.
              const { beatStoreCheckoutCompleted } = await import("@/lib/beat-store-access.server");
              if (await beatStoreCheckoutCompleted(session, env)) break;
              // A journal deal or a beat order is recorded by its own handler, which returns false for every other
              // checkout so the plan, kit and contract paths are untouched (founder, 2026-12-07).
              const { journalCheckoutCompleted } = await import("@/lib/journal-payments.server");
              const journal = await journalCheckoutCompleted(session);
              if (!journal) {
                await checkoutCompleted(session, env);
                await sendReceipt(session, env);
              }
              break;
            }
            // A producer finished, or changed, their Stripe payout setup. Stripe sends this on the Connect endpoint;
            // where that points at this URL, the row that decides whether a transfer can go is refreshed here.
            case "account.updated": {
              const { syncPayoutAccountFromStripe } = await import("@/lib/payouts.server");
              await syncPayoutAccountFromStripe(
                db() as unknown as Parameters<typeof syncPayoutAccountFromStripe>[0],
                event.data.object as Stripe.Account,
              );
              break;
            }
            case "customer.subscription.created":
              await syncSubscription(env, (event.data.object as { id: string }).id);
              break;
            case "customer.subscription.updated":
              await syncSubscription(env, (event.data.object as { id: string }).id);
              // Never fails the event: the email is a courtesy, the plan state is already saved.
              try {
                await cancelNotice(
                  env,
                  event.data.object as StripeSubscriptionLike,
                  event.data.previous_attributes,
                );
              } catch (e) {
                console.error("Cancel email failed:", e);
              }
              break;
            case "customer.subscription.deleted": {
              const sub = event.data.object as unknown as StripeSubscriptionLike;
              await saveSubscription(sub, env, true);
              // A plan that is gone (cancelled in the portal, or by us while paused) leaves a live pause nothing to return
              // to: end it and stop the Vault fee rather than bill $1.99 a month forever (founder, 2026-11-21). A Vault,
              // kit or seat subscription is not a plan and must not touch a pause.
              const planGone =
                sub.metadata?.["kind"] === "plan" ||
                !!PRICE_TIER[sub.items.data[0]?.price.lookup_key ?? ""];
              const userId = sub.metadata?.["userId"];
              if (planGone && userId) {
                try {
                  const { admin, endPauseWithoutPlan } = await import("@/lib/retention.server");
                  await endPauseWithoutPlan(await admin(), userId, env);
                } catch (e) {
                  console.error("Ending the pause after its plan was deleted failed:", e);
                }
              }
              break;
            }
            case "invoice.paid": {
              const id = invoiceSubscriptionId(event.data.object as Stripe.Invoice);
              if (id) {
                // A pause's month is one row per paid invoice; a $0 trial invoice writes nothing.
                const vaultMonth = await saveVaultMonth(
                  env,
                  event.data.object as Stripe.Invoice,
                  id,
                );
                await syncSubscription(env, id);
                if (!vaultMonth) {
                  // A kit's year renewed: one email per invoice, never failing the event.
                  try {
                    await sendKitRenewal(env, event.data.object as Stripe.Invoice, id);
                  } catch (e) {
                    console.error("Kit renewal email failed:", e);
                  }
                }
              }
              break;
            }
            case "invoice.payment_failed": {
              // A yearly charge that didn't go through: tell them how to fix the card before anything is cut off.
              const invoice = event.data.object as Stripe.Invoice;
              const id = invoiceSubscriptionId(invoice);
              const firstOrRenewal =
                invoice.billing_reason === "subscription_cycle" ||
                invoice.billing_reason === "subscription_create";
              if (id && firstOrRenewal) {
                // A pause whose monthly Vault fee can no longer be collected ends, and the account moves to the Free plan:
                // Stripe retries first, and only the attempt with no retry left acts, so a bank hiccup never cuts a pause
                // short (founder, 2026-11-20).
                const vault = await vaultSub(env, id);
                if (vault) {
                  if (
                    vaultCollectionGaveUp({
                      nextPaymentAttempt: invoice.next_payment_attempt ?? null,
                      status: vault.status,
                    })
                  ) {
                    const { admin, failVaultPause } = await import("@/lib/retention.server");
                    await failVaultPause(await admin(), id, env);
                  }
                  break;
                }
                // A kit's own subscription has its own notice; the plan email and plan row are never used for it.
                try {
                  if (await sendKitPaymentFailed(env, invoice, id)) break;
                } catch (e) {
                  console.error("Kit failed-payment email failed:", e);
                }
                if (invoice.billing_reason === "subscription_cycle") {
                  await syncSubscription(env, id);
                  const { data } = await db()
                    .from("subscriptions")
                    .select("user_id, price_id")
                    .eq("stripe_subscription_id", id)
                    .maybeSingle();
                  const sub = data as { user_id: string; price_id: string } | null;
                  if (sub) {
                    try {
                      const { sendPaymentFailedEmail } = await import("@/lib/retention.server");
                      await sendPaymentFailedEmail(
                        sub.user_id,
                        sub.price_id,
                        invoice.id ?? id,
                        invoice.attempt_count ?? 1,
                      );
                    } catch (e) {
                      console.error("Payment failed email failed:", e);
                    }
                  }
                }
              }
              break;
            }
            case "charge.refunded": {
              const charge = event.data.object as Stripe.Charge;
              // Only a full refund ends the purchase; partial refunds keep access.
              if (charge.refunded) await markRefunded(env, charge);
              // A beat license's ledger row stays as it was and the refund gets its own debit row (founder, 2026-12-09).
              await recordBeatAdjustment(env, "refund", charge, "Refunded in Stripe");
              break;
            }
            case "charge.dispute.created": {
              const dispute = event.data.object as Stripe.Dispute;
              await recordBeatAdjustment(env, "chargeback", dispute.charge, `Chargeback · ${dispute.reason}`);
              break;
            }
            default:
              console.log("Unhandled event:", event.type);
          }
          return Response.json({ received: true });
        } catch (e) {
          // 500 so Stripe retries later.
          console.error(`Webhook ${event.type} failed:`, e);
          return new Response("Webhook error", { status: 500 });
        }
      },
    },
  },
});
