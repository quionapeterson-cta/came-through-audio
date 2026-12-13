/**
 * The label store's Sound Packs (founder, 2026-12-13): five paid packs, each with its own cover art, four studio demos and
 * a Stripe checkout. A pack is a shelf item, not a beat row, so no beat, license or existing table is touched.
 *
 * Every price is typed once here and read by the card, the lookup key and the price check, so the page and the card
 * never disagree. Nothing on this page is free: there is no free pack, no QR unlock and no free tier.
 */
export const PACK_AUTHOR = "Karma Came";

/** ALL SOUND PACKS — DIRECT PURCHASE ONLY. The banner every pack page opens with. Never mention a free tier here. */
export const PACK_NOTICE = {
  headline: "ALL SOUND PACKS — DIRECT PURCHASE ONLY",
  subtext:
    "Official Class-A studio MIDI progressions, drum vaults, and melody expansions curated by Karma Came • Instant digital download upon checkout.",
} as const;

export type PackFilter = "all" | "chords" | "drums" | "midi" | "melody";
export const PACK_FILTERS: { id: PackFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "chords", label: "R&B Chords" },
  { id: "drums", label: "Drums & 808s" },
  { id: "midi", label: "MIDI Packs" },
  { id: "melody", label: "Melody Loops" },
];

/** Chord and melody packs open on the electric-piano engine; a drum vault on the drum engine. */
export type PackVoice = "rhodes" | "drums";

export type SoundPack = {
  id: string;
  /** The card's heading, with no repeated "CTA" prefix. */
  title: string;
  /** The cover art's own lettering, when it has any beyond the title. */
  coverText?: string;
  /** The small category label on the art. */
  pill: string;
  priceCents: number;
  voice: PackVoice;
  filters: PackFilter[];
  /** The one line under the title. */
  blurb: string;
  /** The spec line with the counts, key, tempo and file types. */
  specs: string;
  /** The facts row on the card. */
  key: string;
  bpm: string;
  formats: string;
  /** The demo progression, one per demo pill. */
  demos: { label: string; bpm: number; root: number; mode: "minor" | "major" }[];
};

export const SOUND_PACKS: SoundPack[] = [
  {
    id: "late-night-soul",
    title: "Late Night Soul R&B MIDI Pack",
    pill: "MIDI PACK",
    priceCents: 2400,
    voice: "rhodes",
    filters: ["chords", "midi"],
    blurb: "50+ Lush Progression Chords, Melodic Basslines & R&B Voicings",
    specs: "MIDI + WAV • Key: Dm / F#m • BPM: 85–102 • 100% Royalty Free",
    key: "Dm / F#m",
    bpm: "85–102",
    formats: "MIDI + WAV",
    demos: [
      { label: "Demo 1", bpm: 88, root: 2, mode: "minor" },
      { label: "Demo 2", bpm: 94, root: 6, mode: "minor" },
      { label: "Demo 3", bpm: 85, root: 10, mode: "minor" },
      { label: "Demo 4", bpm: 102, root: 2, mode: "minor" },
    ],
  },
  {
    id: "neo-soul-velvet",
    title: "Neo-Soul & 90s Velvet Chords",
    coverText: "NEO-SOUL & 90s VELVET",
    pill: "CHORDS",
    priceCents: 2900,
    voice: "rhodes",
    filters: ["chords", "midi"],
    blurb: "65+ Vintage Voicings, Extended 9th/11th/13th Chords & Turnarounds",
    specs: "MIDI + WAV • Key: Cm / Em • BPM: 78–96",
    key: "Cm / Em",
    bpm: "78–96",
    formats: "MIDI + WAV",
    demos: [
      { label: "Demo 1", bpm: 82, root: 0, mode: "minor" },
      { label: "Demo 2", bpm: 90, root: 4, mode: "minor" },
      { label: "Demo 3", bpm: 78, root: 0, mode: "minor" },
      { label: "Demo 4", bpm: 96, root: 4, mode: "minor" },
    ],
  },
  {
    id: "melodic-midwest",
    title: "Melodic Midwest R&B Progressions",
    coverText: "MELODIC MIDWEST PROGRESSIONS",
    pill: "MIDI PACK",
    priceCents: 2400,
    voice: "rhodes",
    filters: ["chords", "midi", "melody"],
    blurb: "45+ Trapsoul Chords, Gospel-Infused Transitions & Melodic Runs",
    specs: "MIDI Files • Key: Am / Bbm • BPM: 90–110",
    key: "Am / Bbm",
    bpm: "90–110",
    formats: "MIDI",
    demos: [
      { label: "Demo 1", bpm: 96, root: 9, mode: "minor" },
      { label: "Demo 2", bpm: 110, root: 10, mode: "minor" },
      { label: "Demo 3", bpm: 90, root: 9, mode: "minor" },
      { label: "Demo 4", bpm: 104, root: 4, mode: "minor" },
    ],
  },
  {
    id: "collective-02",
    title: "Collective No. 02: Late Night R&B Melodies",
    coverText: "COLLECTIVE NO. 02",
    pill: "MELODIES",
    priceCents: 2400,
    voice: "rhodes",
    filters: ["melody", "chords"],
    blurb: "75+ Premium R&B MIDI Progressions, Chord Voicings & Class-A Studio Audio Loops",
    specs: "MIDI + Audio Loops • Keys across 12 • BPM: 72–104",
    key: "12 keys",
    bpm: "72–104",
    formats: "MIDI + WAV",
    demos: [
      { label: "Demo 1", bpm: 74, root: 5, mode: "minor" },
      { label: "Demo 2", bpm: 87, root: 9, mode: "minor" },
      { label: "Demo 3", bpm: 98, root: 1, mode: "major" },
      { label: "Demo 4", bpm: 104, root: 7, mode: "minor" },
    ],
  },
  {
    id: "collective-03",
    title: "Collective No. 03: Heavyweight Drum & 808 Vault",
    coverText: "COLLECTIVE NO. 03",
    pill: "DRUMS & 808S",
    priceCents: 2900,
    voice: "drums",
    filters: ["drums"],
    blurb: "120+ Chart-Ready Punchy Drums, Syncopated Bounce Percussion, Crisp Snares & Tuned Sub-Rattling 808s",
    specs: "WAV + 808s • 24-bit • Tempo-tagged",
    key: "C / G / Em",
    bpm: "70–160",
    formats: "WAV",
    demos: [
      { label: "Demo 1", bpm: 140, root: 9, mode: "minor" },
      { label: "Demo 2", bpm: 150, root: 2, mode: "minor" },
      { label: "Demo 3", bpm: 75, root: 0, mode: "major" },
      { label: "Demo 4", bpm: 160, root: 4, mode: "minor" },
    ],
  },
];

