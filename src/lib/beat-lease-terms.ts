import type { ShopTier } from "./beat-sales";

/**
 * What each beat license actually gives a buyer, in words a buyer can read before paying (founder, 2026-12-07). The page
 * shows this when a lease tile is clicked, so nobody has to ask what "trackout" means.
 *
 * Keep this copy conservative: it describes the standard lease and points at the agreement issued after payment for the
 * exact rights. Never add a promise here the license/contract does not carry (no publishing transfer, no sync
 * clearance, no "unlimited" anything), and keep the producer's ownership line in every tier but an exclusive purchase,
 * where the agreement is what moves ownership.
 */
export type BeatLeaseTerms = {
  tier: ShopTier;
  name: string;
  /** One sentence a buyer can decide on. */
  summary: string;
  /** The files the buyer receives for this tier. */
  files: readonly string[];
  /** What the license lets the buyer do. */
  may: readonly string[];
  /** What it does not allow. */
  mayNot: readonly string[];
  exclusive: boolean;
};

export const BEAT_LEASE_TERMS: Record<ShopTier, BeatLeaseTerms> = {
  non_exclusive: {
    tier: "non_exclusive",
    name: "Non-Exclusive lease",
    summary:
      "One recording, one song, an MP3 with one producer tag — and the producer can still license the beat to others.",
    files: ["MP3 of the beat, with one producer tag", "The license in your legal name"],
    may: [
      "Use the beat in one song and release, stream and sell that recording",
      "Perform the song live and promote it",
      "Credit the producer as the beat's producer",
    ],
    mayNot: [
      "Resell, share or redistribute the beat itself",
      "Claim the beat or its composition as your own",
      "Stop the producer licensing the same beat to other artists",
    ],
    exclusive: false,
  },
  limited_non_exclusive: {
    tier: "limited_non_exclusive",
    name: "Limited Non-Exclusive lease",
    summary:
      "The WAV master of the beat, with one producer tag, for one recording — and the producer can still license the beat to others.",
    files: ["WAV master of the beat, with one producer tag", "The license in your legal name"],
    may: [
      "Use the beat in one song and release, stream and sell that recording",
      "Mix and master from the full-quality WAV",
      "Perform the song live and promote it",
    ],
    mayNot: [
      "Resell, share or redistribute the beat itself",
      "Claim the beat or its composition as your own",
      "Stop the producer licensing the same beat to other artists",
    ],
    exclusive: false,
  },
  limited_exclusive: {
    tier: "limited_exclusive",
    name: "Limited Exclusive lease",
    summary:
      "One recording, the WAV master and the separate tracks, while the beat stays listed to other artists.",
    files: [
      "WAV master of the beat, with one producer tag",
      "The individual trackout stems",
      "The license in your legal name",
    ],
    may: [
      "Use the beat in one song and release, stream and sell that recording",
      "Mix and master the song from the separate tracks",
      "Perform the song live and promote it",
    ],
    mayNot: [
      "Resell, share or redistribute the beat or the stems",
      "Claim the beat or its composition as your own",
      "Stop the producer licensing the same beat to other artists",
    ],
    exclusive: false,
  },
  exclusive: {
    tier: "exclusive",
    name: "Exclusive license",
    summary:
      "The beat comes off the store for everyone else, and the agreement records what moves to you.",
    files: [
      "WAV master of the beat, with one producer tag",
      "The trackout stems",
      "The signed exclusive agreement in your legal name",
    ],
    may: [
      "Use the beat without the non-exclusive limits once the agreement is signed",
      "Release, stream and sell the recordings you make with it",
      "Keep the producer from licensing this beat to anyone else",
    ],
    mayNot: [
      "Resell or redistribute the beat as a beat on its own",
      "Use the producer's name to endorse something they have not agreed to",
    ],
    exclusive: true,
  },
};

/**
 * A tier is on offer only when checkout would accept it. `buyProducerBeat` refuses anything under $1 ("This license
 * isn't priced yet"), so a zero, missing or sub-dollar price reads as Unavailable here rather than "$0.00" (founder,
 * 2026-12-07).
 */
export function beatTierAvailable(cents: number | null | undefined): boolean {
  return typeof cents === "number" && Number.isFinite(cents) && cents >= 100;
}

/** The three tiles in the order the page draws them. */
/** The four tiles in the order the license drawer draws them (founder, 2026-12-09). */
export function beatTierOffers(prices: {
  nonExclusiveCents: number | null | undefined;
  limitedNonExclusiveCents?: number | null | undefined;
  limitedExclusiveCents?: number | null | undefined;
  /** The old third tier's price, read as Limited Exclusive when the new column is empty. */
  trackoutCents?: number | null | undefined;
  exclusiveCents: number | null | undefined;
}): { tier: ShopTier; name: string; cents: number | null; available: boolean }[] {
  const rows: { tier: ShopTier; cents: number | null | undefined }[] = [
    { tier: "non_exclusive", cents: prices.nonExclusiveCents },
    { tier: "limited_non_exclusive", cents: prices.limitedNonExclusiveCents },
    { tier: "limited_exclusive", cents: prices.limitedExclusiveCents || prices.trackoutCents },
    { tier: "exclusive", cents: prices.exclusiveCents },
  ];
  return rows.map(({ tier, cents }) => ({
    tier,
    name: BEAT_LEASE_TERMS[tier].name,
    cents: beatTierAvailable(cents) ? (cents as number) : null,
    available: beatTierAvailable(cents),
  }));
}
