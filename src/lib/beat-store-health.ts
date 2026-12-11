import type { PayoutState } from "./payouts";
import { payoutState } from "./payouts";

/**
 * The store's canary (founder, 2026-12-10): whether a beat can be bought at all.
 *
 * The Beat Store's price check proves the pass keys exist; this proves the beat checkout itself can be charged. A beat
 * sale needs three things that a missing variable or an unfinished Stripe account quietly remove: a secret key that can
 * act for the producer's connected account on a signed producer's sale, a producer account that can take a charge, and
 * the same payment mode at the build and in the database. Each one is named here in the words a buyer would meet, so
 * staff fix it before the buyer writes in.
 */

export type BeatStoreHealthRow = {
  item: string;
  /** What must be true. */
  must: string;
  /** What is true now, in a few words. */
  found: string;
  /** What goes wrong at Buy when it is not true. */
  effect: string;
  problem: boolean;
};

export type BeatStoreHealth = {
  rows: BeatStoreHealthRow[];
  problems: string[];
  checkedAt: string;
  error: string | null;
};

export function beatStoreHealthRows(input: {
  buildsIn: "sandbox" | "live";
  counted: "sandbox" | "live" | null;
  countedReadFailed: boolean;
  /** The Beat Store's own secret key name for the build's mode, for example `STRIPE_BEAT_STORE_SANDBOX_SECRET_KEY`. */
  beatStoreKeyName: string;
  /** That key is set for the build's own mode. */
  beatStoreKey: boolean;
  /** `STRIPE_PLATFORM_ACCOUNT_ID` is set: CTA's own account for the house owner's sale. */
  platformAccount: boolean;
  /** Whether the key is a `pk_live_` build, i.e. the mode the key belongs to. */
  producers: {
    name: string;
    status: "signed" | "independent";
    state: PayoutState;
    chargesEnabled: boolean;
    soldTiers: number;
  }[];
}): BeatStoreHealthRow[] {
  const rows: BeatStoreHealthRow[] = [];

  // 1. The key the beat checkout reads.
  rows.push({
    item: "Beat Store secret key",
    must: `${input.beatStoreKeyName} is set for this build's mode`,
    found: input.beatStoreKey
      ? "set"
      : "not set (the checkout falls back to the membership secret key)",
    effect:
      `Without it a beat checkout falls back to the membership key. A signed producer's sale is a destination charge, which that key can only make after Connect is set up on the membership account. Set ${input.beatStoreKeyName} in Stripe's ${input.buildsIn} mode.`,
    problem: !input.beatStoreKey,
  });

  // 2. The mode the database counts and the mode this build charges in.
  rows.push({
    item: "Payment mode",
    must: `the build and site_settings.payments both say ${input.buildsIn}`,
    found: input.countedReadFailed
      ? "site_settings.payments could not be read"
      : (input.counted ?? "nothing"),
    effect: "Every checkout is refused before Stripe is called while the two disagree.",
    problem: input.countedReadFailed || input.counted !== input.buildsIn,
  });

  // 3. CTA's own account, for the house owner's sale.
  rows.push({
    item: "CTA's own Stripe account",
    must: "STRIPE_PLATFORM_ACCOUNT_ID names an account that can take charges",
    found: input.platformAccount ? "set" : "not set",
    effect:
      "Without it the house owner's own sale (the CTA label store) is settled through the house account instead of CTA's, so the label's money lands in the house owner's balance.",
    problem: !input.platformAccount,
  });

  // 4. One row per producer who sells a beat.
  if (!input.producers.length) {
    rows.push({
      item: "Producers on sale",
      must: "at least one published beat",
      found: "no published beat is on the store",
      effect: "Nothing on the store can be bought, so this check proves nothing about a sale.",
      problem: true,
    });
  }
  for (const p of input.producers) {
    const charging = p.state === "ready" && p.chargesEnabled;
    // A signed producer's sale is a destination charge on the platform, so their account only needs to receive money.
    // An independent's sale is a charge on their own account, so it needs card payments too.
    const ok = p.status === "signed" ? p.state === "ready" : charging;
    rows.push({
      item: `Producer: ${p.name}`,
      must:
        p.status === "signed"
          ? "Stripe setup finished, so the sale can pay out to them"
          : "Stripe setup finished with card payments on, so the sale can be charged on their account",
      found: `${p.state.replace(/_/g, " ")}${charging ? ", card payments on" : ", card payments off"} · ${p.soldTiers} tier${p.soldTiers === 1 ? "" : "s"} on sale`,
      effect:
        p.status === "signed"
          ? "Every Buy of this producer's beats is refused with \"this producer hasn't finished connecting their payout account\"."
          : "Every Buy of this producer's beats is refused with \"this producer hasn't finished connecting their payout account\".",
      problem: !ok,
    });
  }
  return rows;
}

/** The rows that fail, in the words the banner reads. */
export function healthProblems(rows: BeatStoreHealthRow[]): string[] {
  return rows.filter((r) => r.problem).map((r) => `${r.item}: ${r.found}. ${r.effect}`);
}

/** The wording `payoutState` gives an account, for the row above. */
export { payoutState };
