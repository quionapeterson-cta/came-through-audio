import { createServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { getPaymentsEnvironment } from "./payments-env";
import { SOUND_PACKS, basketPacks, packLookupKey, packPrice } from "./sound-packs";

/** The line a buyer reads while the pack's Stripe form opens, so the button never looks stuck. */
const soundPackWait = "Opening the secure Stripe checkout…";

/**
 * A basket of Sound Packs, bought on the shop's own Stripe client (founder, 2026-12-13). The packs and their prices come
 * from `sound-packs.ts`, never from the browser, so nothing here can be talked into a cheaper amount. It is one one-time
 * payment with Stripe's embedded form, and every line's price is checked against the published amount before the card is
 * asked for anything. One pack bought alone is the same call with one line, so "Buy now" and the basket share one path.
 */
export const startSoundPackCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ packIds: z.array(z.string().trim().min(1).max(60)).min(1).max(SOUND_PACKS.length) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<{ clientSecret: string }> => {
    const packs = basketPacks(data.packIds);
    if (!packs.length) throw new Error("That sound pack isn't one we sell.");
    const keys = packs.map((pack) => packLookupKey(pack.id));
    const env = getPaymentsEnvironment();
    const [{ createBeatStoreStripeClient }, { amountProblem }] = await Promise.all([
      import("./stripe.server"),
      import("./price-check"),
    ]);
    const stripe = createBeatStoreStripeClient(env);
    const listed = await stripe.prices.list({ lookup_keys: keys, active: true, limit: 20 });
    const byKey = new Map(listed.data.map((p) => [p.lookup_key, p]));
    for (const pack of packs) {
      const lookupKey = packLookupKey(pack.id);
      const price = byKey.get(lookupKey);
      if (!price) {
        console.error(`Stripe price with lookup key ${lookupKey} not found (${env})`);
        throw new Error("This pack isn't available to buy yet. Contact support and we'll help right away.");
      }
      const problem = amountProblem(lookupKey, price.unit_amount);
      if (problem) {
        console.error(`Stripe price mismatch (${env}): ${problem}`);
        throw new Error(`${problem} Nothing was charged.`);
      }
    }
    const { getRequest } = await import("@tanstack/react-start/server");
    const origin = new URL(getRequest().url).origin;
    // The page Stripe returns to hands the buyer every pack in the order, once each.
    const ids = packs.map((pack) => pack.id).join(",");
    const session = await stripe.checkout.sessions.create({
      line_items: packs.map((pack) => ({ price: byKey.get(packLookupKey(pack.id))!.id, quantity: 1 })),
      mode: "payment",
      ui_mode: "embedded_page",
      return_url: `${origin}/store?tab=packs&packs=${encodeURIComponent(ids)}`,
      client_reference_id: context.userId,
      payment_intent_data: {
        description: packs.map((pack) => `${pack.title} (${packPrice(pack)})`).join(" + "),
      },
      metadata: {
        userId: context.userId,
        kind: "sound_packs",
        packIds: ids,
        priceIds: keys.join(","),
        managed_payments: "true",
      },
      managed_payments: { enabled: true },
    } as Parameters<typeof stripe.checkout.sessions.create>[0]);
    if (!session.client_secret) throw new Error("Stripe didn't return a payment form.");
    return { clientSecret: session.client_secret };
  });

/** Opens the form for the packs given: `showCheckout` is the page's one dialog, so the prelaunch gate stays shared. */
export async function openSoundPackCheckout(packIds: string[]) {
  const [{ prelaunchCheckoutBlocked }, { showCheckout }] = await Promise.all([
    import("./prelaunch"),
    import("@/components/CheckoutHost"),
  ]);
  const closed = await prelaunchCheckoutBlocked();
  if (closed) throw new Error(closed);
  // Smooth and quick, so the first click on a pack card does not read as a broken button.
  if (soundPackWait) toast.info(soundPackWait);
  // A pack is bought on the buyer's own account, so the packs come back to this browser's cart after the payment.
  // Checked here, before Stripe is asked, because a payment with no account to hand the files to buys nothing.
  const { supabase } = await import("@/integrations/supabase/client");
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Sign in first, so your packs are kept for your account after you pay.");
  const { clientSecret } = await startSoundPackCheckout({ data: { packIds } });
  if (!showCheckout(clientSecret)) throw new Error("Checkout could not open. Refresh the page and try again.");
}
