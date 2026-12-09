import { BEAT_STORE_PASSES, type BeatStorePass } from "./plans";
import type { BillingType, SoldPrice } from "./price-list";

/**
 * The Beat Store's half of the live price check (founder, 2026-12-09).
 *
 * The three access passes are sold on the Beat Store's own Stripe key, not the membership key, so they are checked on
 * their own. This file holds the pure part — how each pass must sit in Stripe, and whether the two keys read the same
 * account — and the server hands it the Stripe rows.
 */

/** The billing type each pass must hold, read from the cadence the app announces. */
const BILLING: Record<BeatStorePass["cadence"], BillingType> = {
  "a month": "recurring-monthly",
  "a year": "recurring-yearly",
  "one time": "one-time",
};

/** "a month" → "month", so the row reads "$4.99 / month" rather than "$4.99 / a month". */
const cadenceWord = (pass: BeatStorePass) => pass.cadence.replace(/^a /, "");

/** The three passes in the shape the live price check reads, so every rule is shared with the membership check. */
export function beatStoreSoldPrices(): SoldPrice[] {
  return BEAT_STORE_PASSES.map((pass) => ({
    item: `Beat Store pass: ${pass.label}`,
    price: pass.mode === "payment" ? `${pass.price} one time` : `${pass.price} / ${cadenceWord(pass)}`,
    lookupKey: pass.lookupKey,
    billing: BILLING[pass.cadence],
  }));
}

/**
 * Why the two keys must read one Stripe account, or null when they do (founder, 2026-12-09). A monthly or yearly pass is
 * a subscription, and the payment webhook records it by reading that subscription with the membership client. If the
 * Beat Store key belongs to another account, the pass is paid for and never recorded, so this is a problem.
 *
 * A null account means its read was refused (a restricted key may not read accounts). That is not a mismatch and not a
 * problem: it is reported as a note, so nothing here claims two accounts differ when one is simply unknown.
 */
export function accountProblem(input: {
  beatStoreAccount: string | null;
  membershipAccount: string | null;
}): string | null {
  const { beatStoreAccount, membershipAccount } = input;
  if (!beatStoreAccount || !membershipAccount) return null;
  if (beatStoreAccount === membershipAccount) return null;
  return `The Beat Store key reads Stripe account ${beatStoreAccount}, but membership billing is on ${membershipAccount}. A pass bought there is a subscription the payment webhook reads with the membership key, so it could not be recorded. Use one Stripe account for both keys.`;
}
