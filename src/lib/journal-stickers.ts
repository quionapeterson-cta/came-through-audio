/**
 * The Songwriter Journal sticker set (founder, 2026-11-29).
 *
 * These are stickers, not badges: nothing here is awarded, counted or unlocked, and no metric reaches it. They are the
 * pictures the founder dropped in the bucket's `songwriter journal/` folder, cleaned up and renamed, waiting for the
 * journal sticker page that is still to be built. A sticker is something a member places on a page; it never appears on
 * a badge shelf and never pops up.
 *
 * The 21 files that arrived held 17 pictures: five of the `IMG_*.webp` copies were the same art as five `cta_*.png`
 * masters, so the duplicates are gone and each listing below is one picture. Every one is a 512 × 512 transparent WebP
 * under 120 KB, at the same key in the bucket (`icons/playful/songwriter journal/<slug>.webp`) and in
 * `public/icons/playful/songwriter journal/`, which is what a preview serves when `VITE_ART_BASE` is unset. The path
 * stays literal here; `artUrl()` is the only place that knows the bucket, exactly as it is for badge art.
 */

export type JournalSticker = {
  /** The name the bucket key, the repo file and this list all share. */
  slug: string;
  /** The words the sticker carries, as a person would say them. */
  title: string;
  /** One line for a sticker page: what the picture is for. */
  note: string;
  /** The 512px transparent WebP, never a URL. */
  art: string;
};

/** Where the set lives, in the bucket and in `public/`. */
export const JOURNAL_STICKER_DIR = "/icons/playful/songwriter journal";

const sticker = (slug: string, title: string, note: string): JournalSticker => ({
  slug,
  title,
  note,
  art: `${JOURNAL_STICKER_DIR}/${slug}.webp`,
});

export const JOURNAL_STICKERS: JournalSticker[] = [
  sticker(
    "first-draft",
    "Songwriter: First Draft",
    "A first draft on the page — the song exists before the paperwork does.",
  ),
  sticker(
    "lyrics-embedded",
    "Lyrics Embedded",
    "The words are in the file, not only in the notebook.",
  ),
  sticker(
    "splits-verified",
    "Splits Verified",
    "Everyone's share is agreed and written down before the release.",
  ),
  sticker(
    "agreement-signed",
    "Songwriting Agreement Signed",
    "The agreement is signed, so the deal is on paper.",
  ),
  sticker(
    "royalty-health",
    "100% Royalty Health",
    "Every agency has what it needs to pay the song.",
  ),
  sticker("crowned-writer", "Crowned Writer", "The writer's crown: the song came from your pen."),
  sticker(
    "crowned-soundproof",
    "Crowned Soundproof",
    "The recording is finished, protected and ready to travel.",
  ),
  sticker("two-songs-one-day", "2 Songs 1 Day", "A two-song day in the journal."),
  sticker("on-schedule", "On Schedule", "The release plan was kept."),
  sticker("offer-accepted", "Offer Accepted", "A deal was offered and taken."),
  sticker("invited-the-team", "Invited The Team", "The collaborators were brought in."),
  sticker("finished-a-song", "Finished A Song", "A song crossed the finish line."),
  sticker("from-the-heart", "From The Heart", "Written from the heart."),
  sticker("platinum-pen", "Platinum Pen", "A pen that has written a lot of songs."),
  sticker(
    "i-soar-the-highest",
    "I Soar The Highest",
    "The wings are for the day the work took off.",
  ),
  sticker("hit-maker", "Hit Maker", "For the songs that land."),
  sticker("lyric-fire", "Lyric Fire", "The lyrics are on fire."),
];

/** One sticker by its slug, or undefined when the set does not hold it. */
export function journalSticker(slug: string): JournalSticker | undefined {
  return JOURNAL_STICKERS.find((s) => s.slug === slug);
}
