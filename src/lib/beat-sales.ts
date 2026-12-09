/**
 * The four beat license tiers and how a sale is split (founder, 2026-12-09).
 *
 * Approved terms, from the refactor brief signed off on 2026-12-09:
 *   * Independent producer: a direct charge on their Connect account, 100% producer, 0% CTA.
 *   * House owner (Prod by Karma Came): the money settles to CTA's own Stripe account, logged `owner_retained`.
 *   * Any other label-signed producer with Connect ready: a destination charge, 0% CTA on the two non-exclusive tiers
 *     and 25% of gross on Limited Exclusive and Exclusive.
 *   * Every sale keeps one audio tag in the files it delivers.
 *
 * The arithmetic lives here so checkout, the webhook and the admin ledger cannot disagree. The server reads a beat's
 * own profile and its own price column; the browser never names an amount.
 *
 * The house owner settles to CTA's own account. While CTA's own Connect account is not set up, the checkout falls back
 * to the house owner's account with a 100% application fee, which leaves CTA the same money on CTA's own balance; the
 * ledger still records `owner_retained`.
 */
import type { BeatFileKind } from "./beat-delivery";

/** The tiers a buyer can choose, in the order the license drawer draws them. */
export const BEAT_TIERS = [
  "non_exclusive",
  "limited_non_exclusive",
  "limited_exclusive",
  "exclusive",
] as const;
export type ShopTier = (typeof BEAT_TIERS)[number];

export const BEAT_TIER_NAMES: Record<ShopTier, string> = {
  non_exclusive: "Non-Exclusive",
  limited_non_exclusive: "Limited Non-Exclusive",
  limited_exclusive: "Limited Exclusive",
  exclusive: "Exclusive",
};

/**
 * The files each tier delivers (founder, 2026-12-09). Limited Non-Exclusive is the one WAV-only lease: the buyer gets
 * the WAV master and no MP3. Limited Exclusive and Exclusive both carry the trackout stems.
 */
export const BEAT_TIER_FILES: Record<ShopTier, BeatFileKind[]> = {
  non_exclusive: ["mp3"],
  limited_non_exclusive: ["wav"],
  limited_exclusive: ["wav", "trackout"],
  exclusive: ["wav", "trackout"],
};

/**
 * The one tier that takes the beat off the store once it clears, in step with the buyer's agreement: only Exclusive has
 * a lockout. Limited Exclusive is sold as "one recording, the WAV and the stems, while the beat stays listed" (the
 * license drawer's own words and the Limited Exclusive Beat License), so it must not unlist the beat (founder,
 * 2026-12-09: checked against the drawer copy).
 */
export const EXCLUSIVE_TIERS: ShopTier[] = ["exclusive"];

export function isShopTier(value: string | null | undefined): value is ShopTier {
  return !!value && (BEAT_TIERS as readonly string[]).includes(value);
}

/**
 * An old order reads its tier through this: `trackout` was the third tier before the four arrived, and it is what
 * Limited Exclusive now is.
 */
export function shopTier(value: string | null | undefined): ShopTier {
  if (isShopTier(value)) return value;
  return value === "trackout" ? "limited_exclusive" : "non_exclusive";
}

/** The files a stored order's tier delivers, old names included. */
export function filesForTier(value: string | null | undefined): BeatFileKind[] {
  return BEAT_TIER_FILES[shopTier(value)];
}

/** The price column a tier reads on `producer_beats`. */
export const TIER_PRICE_COLUMN = {
  non_exclusive: "non_exclusive_price_cents",
  limited_non_exclusive: "limited_non_exclusive_price_cents",
  limited_exclusive: "limited_exclusive_price_cents",
  exclusive: "exclusive_price_cents",
} as const satisfies Record<ShopTier, string>;

/** The listed price of one tier, in cents, or null when the beat does not sell it. A $0 or missing price is not a tier. */
export function tierPriceCents(
  beat: {
    non_exclusive_price_cents?: number | null;
    limited_non_exclusive_price_cents?: number | null;
    limited_exclusive_price_cents?: number | null;
    trackout_price_cents?: number | null;
    exclusive_price_cents?: number | null;
  },
  tier: ShopTier,
): number | null {
  const raw =
    tier === "non_exclusive"
      ? beat.non_exclusive_price_cents
      : tier === "limited_non_exclusive"
        ? beat.limited_non_exclusive_price_cents
        : tier === "limited_exclusive"
          ? // A beat listed before the fourth-window migration carries its Limited Exclusive price on the trackout column.
            (beat.limited_exclusive_price_cents || beat.trackout_price_cents)
          : beat.exclusive_price_cents;
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 100 ? Math.round(raw) : null;
}

