import { SITE_URL } from "./email-layout";

/**
 * The beat storefronts (founder, 2026-12-07, extended 2026-12-08): `/store` is the official shop, called Pick a Beat
 * (founder, 2026-12-09), and `/store/<producer-slug>` is one producer's own shelf, named after their stage name. A
 * beat's own page is still `/beat/<slug>`; the shelves are what those cards sit on.
 */
export const STORE_PATH = "/store";

/** The store's front door is Pick a Beat; the label's own shelf is CTA Roster Beats (founder, 2026-12-12). */
export const STORE_NAME = "Pick a Beat";

/**
 * The label's own shelf's heading, `/store/cta` (founder, 2026-12-13): it is no longer a pill or a tab, because a second
 * beats tab beside Pick a Beat confused buyers. The name stays only as that page's own title.
 */
export const LABEL_STORE_NAME = "CTA Roster Beats";

/** CTA Roster Beats' own address (founder, 2026-12-09): `/store/cta` holds every label-signed beat. */
export const LABEL_STORE_SEGMENT = "cta";
export const LABEL_STORE_PATH = `${STORE_PATH}/${LABEL_STORE_SEGMENT}`;

/** The label store's share link. */
export function labelStoreUrl(siteUrl: string = SITE_URL): string {
  return `${siteUrl.replace(/\/+$/, "")}${LABEL_STORE_PATH}`;
}

/** The compact license row's full address: a producer's shelf (or the label store) with the beat opened. */
export function storeBeatHref(ownerSlug: string, beatSlug: string): string {
  return `${STORE_PATH}/${encodeURIComponent(ownerSlug)}?beat=${encodeURIComponent(beatSlug)}`;
}

/**
 * The Beat Hub's genre shelves (founder, 2026-12-09): label-signed beats first, then the rest, each group in the order
 * its newest beat arrived. A beat with no genre reads as "Other" instead of vanishing.
 */
export function groupByGenre<T extends { genre: string }>(beats: T[]): { genre: string; beats: T[] }[] {
  const out: { genre: string; beats: T[] }[] = [];
  const at = new Map<string, number>();
  for (const beat of beats) {
    const key = (beat.genre ?? "").trim() || "Other";
    const found = at.get(key);
    if (found === undefined) {
      at.set(key, out.length);
      out.push({ genre: key, beats: [beat] });
    } else out[found]!.beats.push(beat);
  }
  return out;
}

/** The one link a producer shares when they want the whole shelf, not one beat. */
export function storeUrl(siteUrl: string = SITE_URL): string {
  return `${siteUrl.replace(/\/+$/, "")}${STORE_PATH}`;
}

/**
 * The producers signed to Came Through Audio (founder, 2026-12-08). Karma Came is the only signed producer announced so
 * far, so the gold roster badge is shown to a name on this list and to nobody else. Never describe the roster as larger
 * than it is.
 */
export const SIGNED_PRODUCERS = ["Karma Came"] as const;

