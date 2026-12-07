/**
 * Preset cover art for the Songwriter's Journal (founder, 2026-12-07).
 *
 * These are not pictures with their own colours: every one is drawn in the cover's own ink and accent, so changing the
 * colour picker recolours the art with it and the cover never looks plain or mismatched. Three sets: the awards shelf,
 * the studio, and plain doodles. A member's pick is stored with their account (`journal_cover_art`) like their cover
 * colour, and `null` means a plain cover.
 */
export type CoverArtGroupId = "awards" | "studio" | "doodle";

export type CoverArtGroup = {
  id: CoverArtGroupId;
  label: string;
  note: string;
};

export type CoverArt = {
  id: string;
  label: string;
  group: CoverArtGroupId;
};

export const COVER_ART_GROUPS: CoverArtGroup[] = [
  { id: "awards", label: "Awards", note: "Trophies, laurels and spotlights." },
  { id: "studio", label: "Studio", note: "Mics, desk and cables." },
  { id: "doodle", label: "Doodles", note: "Swirls, stars and notes." },
];

export const COVER_ART: CoverArt[] = [
  // The ceremony shelf: a trophy, a wreath, a medal and a spotlight — the shape of an award night, not any one show's
  // logo, because a show's mark belongs to the show.
  { id: "trophy", label: "Trophy", group: "awards" },
  { id: "laurel", label: "Laurel", group: "awards" },
  { id: "medal", label: "Medal", group: "awards" },
  { id: "spotlight", label: "Spotlight", group: "awards" },
  { id: "microphone", label: "Microphone", group: "studio" },
  { id: "faders", label: "Faders", group: "studio" },
  { id: "cables", label: "Cables", group: "studio" },
  { id: "headphones", label: "Headphones", group: "studio" },
  { id: "swirls", label: "Swirls", group: "doodle" },
  { id: "sparkles", label: "Sparkles", group: "doodle" },
  { id: "hearts", label: "Hearts", group: "doodle" },
  { id: "notes", label: "Notes", group: "doodle" },
];

export function coverArtById(id: string | null | undefined): CoverArt | null {
  return COVER_ART.find((art) => art.id === id) ?? null;
}

/** What a stored value means: a known preset, or no art at all. Anything else is a plain cover. */
export function normalizeCoverArt(value: unknown): string | null {
  return typeof value === "string" && coverArtById(value) ? value : null;
}

export function coverArtGroup(id: string | null | undefined): CoverArtGroupId | null {
  return coverArtById(id)?.group ?? null;
}
