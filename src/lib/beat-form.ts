/**
 * The genre choices the "List a beat" form offers (founder, 2026-12-07). It is a suggestion list, not a closed set: the
 * field stays a text input, so a producer can type any genre the list does not name and it is saved as typed.
 */
export const BEAT_GENRES = [
  "Hip Hop",
  "Trap",
  "R&B",
  "Pop",
  "Afrobeats",
  "Drill",
  "Soul",
  "Reggaeton",
  "House",
  "Amapiano",
  "Rock",
  "Country",
  "Other",
] as const;

/** The twelve keys as they are written (Db, Eb, Gb, Ab, Bb), for the listing form's dropdown (founder, 2026-12-07). */
export const BEAT_KEYS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

/** The default prices a new listing starts with (founder, 2026-12-07), in dollars for the form's text fields. */
export const BEAT_PRICE_DEFAULTS = {
  lease: "14.99",
  trackout: "29.99",
  exclusive: "250",
} as const;
