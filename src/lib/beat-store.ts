import { SITE_URL } from "./email-layout";

/**
 * The master beat storefront (founder, 2026-12-07): one page listing every beat a producer has both published and made
 * public, reached from one link. A beat's own page is still `/beat/<slug>`; the store is the shelf those cards sit on.
 */
export const STORE_PATH = "/store";

/** The one link a producer shares when they want the whole shelf, not one beat. */
export function storeUrl(siteUrl: string = SITE_URL): string {
  return `${siteUrl.replace(/\/+$/, "")}${STORE_PATH}`;
}

/** What a store card needs — the same facts the beat's own page and its preview card carry. */
export type StoreBeat = {
  id: string;
  slug: string;
  title: string;
  producerName: string;
  musicalKey: string;
  bpm: number | null;
  genre: string;
  /** Our own address for the cover, never a signed storage link that expires and leaves a broken card. */
  coverUrl: string | null;
  nonExclusiveCents: number;
  trackoutCents: number;
  exclusiveCents: number;
};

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

/** The facts line a card shows: key, tempo and genre, with the blanks left out. */
export function storeBeatMeta(beat: StoreBeat): string {
  return [beat.musicalKey, beat.bpm ? `${beat.bpm} BPM` : "", beat.genre]
    .map((value) => (value ?? "").trim())
    .filter(Boolean)
    .join(" · ");
}