export function packById(id: string): SoundPack | undefined {
  return SOUND_PACKS.find((pack) => pack.id === id);
}

/**
 * The baskets a buyer can buy (founder, 2026-12-13): the ids in the order they were added, each pack once, and nothing
 * that is not a pack we sell. The browser's basket is a draft, so a bad id is dropped rather than refusing the whole
 * order, and the price still comes from this list.
 */
export function basketPacks(ids: string[]): SoundPack[] {
  const seen = new Set<string>();
  const out: SoundPack[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const pack = packById(id);
    if (!pack) continue;
    seen.add(id);
    out.push(pack);
  }
  return out;
}

/** The basket's total, in cents, from the packs' own prices. */
export function basketTotal(packs: SoundPack[]): number {
  return packs.reduce((n, pack) => n + pack.priceCents, 0);
}

/** "$24.00" from a cent total. */
export function usdCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** Where the basket is kept: this browser, for this account, so a signed-out visitor keeps it too. */
export function basketStorageKey(userId?: string | null): string {
  return `cta.packs.basket.${userId || "anon"}`;
}

/** The basket read back defensively: only pack ids we sell, each once. */
export function parseBasket(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return basketPacks(value.filter((v): v is string => typeof v === "string")).map((pack) => pack.id);
  } catch {
    return [];
  }
}

export function packsIn(filter: PackFilter): SoundPack[] {
  return filter === "all" ? SOUND_PACKS : SOUND_PACKS.filter((pack) => pack.filters.includes(filter));
}

/** "$24.00" from 2400. */
export function packPrice(pack: SoundPack): string {
  return `$${(pack.priceCents / 100).toFixed(2)}`;
}

/** The Stripe lookup key this pack is sold under, so the price check and the checkout name the same key. */
export function packLookupKey(id: string): string {
  return `sound_pack_${id.replace(/-/g, "_")}`;
}

/**
 * A demo is 15 seconds: it fades over the last 1.5 s and stops at 0:15. One shared length, so every card and the timer
 * agree.
 */
export const DEMO_SECONDS = 15;
export const DEMO_FADE_SECONDS = 1.5;

/** Keys for the drums and chords are named the way a producer writes them (no sharps). */
const KEYS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;
export function demoKeyName(root: number, mode: "minor" | "major"): string {
  return `${KEYS[((root % 12) + 12) % 12]}${mode === "minor" ? "m" : ""}`;
}

/** The packs named in the page's `?packs=` return link, read as ids only. */
export function packsFromParam(param: string): SoundPack[] {
  return basketPacks(param.split(",").map((id) => id.trim()).filter(Boolean));
}

/** A pack demo is one of the five packs, never a beat: it is read from this list, not from the database. */
export function isSoundPackId(id: string | null | undefined): boolean {
  return !!id && SOUND_PACKS.some((pack) => pack.id === id);
}
