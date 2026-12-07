import type { BeatTier } from "./journal";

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
  tier: BeatTier;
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

export const BEAT_LEASE_TERMS: Record<BeatTier, BeatLeaseTerms> = {
  non_exclusive: {
    tier: "non_exclusive",
    name: "Non-exclusive lease",
    summary:
      "One recording, one song, an untagged MP3 — and the producer can still license the beat to others.",
    files: ["Untagged MP3 of the beat", "The license in your legal name"],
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
  trackout: {
    tier: "trackout",
    name: "Trackout lease",
    summary:
      "The same non-exclusive license, with the separate tracks so you can mix the record yourself.",
    files: [
      "Untagged WAV master of the beat",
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
      "Untagged master of the beat",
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
export function beatTierOffers(prices: {
  nonExclusiveCents: number | null | undefined;
  trackoutCents: number | null | undefined;
  exclusiveCents: number | null | undefined;
}): { tier: BeatTier; name: string; cents: number | null; available: boolean }[] {
  const rows: { tier: BeatTier; cents: number | null | undefined }[] = [
    { tier: "non_exclusive", cents: prices.nonExclusiveCents },
    { tier: "trackout", cents: prices.trackoutCents },
    { tier: "exclusive", cents: prices.exclusiveCents },
  ];
  return rows.map(({ tier, cents }) => ({
    tier,
    name: BEAT_LEASE_TERMS[tier].name,
    cents: beatTierAvailable(cents) ? (cents as number) : null,
    available: beatTierAvailable(cents),
  }));
}