/** The same name compared without case or spacing, so a listing typed "karma came" still reads as signed. */
export function isSignedProducer(name: string | null | undefined): boolean {
  const key = (name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return SIGNED_PRODUCERS.some((signed) => signed.toLowerCase() === key);
}

/**
 * A producer's address segment, made from their stage name: "Karma Came" becomes "karma-came". It is derived every
 * time, so a name change moves the shelf with the name instead of leaving a stale link behind.
 */
export function producerSlug(name: string | null | undefined): string {
  return (name ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** One producer's shelf address, e.g. "/store/karma-came". */
export function producerStorePath(slug: string): string {
  return `${STORE_PATH}/${encodeURIComponent(slug)}`;
}

/** The share link a producer copies: `SITE_URL/store/<slug>`. */
export function producerStoreUrl(slug: string, siteUrl: string = SITE_URL): string {
  return `${siteUrl.replace(/\/+$/, "")}${producerStorePath(slug)}`;
}

/**
 * Roster beats first, then the rest (founder, 2026-12-12): All Beats pins every label-signed beat ahead of the independent
 * marketplace, and each genre keeps that order. The sort is stable, so the newest beat still leads inside each group.
 */
export function rosterFirst<T extends { storeOwnerType?: "cta_label" | "independent" }>(beats: T[]): T[] {
  return [...beats].sort((a, b) => Number(b.storeOwnerType === "cta_label") - Number(a.storeOwnerType === "cta_label"));
}

/** "[Stage Name] Beats", the name a producer's shelf carries. */
export function producerStoreTitle(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  return trimmed ? `${trimmed} Beats` : "Pick a Beat";
}

/**
 * What a row sells (founder, 2026-12-12). One catalog holds them all, so a label store can sell beats now and merch or
 * packs later without a second upload; Beat Hub and Studio -> BEAT STORE read `beat` alone.
 */
export type StoreItemType = "beat" | "merch" | "pack";

/** The label store's category tabs, in the order they draw. */
export const STORE_CATEGORIES = ["All", "Beats", "Merch"] as const;
export type StoreCategory = (typeof STORE_CATEGORIES)[number];

/** What a store card needs — the same facts the beat's own page and its preview card carry. */
export type StoreBeat = {
  id: string;
  slug: string;
  title: string;
  /** What the row sells: a beat, merch, or a pack (founder, 2026-12-12). */
  itemType?: StoreItemType;
  producerName: string;
  /** The producer's shelf segment, so a card can also open the shelf it came from. */
  producerSlug?: string;
  musicalKey: string;
  bpm: number | null;
  genre: string;
  /** Our own address for the cover, never a signed storage link that expires and leaves a broken card. */
  coverUrl: string | null;
  /**
   * Our own address for the preview, `/beat/<slug>/audio` (founder, 2026-12-10). The store itself never carries a signed
   * storage link: that route checks the beat is both published and public, then hands the player a short-lived link. A
   * signed-out store was silent before this, so nobody could hear a beat before licensing it.
   */
  previewUrl?: string | null;
  /** A sticker cover's art path, when the producer chose a sticker instead of uploading a picture. */
  coverArt?: string | null;
  nonExclusiveCents: number;
  trackoutCents: number;
  exclusiveCents: number;
  /** The four tiers (2026-12-09): optional so an older caller still type-checks, and `trackoutCents` still fills in. */
  limitedNonExclusiveCents?: number;
  limitedExclusiveCents?: number;
  mood?: string;
  durationSec?: number | null;
  availableFiles?: { mp3?: boolean; wav?: boolean; trackout?: boolean };
  /** Where the beat is listed: the CTA label store, or the producer's own. */
  storeOwnerType?: "cta_label" | "independent";
  /** The owner's own address segment, so a card links back to the shelf it sits on ("cta" for the label store). */
  ownerSlug?: string;
  /** Sync licensing (founder, 2026-12-09): the beat's own status, and whether it is sold exclusively. */
  syncStatus?: string;
  isExclusiveSold?: boolean;
};

/** A producer as the official store lists them, with the shelf their name makes. */
export type StoreProducer = {
  name: string;
  slug: string;
  beatCount: number;
  signed: boolean;
};

/** One producer's shelf: who they are, and the beats they have both published and made public. */
export type Storefront = {
  producer: {
    name: string;
    slug: string;
    bio: string;
    avatarUrl: string | null;
    signed: boolean;
  };
  beats: StoreBeat[];
};

/**
 * The account whose shelf an address belongs to (founder, 2026-12-09). Two accounts can carry one stage name, so a slug
 * can name more than one profile; the shelf is the one that actually has a beat in the store, newest first. With no beat
 * anywhere, the first candidate keeps the name rather than the link 404ing.
 */
export function shelfOwnerId(
  candidates: { id: string }[],
  publicBeats: { producer_id: string }[],
): string | null {
  if (!candidates.length) return null;
  const owned = publicBeats.find((beat) => candidates.some((row) => row.id === beat.producer_id));
  return owned?.producer_id ?? candidates[0]!.id;
}

/**
 * Cards grouped under the producer who made them, keeping the order they arrived in (newest beat first), so a store
 * with several producers reads as shelves rather than one long list.
 */
export function groupByProducer(
  beats: StoreBeat[],
): { producerName: string; beats: StoreBeat[] }[] {
  const groups: { producerName: string; beats: StoreBeat[] }[] = [];
  const at = new Map<string, number>();
  for (const beat of beats) {
    const key = beat.producerName || "Came Through Audio";
    const found = at.get(key);
    if (found === undefined) {
      at.set(key, groups.length);
      groups.push({ producerName: key, beats: [beat] });
    } else {
      groups[found]!.beats.push(beat);
    }
  }
  return groups;
}

/** The producers the official store can link to, in the order their newest beat arrived. */
export function storeProducers(beats: StoreBeat[]): StoreProducer[] {
  const out: StoreProducer[] = [];
  const at = new Map<string, number>();
  for (const beat of beats) {
    const name = beat.producerName || "Came Through Audio";
    const slug = producerSlug(name);
    if (!slug) continue;
    const found = at.get(slug);
    if (found === undefined) {
      at.set(slug, out.length);
      out.push({ name, slug, beatCount: 1, signed: isSignedProducer(name) });
    } else {
      out[found]!.beatCount += 1;
    }
  }
  // The signed roster is highlighted first; the rest keep their newest-beat order.
  return out.sort((a, b) => Number(b.signed) - Number(a.signed));
}

/** The facts line a card shows: key, tempo and genre, with the blanks left out. */
export function storeBeatMeta(beat: StoreBeat): string {
  return [beat.musicalKey, beat.bpm ? `${beat.bpm} BPM` : "", beat.genre]
    .map((value) => (value ?? "").trim())
    .filter(Boolean)
    .join(" · ");
}
