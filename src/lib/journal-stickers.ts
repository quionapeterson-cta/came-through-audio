/**
 * The Songwriter Journal sticker set (founder, 2026-11-29).
 *
 * These are stickers, not badges: nothing here is awarded, counted or unlocked, and no metric reaches it. They are the
 * pictures the founder dropped in the bucket, cleaned up, renamed and gathered into `journal stickers/` — the one folder
 * they are served from, the old `songwriter journal/` folder having been removed. A sticker is something a member places
 * on a cover or a page in `Journal.tsx`; it never appears on a badge shelf and never pops up.
 *
 * The first 21 files held 17 pictures: five `IMG_*.webp` copies were the same art as five `cta_*.png` masters, so the
 * duplicates are gone. The second drop added 107 more, one picture each. Many of them arrived with a pink/magenta fringe
 * inside the sticker's outline; pink is not in this palette (gold, silver, cobalt, black, white), so that fringe was
 * recoloured to the sticker's own white edge instead of being cut away. One more duplicate turned up on the second pass —
 * a microphone badge filed as `crowned-soundproof` was the same picture as `lyrics-embedded` — and 21 pictures were
 * renamed after what they actually show, because several dropped filenames described another object than the art.
 * Every one is a 512 × 512 transparent WebP under 120 KB, in one folder: `journal stickers/<slug>.webp` in the bucket
 * and `public/journal stickers/`, which is what a preview serves when `VITE_ART_BASE` is unset. The path stays literal
 * here; `artUrl()` is the only place that knows the bucket, exactly as it is for badge art.
 *
 * Several pictures are one idea in another finish (iced, diamond, platinum) and a few are text-only versions of a
 * picture beside them. Each keeps its own slug, because they are different stickers and a member picks the one they
 * want. `scripts/upload-journal-stickers-r2.mjs` is the founder's upload for the whole folder.
 *
 * The eleven songwriter badge pictures that were held in `public/icons/playful/singe songwriter png/` without a
 * `BadgeDef` — the bedazzled journal, the journal with headphones on, the sofa sessions, the voice memo, the guitar,
 * playlist placement, placement locked, the gramophone, the vintage radio and the diamond songbook — are reserved no
 * longer (founder, 2026-12-07): they are stickers, re-rendered to the same 512 × 512 transparent WebP rule and listed
 * here, so the journal sticker sheet carries the art that was made for it. The folder keeps the 1600px masters.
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

/** Where the set lives, in the bucket and in `public/`: one folder, named the same in both. */
export const JOURNAL_STICKER_DIR = "/journal stickers";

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
  sticker(
    "diamond-pen-golden-notes",
    "Diamond Pen, Golden Notes",
    "A diamond pen over golden notes: the song is being written.",
  ),
  sticker(
    "diamond-waveform",
    "Diamond Waveform",
    "A diamond-cut waveform, for the mix that is finished.",
  ),
  sticker(
    "i-am-a-hitmaker",
    "I Am A Hitmaker",
    "A gem-set medallion that says what the session was.",
  ),
  sticker("i-own-the-stage", "I Own The Stage", "For the day the stage belonged to the writer."),
  sticker("iced-waveform", "Iced Waveform", "The same waveform, iced in silver and cobalt."),
  sticker(
    "my-voice-heals-hearts",
    "My Voice Heals Hearts",
    "A heart-shaped banner for the songs that comfort people.",
  ),
  sticker(
    "i-wear-my-crown-proudly",
    "I Wear My Crown Proudly",
    "A diamond crown with the line under it.",
  ),
  sticker(
    "diamond-mixing-console",
    "Diamond Mixing Console",
    "A console set in diamonds, for a finished mix.",
  ),
  sticker("gold-abundance-bag", "Gold Abundance", "A bag of gold notes: the catalog paying out."),
  sticker("i-am-signed-and-blessed", "I Am Signed And Blessed", "The signed-and-blessed banner."),
  sticker(
    "gold-chain-pendant",
    "Gold Chain, Diamond Pendant",
    "A rope chain with a diamond drop — the chain of a good year.",
  ),
  sticker(
    "my-music-pays-me",
    "My Music Pays Me",
    "For the first royalty statement that made it real.",
  ),
  sticker(
    "my-voice-fills-the-room",
    "My Voice Fills The Room",
    "A voice with the sound already filling the room.",
  ),
  sticker(
    "royalty-runs-in-my-blood",
    "Royalty Runs In My Blood",
    "A silver banner for the writer who was born to this.",
  ),
  sticker("gold-headphones", "Gold Headphones", "Headphones in gold and blue gems."),
  sticker("my-lyrics-change-lives", "My Lyrics Change Lives", "For the lines that landed."),
  sticker("my-pen-is-platinum", "My Pen Is Platinum", "A platinum pen with a diamond in the nib."),
  sticker("i-am-born-to-reign", "I Am Born To Reign", "A silver oval medallion for the reign."),
  sticker("gold-hourglass", "Gold Hourglass", "A gold hourglass: time spent on the work."),
  sticker(
    "watch-me-work",
    "Watch Me Work",
    "A silhouette at the microphone with the line beside it.",
  ),
  sticker(
    "dream-house-mansion",
    "Dream House Mansion",
    "A mansion set in diamonds and cobalt, for the house the catalog bought.",
  ),
  sticker("diamond-vinyl", "Diamond Vinyl", "A record with a diamond at its centre."),
  sticker("diamond-lamborghini", "Diamond Lamborghini", "The diamond version of the car."),
  sticker(
    "money-magnet-for-music",
    "Money Magnet For Music",
    "For the catalog that pays for itself.",
  ),
  sticker(
    "i-am-heard-worldwide",
    "I Am Heard Worldwide",
    "A round banner for the song that travelled.",
  ),
  sticker("i-am-the-moment", "I Am The Moment", "A starburst for the release day."),
  sticker(
    "my-throne-is-secured",
    "My Throne Is Secured",
    "A silver shield: the work is protected.",
  ),
  sticker(
    "blue-luxury-yacht",
    "Blue Luxury Yacht",
    "The yacht in cobalt and silver, out on the water.",
  ),
  sticker("crystal-butterfly", "Crystal Butterfly", "A crystal butterfly with music in its wings."),
  sticker(
    "main-character-energy",
    "Main Character Energy",
    "A silhouette with sparkles and the line under it.",
  ),
  sticker(
    "stage-presence-is-magnetic",
    "Stage Presence Is Magnetic",
    "For the show people talked about.",
  ),
  sticker("my-voice-is-power", "My Voice Is Power", "A banner with a crown on the microphone."),
  sticker("i-rule-with-grace", "I Rule With Grace", "A silver rosette for leading the room well."),
  sticker(
    "gold-watch",
    "Gold Watch",
    "A gold watch with a cobalt face: the hours went into the work.",
  ),
  sticker(
    "gold-microphone",
    "Gold Microphone",
    "A gold microphone on black: the take that landed.",
  ),
  sticker(
    "diamond-bass-subwoofer",
    "Diamond Bass Subwoofer",
    "The diamond build of the subwoofer.",
  ),
  sticker("booked-and-busy", "I Am Booked And Busy", "For the calendar with no gaps left."),
  sticker(
    "i-turn-pain-into-platinum",
    "I Turn Pain Into Platinum",
    "A platinum banner for the song written from a hard place.",
  ),
  sticker(
    "no-free-verses",
    "No Free Verses",
    "A black badge with the line on it: nothing here is free.",
  ),
  sticker(
    "crown-heavy-with-blessings",
    "My Crown Is Heavy With Blessings",
    "A silver seal for the good year.",
  ),
  sticker("diamond-cuban-chain", "Diamond Cuban Chain", "A diamond chain to hang the year on."),
  sticker("dont-play-with-my-pen", "Don't Play With My Pen", "The pen is not a toy."),
  sticker("crown-on-pillow", "Crown On A Pillow", "A black crown resting on a white satin pillow."),
  sticker("my-catalog-is-gold", "My Catalog Is Gold", "A gold shield for the songs on file."),
  sticker(
    "queen-in-my-lane",
    "I Am A Queen In My Lane",
    "A silver rosette for staying in your own lane.",
  ),
  sticker(
    "diamond-luxury-watch",
    "Diamond Luxury Watch",
    "A diamond watch: the time was spent well.",
  ),
  sticker("i-am-a-star", "I Am A Star", "A gold star with the line across it."),
  sticker("iced-luxury-watch", "Iced Luxury Watch", "The watch in silver and cobalt."),
  sticker("my-price-went-up", "My Price Went Up", "For the next quote, which is higher."),
  sticker("royal-energy-only", "Royal Energy Only", "A silver medallion for guarding the energy."),
  sticker(
    "golden-ladder-to-spotlight",
    "Golden Ladder To Spotlight",
    "A gold ladder up to the light.",
  ),
  sticker("soaring-gold-eagle", "Soaring Gold Eagle", "The eagle with a pen, on the way up."),
  sticker("diamond-luxury-yacht", "Diamond Luxury Yacht", "The yacht in diamonds."),
  sticker("designer-shopping-bags", "Designer Shopping Bags", "The bags, earned."),
  sticker("my-dreams-are-paid", "My Dreams Are Paid", "For the day the dream started paying."),
  sticker("i-lead-like-royalty", "I Lead Like Royalty", "A silver seal for leading the room."),
  sticker("respect-my-craft", "Respect My Craft", "A black badge for the work behind the song."),
  sticker("diamond-headphones", "Diamond Headphones", "Headphones set in diamonds."),
  sticker(
    "heart-with-wings",
    "Diamond Heart With Wings",
    "A winged heart with music underneath it.",
  ),
  sticker("i-create-hits-daily", "I Create Hits Daily", "For the writer who shows up every day."),
  sticker(
    "nah-nevah-dat-lips",
    "Nah Nevah Dat",
    "Lips and a hand over the mic: that never happened.",
  ),
  sticker("not-today-not-ever", "Not Today, Not Ever", "A black badge for a hard no."),
  sticker(
    "my-legacy-is-royal",
    "My Legacy Is Royal",
    "A silver seal for the catalog that will outlast the year.",
  ),
  sticker(
    "dont-let-em-know-cho-crown",
    "Don't Let Em Know You Out Cho Crown",
    "The crown and the line: nobody needs to know your business.",
  ),
  sticker("diamond-shopping-bags", "Diamond Designer Bags", "The diamond build of the bags."),
  sticker("golden-key-to-music", "Golden Key To Music", "A gold key with music coming out of it."),
  sticker("my-sound-is-timeless", "My Sound Is Timeless", "For the record that will not date."),
  sticker(
    "i-sit-on-my-own-throne",
    "I Sit On My Own Throne",
    "A silver rosette for the seat you built.",
  ),
  sticker("write-it-anyway", "Write It Anyway", "For the page after a hard note."),
  sticker("diamond-penthouse", "Diamond Penthouse", "The penthouse in diamonds."),
  sticker("hook-idea", "Hook Idea", "A lightbulb with music in it: the hook arrived."),
  sticker("i-am-royalty", "I Am Royalty", "A gold banner for the family name on the record."),
  sticker("iced-private-jet", "Iced Private Jet", "The jet in silver and cobalt."),
  sticker(
    "crowned-and-chosen",
    "Crowned And Chosen",
    "A silver seal for the ones that were picked.",
  ),
  sticker("treasure-chest-of-songs", "Treasure Chest Of Songs", "A chest of gold and songs."),
  sticker(
    "bridge-loading",
    "Bridge Loading",
    "The bridge is loading — the next section is coming.",
  ),
  sticker("iced-mixing-console", "Iced Mixing Console", "A console in silver and cobalt."),
  sticker("i-am-unstoppable", "I Am Unstoppable", "A gold banner for the year nothing stopped."),
  sticker("i-am-regal", "I Am Regal", "A silver seal for the regal year."),
  sticker(
    "chorus-hit-different",
    "Chorus Hit Different",
    "For the chorus that landed on the first listen.",
  ),
  sticker(
    "my-music-opens-doors",
    "My Music Opens Doors",
    "A gold banner for the door that opened.",
  ),
  sticker(
    "blinged-cta-lamborghini",
    "Blinged CTA Lamborghini",
    "The Came Through Lamborghini in gold and blue.",
  ),
  sticker("royalty-never-folds", "Royalty Never Folds", "A silver seal for the years that held."),
  sticker("keep-going-queen", "Keep Going, Queen", "For the day the work felt too heavy."),
  sticker(
    "its-already-mine",
    "It's Already Mine",
    "The diamond badge that claims it before it arrives.",
  ),
  sticker("already-booked", "Already Booked", "For the calendar that filled itself."),
  sticker("already-paid", "Already Paid", "For the money that showed up before the worry did."),
  sticker(
    "already-platinum",
    "Already Platinum",
    "For the work that was platinum before the plaque.",
  ),
  sticker("living-my-dream-now", "Living My Dream Now", "The line, for the day it became true."),
  sticker("royalties-coming-in", "Royalties Coming In", "For the statement that keeps landing."),
  sticker(
    "diamond-cuts-coming",
    "Diamond Cuts Coming",
    "A book of diamond cuts: the next songs are already there.",
  ),
  sticker(
    "bass-lovers-waves",
    "Bass Lovers",
    "The subwoofer with the low end rolling out in waves.",
  ),
  sticker(
    "dont-let-em-knock-cho-crown-chain",
    "Don't Let Em Knock You Out Cho Crown",
    "The line over a gold and diamond chain.",
  ),
  sticker(
    "dont-let-em-knock-cho-crown",
    "Don't Let Em Knock You Out Cho Crown",
    "The crown with the line under it.",
  ),
  sticker(
    "dont-let-em-knock-cho-crown-text",
    "Don't Let Em Knock You Out Cho Crown",
    "The words alone, in silver.",
  ),
  sticker("goals-met-done", "Goals Met! Done!", "A Came Through target with the arrow in it."),
  sticker(
    "cta-its-already-mine",
    "It's Already Mine",
    "A Came Through microphone and notebook badge.",
  ),
  sticker(
    "did-that-got-this",
    "Did That, Got This",
    "A Came Through trophy for the thing already done.",
  ),
  sticker(
    "living-my-dream-now-moon",
    "Living My Dream Now",
    "A Came Through moon over an open book.",
  ),
  sticker(
    "tour-train-winner",
    "Tour Train Winner",
    "The Came Through train with a trophy on the front.",
  ),
  sticker(
    "nah-nevah-dat-already-won",
    "Nah Nevah Dat, I Already Won",
    "The Came Through lips badge.",
  ),
  sticker(
    "my-hits-are-out",
    "My Hits Are Out",
    "A Came Through music note: the songs are already out.",
  ),
  sticker("im-platinum-plaque", "I'm Platinum Plaque", "The Came Through platinum plaque."),
  sticker(
    "every-award-is-mine",
    "Every Award Is Mine",
    "The Came Through trophy, for the year's haul.",
  ),
  sticker("i-am-that-shooting-star", "I Am That Shooting Star", "A Came Through shooting star."),
  sticker("nah-nevah-dat-chain", "Nah Nevah Dat", "The line over a gold and diamond chain."),
  sticker("nah-nevah-dat-text", "Nah Nevah Dat", "The words alone, in silver."),
  // The songwriter badge pictures reserved for the journal, now stickers of their own (founder, 2026-12-07).
  sticker(
    "bedazzled-journal",
    "The Bedazzled Journal",
    "A journal page dressed in diamonds: the book is where the song starts.",
  ),
  sticker(
    "writing-in-my-journal",
    "Writing In My Journal",
    "Headphones on, pen moving, the journal open.",
  ),
  sticker("voice-memo", "The Voice Memo", "The idea saved on the phone before it got away."),
  sticker(
    "sofa-session-writing",
    "Sofa Session, Coffee & Journal",
    "A sofa session with coffee and the journal open.",
  ),
  sticker(
    "sofa-session-stars",
    "The Sofa Session",
    "A late session on the sofa, pen still moving.",
  ),
  sticker(
    "playing-my-guitar",
    "Playing My Guitar",
    "Guitar in hand: the melody came out of the journal.",
  ),
  sticker(
    "playlist-placement",
    "Playlist Placement",
    "The cover in the frame: the song found its playlist.",
  ),
  sticker("placement-locked", "Placement Locked", "Locked and keyed: the placement is secured."),
  sticker("grammy-vision", "Grammy Vision", "The gramophone on the shelf the work is aiming at."),
  sticker("vintage-radio", "Vintage Radio", "A radio in gold and cobalt: the song is on the air."),
  sticker(
    "diamond-songbook",
    "Diamond Songbook",
    "An open songbook with diamonds rising off the page.",
  ),
];

/** One sticker by its slug, or undefined when the set does not hold it. */
export function journalSticker(slug: string): JournalSticker | undefined {
  return JOURNAL_STICKERS.find((s) => s.slug === slug);
}