/** The tiers a beat sells, cheapest first, for the compact row's "From $X" and the license drawer. */
export function offeredTiers(beat: Parameters<typeof tierPriceCents>[0]): { tier: ShopTier; cents: number }[] {
  return BEAT_TIERS.map((tier) => ({ tier, cents: tierPriceCents(beat, tier) }))
    .filter((row): row is { tier: ShopTier; cents: number } => row.cents !== null)
    .sort((a, b) => a.cents - b.cents);
}

// ------------------------------------------------------------------ the split

/** CTA's share of gross on a signed producer's Limited Exclusive and Exclusive sale, in basis points (25%). */
export const SIGNED_EXCLUSIVE_CTA_BPS = 2500;

/** CTA's share of net sync income, in basis points. The producer's other half is owed to them (50%). */
export const SYNC_CTA_BPS = 5000;

export type StoreOwnerType = "cta_label" | "independent";
export type PayoutMode =
  | "settled_direct"
  | "settled_connect_split"
  | "owner_retained"
  | "owed_to_producer"
  | "paid";

export type ProducerSplitProfile = {
  producer_type: "label_signed" | "independent_subscriber";
  is_house_owner: boolean;
};

export type SaleSplit = {
  payoutMode: PayoutMode;
  /**
   * The account that takes the money: CTA's own Stripe account, the producer's connected account, or the house owner's
   * connected account as CTA's stand-in (`house`).
   */
  chargeAccount: "cta" | "connect" | "house";
  /** The fee CTA keeps through the destination charge, in cents. 0 for every case here except signed exclusives. */
  applicationFeeCents: number;
  ctaCut: number;
  producerNet: number;
};

/**
 * How one cleared license sale is split. `grossCents` is what the buyer paid, before the card fee; the card fee is read
 * from Stripe's own balance transaction after the charge and does not change this split.
 */
export function saleSplit(input: {
  grossCents: number;
  tier: string;
  owner: ProducerSplitProfile;
  /** Whether CTA's own account can take a charge. Only the house owner's sale asks. */
  platformReady?: boolean;
}): SaleSplit {
  const gross = Math.max(0, Math.round(input.grossCents));
  // The house owner's sale settles to CTA's own Stripe account and is logged as retained. `platformReady` says whether
  // CTA can take the charge itself; without it the house owner's account stands in and CTA keeps the whole amount as
  // the application fee.
  if (input.owner.is_house_owner) {
    return input.platformReady
      ? { payoutMode: "owner_retained", chargeAccount: "cta", applicationFeeCents: 0, ctaCut: gross, producerNet: 0 }
      : { payoutMode: "owner_retained", chargeAccount: "house", applicationFeeCents: gross, ctaCut: gross, producerNet: 0 };
  }
  // Nobody but the house owner sells as the label yet: every other store is the producer's own, at 100%.
  if (input.owner.producer_type !== "label_signed") {
    return { payoutMode: "settled_direct", chargeAccount: "connect", applicationFeeCents: 0, ctaCut: 0, producerNet: gross };
  }
  // A signed producer's 25% follows the two highest tiers, whichever one takes the beat off the store.
  const tier = shopTier(input.tier);
  if (tier === "exclusive" || tier === "limited_exclusive") {
    const fee = Math.round((gross * SIGNED_EXCLUSIVE_CTA_BPS) / 10_000);
    return {
      payoutMode: "settled_connect_split",
      chargeAccount: "connect",
      applicationFeeCents: fee,
      ctaCut: fee,
      producerNet: gross - fee,
    };
  }
  return {
    payoutMode: "settled_connect_split",
    chargeAccount: "connect",
    applicationFeeCents: 0,
    ctaCut: 0,
    producerNet: gross,
  };
}

/** A sync deal's 50/50 net split: CTA keeps the platform half and owes the producer the rest. */
export function syncSplit(netCents: number): { ctaCut: number; producerNet: number } {
  const net = Math.max(0, Math.round(netCents));
  const ctaCut = Math.round((net * SYNC_CTA_BPS) / 10_000);
  return { ctaCut, producerNet: net - ctaCut };
}

/** What a refund or chargeback row debits, in the same shape as the sale it reverses. Never negative. */
export function adjustmentRows(
  sale: { gross: number; stripeFee: number; ctaCut: number; producerNet: number },
  kind: "refund" | "chargeback",
): { kind: "refund" | "chargeback"; gross: number; stripeFee: number; ctaCut: number; producerNet: number } {
  return {
    kind,
    gross: Math.max(0, Math.round(sale.gross)),
    stripeFee: Math.max(0, Math.round(sale.stripeFee)),
    ctaCut: Math.max(0, Math.round(sale.ctaCut)),
    producerNet: Math.max(0, Math.round(sale.producerNet)),
  };
}
