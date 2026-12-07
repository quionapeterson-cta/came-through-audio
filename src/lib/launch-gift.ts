/**
 * The launch gift (testimonial release §11): free catalog access for everyone who signs a release.
 *
 * Signing reserves it; it is emailed on launch day and the gift begins the day the signer starts it on /launch-gift
 * (founder, 2026-12-04). `launchGiftEnd` is therefore measured from the redemption, never from the signature or the
 * email.
 *
 * The standard gift is three months of Catalog Management. A release can name its own terms instead (founder,
 * 2026-12-07): "PHOTO AND TESTIMONIAL RELEASE AGREEMENT 3", signed by DrewStarproductions@gmail.com, promises a free
 * 30-day Catalog Plus account, so that signer gets 30 days of Catalog Plus and the same launch-day email and
 * redemption-only start as everyone else. The terms live here, apart from the database work, so the start, the
 * /launch-gift page, the emails, the admin panel and the tests all agree on the plan, the length, the id the gift row
 * carries and when it ends.
 */
export const LAUNCH_GIFT_MONTHS = 3;
/** The top plan, given free for the three months. */
export const LAUNCH_GIFT_PLAN = "Catalog Management";
/** The plan row's price id, which is what `user_tier` reads to make the account Management. */
export const LAUNCH_GIFT_PRICE_ID = "catalog_management_yearly";

export type LaunchGiftTerms = {
  /** The plan given free. */
  plan: string;
  /** The price id written on the gift row; `user_tier` reads this one to set the account's tier. */
  priceId: string;
  /** Whole calendar months, for the standard release gift. */
  months: number | null;
  /** Whole calendar days, for a release that names a day count instead. */
  days: number | null;
  /** What the signer reads: "3 months" or "30 days". */
  label: string;
};

/** The release's standard gift: three months of Catalog Management, started by the signer. */
export const LAUNCH_GIFT_TERMS: LaunchGiftTerms = {
  plan: LAUNCH_GIFT_PLAN,
  priceId: LAUNCH_GIFT_PRICE_ID,
  months: LAUNCH_GIFT_MONTHS,
  days: null,
  label: `${LAUNCH_GIFT_MONTHS} months`,
};

/**
 * Releases that promise their own gift instead of the standard three months, keyed by the address the release was signed
 * with. One entry per release: the founder names the terms, and nothing here is invented.
 */
const GIFT_TERMS_BY_SIGNER: Record<string, LaunchGiftTerms> = {
  "drewstarproductions@gmail.com": {
    plan: "Catalog Plus",
    priceId: "catalog_plus_yearly",
    months: null,
    days: 30,
    label: "30 days",
  },
};

/** The terms for one signer, from the address the release was signed with; the standard gift otherwise. */
export function launchGiftTerms(email: string): LaunchGiftTerms {
  return GIFT_TERMS_BY_SIGNER[email.trim().toLowerCase()] ?? LAUNCH_GIFT_TERMS;
}

/** The plan row the server writes for a gift. Its id links the row to the signed release, one gift per signer. */
export const launchGiftId = (partyId: string) => `launch_gift_${partyId}`;

/**
 * The gift's last day, counted from the day the signer starts it. The row ends on its own and never renews. Months are
 * calendar months; a day-count gift is that many calendar days.
 */
export function launchGiftEnd(start: Date, terms: LaunchGiftTerms = LAUNCH_GIFT_TERMS): Date {
  const end = new Date(start.getTime());
  if (terms.days) end.setDate(end.getDate() + terms.days);
  else end.setMonth(end.getMonth() + (terms.months ?? LAUNCH_GIFT_MONTHS));
  return end;
}

/** The date a member reads in the email: "February 28, 2027". */
export function giftDay(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}
