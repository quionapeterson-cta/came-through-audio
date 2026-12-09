/**
 * A beat's cover art, and the stickers a producer can pick instead of uploading one (founder, 2026-12-09).
 *
 * Cover art stays optional, and the producer still chooses: upload their own picture, pick a journal sticker, or leave
 * the beat with no cover at all. A sticker choice is saved between two `~` signs — `~sticker:/journal stickers/
 * <slug>.webp~` — because the database checks that a cover is a path under the owner's own folder, and a sticker lives
 * in the app's shared art folder. The choice is then drawn through `ArtImage`, like every other cover.
 */

import { JOURNAL_STICKERS, type JournalSticker } from "@/lib/journal-stickers";

/** The words over the sticker picker in "List a beat". */
export const STICKER_COVER_HINT =
  "Pick a sticker for the cover, or upload your own picture. A beat can also have no cover.";

/** How a sticker cover sits in `cover_r2_key`, so it can never be mistaken for a file in the bucket. */
export const STICKER_COVER_PREFIX = "~sticker:";
const STICKER_COVER_END = "~";

/** The value stored for a sticker cover. */
export function stickerCoverValue(art: string): string {
  return `${STICKER_COVER_PREFIX}${art}${STICKER_COVER_END}`;
}

/**
 * The art path a sticker cover holds, or null when the stored cover is a real uploaded file.
 * Only a path in the sticker set is accepted, so nothing else can be smuggled through the cover field.
 */
export function stickerCoverArt(stored: string | null | undefined): string | null {
  if (!stored || !stored.startsWith(STICKER_COVER_PREFIX)) return null;
  const art = stored.slice(STICKER_COVER_PREFIX.length, stored.endsWith(STICKER_COVER_END) ? -1 : undefined);
  return JOURNAL_STICKERS.some((s) => s.art === art) ? art : null;
}

/**
 * The sticker a saved cover shows, from either form: the stored value, or the picture's address the owner's own
 * listing reports (the beat's cover there is a signed link into the private bucket, which holds no sticker).
 */
export function stickerCoverOf(storedOrAddress: string | null | undefined): string | null {
  if (!storedOrAddress) return null;
  const stored = stickerCoverArt(storedOrAddress);
  if (stored) return stored;
  // A picture's address ends in the sticker's own path, with the spaces of its folder encoded.
  const decoded = (() => {
    try {
      return decodeURIComponent(storedOrAddress);
    } catch {
      return storedOrAddress;
    }
  })();
  // A signed address can carry its own query after the path, so the path is what is compared.
  const path = decoded.split(/[?#]/)[0] ?? decoded;
  return JOURNAL_STICKERS.find((s) => path.endsWith(s.art))?.art ?? null;
}

/** The sticker pictures offered for a cover, in the set's own order. */
export function stickerCoverChoices(): JournalSticker[] {
  return JOURNAL_STICKERS;
}

/** The stickers whose title, slug or note matches the typed words; an empty search shows them all. */
export function filterStickerCovers(query: string, choices: JournalSticker[] = JOURNAL_STICKERS) {
  const q = query.trim().toLowerCase();
  if (!q) return choices;
  return choices.filter(
    (s) =>
      s.title.toLowerCase().includes(q) ||
      s.slug.toLowerCase().includes(q) ||
      s.note.toLowerCase().includes(q),
  );
}
