/**
 * The launch gift (testimonial release §11): three free months of Catalog Management for everyone who signs a release.
 *
 * Signing reserves it; it is emailed on launch day and the three months begin the day the signer starts it on
 * /launch-gift (founder, 2026-12-04). `launchGiftEnd` is therefore measured from the redemption, never from the
 * signature or the email.
 *
 * The rules live here, apart from the database work, so the start, the /launch-gift page, the admin panel and the tests
 * all agree on the plan, the id the gift row carries and when the three months end.
 */
export const LAUNCH_GIFT_MONTHS = 3;
/** The top plan, given free for the three months. */
export const LAUNCH_GIFT_PLAN = "Catalog Management";
/** The plan row's price id, which is what `user_tier` reads to make the account Management. */
export const LAUNCH_GIFT_PRICE_ID = "catalog_management_yearly";

/** The plan row the server writes for a gift. Its id links the row to the signed release, one gift per signer. */
export const launchGiftId = (partyId: string) => `launch_gift_${partyId}`;

/** Three calendar months from the day the signer starts it. The row ends on its own and never renews. */
export function launchGiftEnd(start: Date): Date {
  const end = new Date(start.getTime());
  end.setMonth(end.getMonth() + LAUNCH_GIFT_MONTHS);
  return end;
}

/** The date a member reads in the email: "February 28, 2027". */
export function giftDay(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}
