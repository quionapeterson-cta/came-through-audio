/**
 * The Songwriter's Journal rules (founder spec, 2026-12-07).
 *
 * Everything the page, the server and the tests must agree on lives here: the possessive journal title, the four covers,
 * the song statuses, the musical key and chord engine, the syllable and rhyme helpers, the invite/share checks, and the
 * deal-room and beat-store vocabulary. Nothing here touches the network or React, so each rule can be tested alone.
 */

import { normalizePianoTone, type PianoTone } from "./piano-tone";

export const JOURNAL_MEMO_BUCKET = "journal-memos";
export const PRODUCER_BEAT_BUCKET = "producer-beats";
export const MAX_MEMO_BYTES = 10 * 1024 * 1024;
/** A beat is a whole instrumental: a three-minute WAV is ~30 MB, so the beat upload has its own ceiling. */
export const MAX_BEAT_BYTES = 50 * 1024 * 1024;
export const MAX_MEMOS_PER_SONG = 3;
export const MAX_MEMO_SECONDS = 600;
/** A share is a percentage of the composition, so the writers together can never exceed it. */
export const SHARE_TOTAL = 100;
/**
 * Came Through Audio takes no cut of a beat sale (founder, 2026-12-08): the buyer pays the producer's own connected
 * account directly, so the label's share is 0% and the producer covers the card fee Stripe charges.
 */
export const BEAT_PLATFORM_FEE_BPS = 0;

export const JOURNAL_THEMES = [
  {
    id: "obsidian_dark_leather",
    label: "Obsidian Dark Leather",
    note: "Black leather, fine edge stitching, gold foil.",
    cover: "#0b0b0b",
    coverEdge: "#1c1c1c",
    page: "#121212",
    ink: "#E5E4E2",
    accent: "#FFD700",
    stitch: "#3a3a3a",
    paper: "linear-gradient(145deg, #111 0%, #0b0b0b 45%, #151515 100%)",
  },
  {
    id: "classic_kraft_moleskine",
    label: "Classic Kraft Moleskine",
    note: "Warm kraft parchment with charcoal bindings.",
    cover: "#b99d76",
    coverEdge: "#8f7656",
    page: "#efe3cb",
    ink: "#2b2620",
    accent: "#004AAD",
    stitch: "#6d5a41",
    paper: "linear-gradient(145deg, #cbb08a 0%, #b99d76 55%, #a98c66 100%)",
  },
  {
    id: "midnight_cobalt_velvet",
    label: "Midnight Cobalt Velvet",
    note: "Deep royal navy with gold foil lettering.",
    cover: "#071a3a",
    coverEdge: "#0b2450",
    page: "#0b1a30",
    ink: "#FFD700",
    accent: "#4D8CFF",
    stitch: "#1d3a66",
    paper: "linear-gradient(145deg, #0a2247 0%, #071a3a 50%, #0b2450 100%)",
  },
  {
    id: "studio_parchment",
    label: "Studio Parchment",
    note: "Crisp cream white, high contrast, black ink.",
    cover: "#FFFFFF",
    coverEdge: "#e2ded6",
    page: "#FFFFFF",
    ink: "#0b0b0b",
    accent: "#004AAD",
    stitch: "#c9c4b9",
    paper: "linear-gradient(145deg, #ffffff 0%, #f7f4ed 100%)",
  },
] as const;

export type JournalTheme = (typeof JOURNAL_THEMES)[number];
export type JournalThemeId = JournalTheme["id"];

/** The four presets and a member's own colour are drawn from the same fields, so one shape serves both. */
export type JournalCover = { [K in keyof JournalTheme]: string };

export function journalTheme(id: string | null | undefined): JournalCover {
  return JOURNAL_THEMES.find((t) => t.id === id) ?? JOURNAL_THEMES[0];
}

/** The seven day circles, in the order they are drawn. */
export const WEEKDAY_CIRCLES = ["M", "T", "W", "T", "F", "S", "S"] as const;
export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/**
 * The circled-day column used to hold the letter itself, and a letter cannot tell Tuesday from Thursday: tapping either
 * T lit both. New saves write the day's index ("1"), and an older letter reads as the first day with that letter.
 */
export function weekdayIndexFromStored(value: string | null | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^[0-6]$/.test(trimmed)) return Number(trimmed);
  const index = WEEKDAY_CIRCLES.indexOf(trimmed.toUpperCase() as (typeof WEEKDAY_CIRCLES)[number]);
  return index >= 0 ? index : null;
}

/** The letter for a day index, for the older database column that only accepts a letter. */
export function weekdayLetterFromIndex(index: number | null | undefined): string | null {
  if (index === null || index === undefined) return null;
  return WEEKDAY_CIRCLES[index] ?? null;
}

/** A hex colour, upper-cased, or null when the value is not one. */
export function normalizeCoverHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toUpperCase() : null;
}

/**
 * The three saved cover swatches (founder, 2026-12-07): one per colour, in order, at most three. An older save could
 * hold the same hex twice, and drawing it twice was the "same colour picked twice" the row kept showing.
 */
export function savedCoverSwatches(values: unknown[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const hex = normalizeCoverHex(value);
    if (hex && !out.includes(hex)) out.push(hex);
  }
  return out.slice(0, 3);
}

/** A newly picked colour takes the first slot and the same colour never appears twice. */
export function nextCoverSwatches(current: string[], picked: string): string[] {
  const hex = normalizeCoverHex(picked);
  if (!hex) return savedCoverSwatches(current);
  return savedCoverSwatches([hex, ...current.filter((color) => color !== hex)]);
}

function coverRgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
}

function coverHex(rgb: number[]): string {
  return `#${rgb
    .map((n) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`.toUpperCase();
}

/** Moves a colour a fraction of the way toward another, for the edge and the stitching. */
export function mixCoverColor(base: string, toward: string, amount: number): string {
  const a = coverRgb(base);
  const b = coverRgb(toward);
  return coverHex(a.map((n, i) => n + (b[i]! - n) * amount));
}

/** Relative luminance (0 dark, 1 light), so the ink and the stitching stay readable on any colour. */
export function coverLuminance(hex: string): number {
  const channels = coverRgb(hex).map((n) => {
    const s = n / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

/** A member's own cover colour, with ink, stitching and an edge worked out from how light it is. */
export function journalCoverFromHex(input: string | null | undefined): JournalCover {
  const color = normalizeCoverHex(input) ?? "#0B0B0B";
  const dark = coverLuminance(color) < 0.42;
  const toward = dark ? "#FFFFFF" : "#000000";
  return {
    id: `custom:${color}`,
    label: `Custom ${color}`,
    note: "Your own cover colour.",
    cover: color,
    coverEdge: mixCoverColor(color, toward, 0.14),
    page: dark ? "#121212" : "#FFFFFF",
    ink: dark ? "#F5F3EE" : "#121212",
    accent: dark ? "#FFD700" : "#004AAD",
    stitch: mixCoverColor(color, toward, 0.3),
    paper: `linear-gradient(145deg, ${mixCoverColor(color, "#FFFFFF", 0.07)} 0%, ${color} 55%, ${mixCoverColor(color, "#000000", 0.12)} 100%)`,
  };
}

/** Karma's, Chris', James's: an s already ends the possessive, any other name takes 's. */
export function possessiveName(name: string): string {
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) return "My";
  return /s$/i.test(clean) ? `${clean}’` : `${clean}’s`;
}

/** "Karma Came Hits" (founder, 2026-12-07): the member's own hits, named after them and renamed whenever they like. */
export function journalTitle(artistName: string): string {
  const clean = artistName.trim().replace(/\s+/g, " ");
  return clean ? `${clean} Hits` : "My Hits";
}

/** The title the first build gave a book, so a member's existing journal can be renamed onto the new default once. */
export function legacyJournalTitle(artistName: string): string {
  const owner = possessiveName(artistName);
  return owner === "My" ? "My Songwriting Journal" : `${owner} Songwriting Journal`;
}

export const SONG_STATUSES = [
  { id: "Idea", label: "Idea", className: "border-zinc-500/60 text-zinc-300" },
  { id: "In Progress", label: "In Progress", className: "border-[#4D8CFF] text-[#4D8CFF]" },
  { id: "Collab Active", label: "Collab Active", className: "border-[#FFD700] text-[#FFD700]" },
  {
    id: "Ready for Production",
    label: "Ready for Production",
    className: "border-emerald-400 text-emerald-300",
  },
  { id: "Finished", label: "Finished", className: "border-white bg-white text-black" },
] as const;
export type SongStatus = (typeof SONG_STATUSES)[number]["id"];

export function statusMeta(status: string) {
  return SONG_STATUSES.find((s) => s.id === status) ?? SONG_STATUSES[0];
}

/** The lyric document a page holds. A blank block is still a block: it gives the writer somewhere to type. */
export type LyricBlockType = "Verse" | "Pre-Chorus" | "Chorus" | "Bridge" | "Outro" | "Free";
export type LyricBlock = { id: string; type: LyricBlockType; text: string };
/** One played note of a piano idea: which key, when it starts and how long it rings, in milliseconds. */
export type PianoNote = { midi: number; at: number; dur: number };

/** A progression or a custom idea the member played on the reference piano, kept with the song's page. */
export type PianoIdea = {
  id: string;
  name: string;
  notes: PianoNote[];
  createdAt: string;
  /** The studio tone the writer chose; a saved loop replays in it (see `piano-tone.ts`). */
  tone?: PianoTone | undefined;
};

export const MAX_PIANO_IDEAS = 12;
export const MAX_PIANO_NOTES = 160;
/** A demo is a beat (or a looped piano idea) with up to twelve recorded stems over it. */
/**
 * The beat picker names extensions *and* `audio/*` (founder, 2026-12-07): an `audio/*` filter greys an MP3 out in
 * several system file pickers, so the list spells out every type a demo can store. The bucket accepts the same names.
 */
export const BEAT_FILE_ACCEPT = ".mp3,.m4a,.aac,.wav,.aiff,.aif,.flac,.ogg,.opus,.webm,audio/*";

/** A file is audio by its MIME type or, when the picker gives none, by its extension. */
export const BEAT_FILE_EXTENSION = /\.(mp3|m4a|aac|wav|aiff?|flac|ogg|opus|webm)$/i;

export const MAX_DEMO_STEMS = 12;
export const MAX_PIANO_LOOP_MINUTES = 15;

export type DemoBed =
  | {
      kind: "beat";
      label: string;
      key: string;
      /**
       * A beat picked from the store (founder, 2026-12-09): the row it came from, so the page keeps its link and the
       * export can check the license. `key` is empty for one of these, because the beat's audio is streamed from the
       * store and never copied into the writer's own bucket.
       */
      beatId?: string | undefined;
      producerId?: string | undefined;
      storeOwnerType?: "cta_label" | "independent" | undefined;
      bpm?: number | null | undefined;
      musicalKey?: string | undefined;
      previewUrl?: string | undefined;
      /** The page's license record for this beat; written to `journal_songs.license_status` on every save. */
      licenseStatus?: "licensed" | "unlicensed_draft" | undefined;
    }
  | { kind: "piano"; label: string; ideaId: string; loopMinutes: number };

export type DemoStem = {
  id: string;
  label: string;
  kind: "vocal" | "piano";
  key: string;
  durationSec: number;
  createdAt: string;
  /** The fader, 0–1.25 (125%). A vocal defaults to 1, the bed to 0.8 so the voice sits on top. */
  volume?: number | undefined;
  muted?: boolean | undefined;
  /** The vocal stem's FX preset (`demo-studio.ts`); a piano stem has none. */
  fx?: "raw" | "clean" | "warm" | "wide" | undefined;
  /** Milliseconds of latency at the head of the file, trimmed so the take lands on the beat. */
  offsetMs?: number | undefined;
};

export type SongDemo = { bed: DemoBed | null; stems: DemoStem[] };

export const EMPTY_DEMO: SongDemo = { bed: null, stems: [] };

/** Anything read back from the database goes through here, so a malformed demo cannot break the page. */
export function normalizeDemo(value: unknown): SongDemo {
  if (!value || typeof value !== "object") return EMPTY_DEMO;
  const raw = value as Record<string, unknown>;
  let bed: DemoBed | null = null;
  const rawBed = raw["bed"];
  if (rawBed && typeof rawBed === "object") {
    const b = rawBed as Record<string, unknown>;
    const beatId = typeof b["beatId"] === "string" ? b["beatId"].trim().slice(0, 80) : "";
    if (b["kind"] === "beat" && ((typeof b["key"] === "string" && b["key"].trim()) || beatId)) {
      const bpm = Number(b["bpm"]);
      bed = {
        kind: "beat",
        label:
          typeof b["label"] === "string" && b["label"].trim()
            ? b["label"].trim().slice(0, 120)
            : "Beat",
        key: typeof b["key"] === "string" ? b["key"].trim().slice(0, 500) : "",
        ...(beatId ? { beatId } : {}),
        ...(typeof b["producerId"] === "string" ? { producerId: b["producerId"].slice(0, 80) } : {}),
        ...(b["storeOwnerType"] === "cta_label" || b["storeOwnerType"] === "independent"
          ? { storeOwnerType: b["storeOwnerType"] }
          : {}),
        ...(Number.isFinite(bpm) && bpm > 0 ? { bpm } : {}),
        ...(typeof b["musicalKey"] === "string" ? { musicalKey: b["musicalKey"].slice(0, 20) } : {}),
        ...(typeof b["previewUrl"] === "string" && b["previewUrl"].startsWith("https://")
          ? { previewUrl: b["previewUrl"].slice(0, 2000) }
          : {}),
        ...(b["licenseStatus"] === "licensed" || b["licenseStatus"] === "unlicensed_draft"
          ? { licenseStatus: b["licenseStatus"] }
          : {}),
      };
    } else if (b["kind"] === "piano" && typeof b["ideaId"] === "string") {
      const minutes = Number(b["loopMinutes"]);
      bed = {
        kind: "piano",
        label:
          typeof b["label"] === "string" && b["label"].trim()
            ? b["label"].trim().slice(0, 120)
            : "Piano loop",
        ideaId: b["ideaId"].slice(0, 80),
        loopMinutes: Number.isFinite(minutes)
          ? Math.min(MAX_PIANO_LOOP_MINUTES, Math.max(1, Math.round(minutes)))
          : 2,
      };
    }
  }
  const stems: DemoStem[] = [];
  if (Array.isArray(raw["stems"])) {
    for (const item of raw["stems"]) {
      if (!item || typeof item !== "object") continue;
      const s = item as Record<string, unknown>;
      if (typeof s["key"] !== "string" || !s["key"].trim()) continue;
      const fx = s["fx"];
      const offset = Number(s["offsetMs"]);
      stems.push({
        id: typeof s["id"] === "string" && s["id"] ? s["id"] : `stem-${crypto.randomUUID()}`,
        label:
          typeof s["label"] === "string" && s["label"].trim()
            ? s["label"].trim().slice(0, 60)
            : "Stem",
        kind: s["kind"] === "piano" ? "piano" : "vocal",
        key: s["key"].trim().slice(0, 500),
        durationSec: Math.max(0, Math.min(3600, Math.round(Number(s["durationSec"]) || 0))),
        createdAt:
          typeof s["createdAt"] === "string" && s["createdAt"]
            ? s["createdAt"]
            : new Date().toISOString(),
        volume: Number.isFinite(Number(s["volume"]))
          ? Math.min(1.25, Math.max(0, Math.round(Number(s["volume"]) * 100) / 100))
          : undefined,
        muted: s["muted"] === true ? true : undefined,
        fx: fx === "clean" || fx === "warm" || fx === "wide" || fx === "raw" ? fx : undefined,
        offsetMs: Number.isFinite(offset)
          ? Math.min(300, Math.max(0, Math.round(offset)))
          : undefined,
      });
      if (stems.length >= MAX_DEMO_STEMS) break;
    }
  }
  return { bed, stems };
}

export type LyricsDoc = { blocks: LyricBlock[]; piano?: PianoIdea[]; demo?: SongDemo };

export const BLOCK_TYPES: LyricBlockType[] = ["Verse", "Pre-Chorus", "Chorus", "Bridge", "Outro"];

export function newBlock(type: LyricBlockType = "Verse", text = ""): LyricBlock {
  return { id: `blk-${crypto.randomUUID()}`, type, text };
}

export function emptyLyrics(): LyricsDoc {
  return { blocks: [newBlock("Verse")] };
}

/**
 * Piano ideas ride in the page's own document (`lyrics_json`) beside the lyric blocks, so one save keeps the words and
 * the progression together and the version snapshots carry both.
 */
export function normalizePianoIdeas(value: unknown): PianoIdea[] {
  if (!Array.isArray(value)) return [];
  const ideas: PianoIdea[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const notes: PianoNote[] = [];
    if (Array.isArray(row["notes"])) {
      for (const note of row["notes"]) {
        if (!note || typeof note !== "object") continue;
        const n = note as Record<string, unknown>;
        const midi = Number(n["midi"]);
        const at = Number(n["at"]);
        const dur = Number(n["dur"]);
        if (!Number.isFinite(midi) || midi < 21 || midi > 108) continue;
        if (!Number.isFinite(at) || at < 0 || at > 900_000) continue;
        if (!Number.isFinite(dur) || dur < 40 || dur > 30_000) continue;
        notes.push({ midi: Math.round(midi), at: Math.round(at), dur: Math.round(dur) });
        if (notes.length >= MAX_PIANO_NOTES) break;
      }
    }
    if (!notes.length) continue;
    notes.sort((a, b) => a.at - b.at);
    const name =
      typeof row["name"] === "string" && row["name"].trim()
        ? row["name"].trim().slice(0, 60)
        : "Piano idea";
    ideas.push({
      id: typeof row["id"] === "string" && row["id"] ? row["id"] : `idea-${crypto.randomUUID()}`,
      name,
      notes,
      createdAt:
        typeof row["createdAt"] === "string" && row["createdAt"]
          ? row["createdAt"]
          : new Date().toISOString(),
      tone: typeof row["tone"] === "string" ? normalizePianoTone(row["tone"]) : undefined,
    });
    if (ideas.length >= MAX_PIANO_IDEAS) break;
  }
  return ideas;
}

/** Anything read back from the database goes through here, so one malformed row cannot break the editor. */
export function normalizeLyrics(value: unknown): LyricsDoc {
  if (!value || typeof value !== "object") return emptyLyrics();
  const piano = normalizePianoIdeas((value as { piano?: unknown }).piano);
  const demo = normalizeDemo((value as { demo?: unknown }).demo);
  const extras = {
    ...(piano.length ? { piano } : {}),
    ...(demo.bed || demo.stems.length ? { demo } : {}),
  };
  const raw = (value as { blocks?: unknown }).blocks;
  if (!Array.isArray(raw)) return { ...emptyLyrics(), ...extras };
  const blocks: LyricBlock[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const type = BLOCK_TYPES.includes(row["type"] as LyricBlockType)
      ? (row["type"] as LyricBlockType)
      : "Free";
    blocks.push({
      id: typeof row["id"] === "string" && row["id"] ? row["id"] : `blk-${crypto.randomUUID()}`,
      type,
      text: typeof row["text"] === "string" ? row["text"] : "",
    });
  }
  return {
    blocks: blocks.length ? blocks : emptyLyrics().blocks,
    ...extras,
  };
}

export function lyricsToText(doc: LyricsDoc): string {
  return doc.blocks
    .map((b) => `[${b.type}]\n${b.text.trim()}`)
    .join("\n\n")
    .trim();
}

export function lyricsSearchText(value: unknown): string {
  return lyricsToText(normalizeLyrics(value)).toLowerCase();
}

/** A line's syllables, counted the way a songwriter counts them, not the dictionary's way. */
export function countSyllables(line: string): number {
  const words = line
    .toLowerCase()
    .replace(/[^a-z'\s-]/g, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
  let total = 0;
  for (const word of words) total += syllablesInWord(word);
  return total;
}

function syllablesInWord(word: string): number {
  const w = word.replace(/'/g, "");
  if (!w) return 0;
  // A short all-caps or one-letter word is one beat.
  if (w.length <= 2) return 1;
  const groups = w.match(/[aeiouy]+/g) ?? [];
  let count = groups.length;
  // A final silent e does not get its own beat ("love", "time"), unless it is the only vowel sound ("be", "the").
  if (/[^aeiou]e$/.test(w) && count > 1) count -= 1;
  // "-le" after a consonant is its own beat ("little", "trouble").
  if (/[^aeiou]le$/.test(w) && !/[aeiou]le$/.test(w)) count += 1;
  // "y" is a vowel only when the word has no other vowel group.
  if (count === 0) count = 1;
  return Math.max(1, count);
}

export function syllableLines(text: string): { text: string; syllables: number }[] {
  return text.split("\n").map((line) => ({ text: line, syllables: countSyllables(line) }));
}

/** A compact starter dictionary for the rhyme drawer; the song's own words are added by the caller. */
export const RHYME_WORDS = [
  "love",
  "above",
  "dove",
  "glove",
  "enough",
  "rough",
  "tough",
  "stuff",
  "trust",
  "dust",
  "must",
  "lust",
  "rush",
  "crush",
  "flush",
  "touch",
  "much",
  "such",
  "night",
  "light",
  "right",
  "sight",
  "tight",
  "flight",
  "bright",
  "fight",
  "might",
  "tonight",
  "ignite",
  "fire",
  "higher",
  "wire",
  "desire",
  "liar",
  "tired",
  "flyer",
  "time",
  "rhyme",
  "climb",
  "prime",
  "crime",
  "mine",
  "line",
  "shine",
  "sign",
  "design",
  "divine",
  "sky",
  "high",
  "why",
  "try",
  "fly",
  "goodbye",
  "eye",
  "alive",
  "arrive",
  "drive",
  "five",
  "survive",
  "thrive",
  "heart",
  "start",
  "part",
  "art",
  "smart",
  "apart",
  "dark",
  "spark",
  "mark",
  "park",
  "stars",
  "bars",
  "cars",
  "scars",
  "guitars",
  "rain",
  "pain",
  "chain",
  "frame",
  "same",
  "name",
  "flame",
  "game",
  "claim",
  "fame",
  "shame",
  "change",
  "strange",
  "range",
  "angel",
  "danger",
  "stranger",
  "dream",
  "scheme",
  "seem",
  "team",
  "beam",
  "stream",
  "cream",
  "scream",
  "queen",
  "scene",
  "mean",
  "clean",
  "green",
  "machine",
  "money",
  "honey",
  "sunny",
  "funny",
  "run",
  "one",
  "done",
  "none",
  "son",
  "young",
  "sung",
  "hung",
  "gun",
  "front",
  "world",
  "girl",
  "curl",
  "pearl",
  "swirl",
  "whirl",
  "word",
  "heard",
  "bird",
  "third",
  "road",
  "load",
  "code",
  "mode",
  "gold",
  "cold",
  "hold",
  "bold",
  "told",
  "sold",
  "old",
  "soul",
  "role",
  "whole",
  "goal",
  "control",
  "roll",
  "home",
  "alone",
  "phone",
  "stone",
  "bone",
  "zone",
  "throne",
  "known",
  "own",
  "grown",
  "shown",
  "flow",
  "glow",
  "slow",
  "low",
  "below",
  "shadow",
  "echo",
  "let",
  "get",
  "yet",
  "set",
  "bet",
  "debt",
  "regret",
  "forget",
  "upset",
  "met",
  "sweat",
  "threat",
  "head",
  "said",
  "dead",
  "bread",
  "instead",
  "friend",
  "end",
  "spend",
  "bend",
  "send",
  "trend",
  "pretend",
  "defend",
  "play",
  "day",
  "way",
  "say",
  "stay",
  "pray",
  "away",
  "today",
  "okay",
  "pay",
  "break",
  "take",
  "make",
  "wake",
  "shake",
  "fake",
  "mistake",
  "escape",
  "shape",
  "tape",
  "late",
  "wait",
  "fate",
  "gate",
  "hate",
  "great",
  "state",
  "faith",
  "space",
  "grace",
  "face",
  "place",
  "case",
  "chase",
  "race",
  "pace",
  "trace",
  "base",
  "music",
  "lose",
  "choose",
  "news",
  "blues",
  "views",
  "truth",
  "youth",
  "proof",
  "move",
  "groove",
  "smooth",
  "grow",
  "show",
  "know",
  "go",
  "so",
  "no",
  "hello",
  "radio",
  "studio",
  "solo",
];

const VOWELS = "aeiouy";

/** The sound from the last vowel group on, which is what a perfect rhyme shares. */
export function rhymeTail(word: string): string {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  let lastVowel = -1;
  for (let i = w.length - 1; i >= 0; i -= 1) {
    if (VOWELS.includes(w[i]!)) {
      lastVowel = i;
      break;
    }
  }
  if (lastVowel < 0) return w;
  let start = lastVowel;
  while (start > 0 && !VOWELS.includes(w[start - 1]!)) start -= 1;
  return w.slice(start);
}

export function perfectRhyme(a: string, b: string): boolean {
  const left = rhymeTail(a);
  const right = rhymeTail(b);
  return left.length > 1 && left === right;
}

export function slantRhyme(a: string, b: string): boolean {
  const left = rhymeTail(a);
  const right = rhymeTail(b);
  if (!left || !right || left === right) return false;
  const vowel = (s: string) => (s.match(/[aeiouy]+/) ?? [""])[0];
  return vowel(left) === vowel(right) || left.slice(-1) === right.slice(-1);
}

/** Perfect rhymes first, then the slants; the word itself and duplicates are left out. */
export function rhymesFor(
  word: string,
  extra: string[] = [],
): { perfect: string[]; slant: string[] } {
  const target = word.trim().toLowerCase();
  if (!target) return { perfect: [], slant: [] };
  const pool = [...new Set([...extra, ...RHYME_WORDS].map((w) => w.toLowerCase()))].filter(
    (w) => w && w !== target,
  );
  const perfect: string[] = [];
  const slant: string[] = [];
  for (const candidate of pool) {
    if (perfectRhyme(target, candidate)) perfect.push(candidate);
    else if (slantRhyme(target, candidate)) slant.push(candidate);
  }
  return { perfect: perfect.slice(0, 24), slant: slant.slice(0, 24) };
}

// ------------------------------------------------------------------ music theory

/** The twelve key names a writer picks, spelled the way those keys are written: Eb, Ab and Bb, not D#, G# and A#. */
export const ROOT_NOTES = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;
export type RootNote = (typeof ROOT_NOTES)[number];

export const SCALE_MODES = [
  "Major",
  "Natural Minor",
  "Harmonic Minor",
  "Melodic Minor",
  "Dorian",
  "Mixolydian",
  "Phrygian",
] as const;
export type ScaleMode = (typeof SCALE_MODES)[number];

export const GENRE_VOICINGS = [
  "Hip Hop",
  "Trap",
  "Boom Bap",
  "R&B",
  "Classic R&B",
  "Neo-Soul",
  "Afrocentric",
  "Pop",
  "Country",
  "Rock",
  "Classic Rock",
  "Soul",
  "Classical",
  "Afrobeats",
  "Latin",
  "Reggaeton",
  "K-Pop",
  "EDM",
  "Gospel",
] as const;
export type GenreVoicing = (typeof GENRE_VOICINGS)[number];

const SCALE_INTERVALS: Record<ScaleMode, number[]> = {
  Major: [0, 2, 4, 5, 7, 9, 11],
  "Natural Minor": [0, 2, 3, 5, 7, 8, 10],
  "Harmonic Minor": [0, 2, 3, 5, 7, 8, 11],
  "Melodic Minor": [0, 2, 3, 5, 7, 9, 11],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10],
  Phrygian: [0, 1, 3, 5, 7, 8, 10],
};

const PITCH_CLASS: Record<string, number> = {
  C: 0,
  "C#": 1,
  Db: 1,
  D: 2,
  "D#": 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  "E#": 5,
  F: 5,
  "F#": 6,
  Gb: 6,
  G: 7,
  "G#": 8,
  Ab: 8,
  A: 9,
  "A#": 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

/** The seven pitch classes a key uses, as semitones above the root. */
export function scaleSteps(root: RootNote, mode: ScaleMode): number[] {
  const base = PITCH_CLASS[root] ?? 0;
  return SCALE_INTERVALS[mode].map((i) => (base + i) % 12);
}

export function isInKey(midi: number, root: RootNote, mode: ScaleMode): boolean {
  return scaleSteps(root, mode).includes(midi % 12);
}

const BLACK = new Set([1, 3, 6, 8, 10]);
const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const LETTER_PCS = [0, 2, 4, 5, 7, 9, 11];

/**
 * The key's seven notes, spelled by degree: F# major's seventh is E# and its fourth is B#, never F and C, and
 * Gb major's fourth is Cb. Every chord pad and key label takes its name from here, so a key is written the way it is
 * named.
 */
function scaleSpelling(root: RootNote, mode: ScaleMode): Map<number, string> {
  const rootIndex = LETTERS.indexOf(root[0]?.toUpperCase() as (typeof LETTERS)[number]);
  const base = PITCH_CLASS[root] ?? 0;
  const spelled = new Map<number, string>();
  if (rootIndex < 0) return spelled;
  SCALE_INTERVALS[mode].forEach((step, degree) => {
    const letterIndex = (rootIndex + degree) % 7;
    const natural = LETTER_PCS[letterIndex]!;
    const pc = (base + step) % 12;
    let diff = (pc - natural + 12) % 12;
    if (diff > 6) diff -= 12;
    const mark = diff > 0 ? "#".repeat(diff) : "b".repeat(-diff);
    spelled.set(pc, `${LETTERS[letterIndex]}${mark}`);
  });
  return spelled;
}
const NOTE_LABEL = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_LABEL = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

/**
 * A flat key is spelled with flats: G minor is Gm, A°, Bb, Cm, Dm, Eb, F, never A# or D#. This picks the spelling for
 * the notes outside the key; the key's own seven notes come from `scaleSpelling`, by degree.
 */
function prefersFlats(root: RootNote, mode: ScaleMode): boolean {
  const pc = PITCH_CLASS[root] ?? 0;
  const minorish = [
    "Natural Minor",
    "Harmonic Minor",
    "Melodic Minor",
    "Dorian",
    "Phrygian",
  ].includes(mode);
  const flatRoots = minorish ? [7, 0, 5, 2, 10, 3, 8] : [5, 10, 3, 8, 1, 6];
  return flatRoots.includes(pc);
}

export function midiName(midi: number): string {
  return `${NOTE_LABEL[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** A full concert grand: A0 (MIDI 21) to C8 (MIDI 108), 52 white keys and 36 black ones. */
export const PIANO_FIRST_MIDI = 21;
export const PIANO_LAST_MIDI = 108;
export const PIANO_MIDDLE_C = 60;

/** The pitch class (0 = C) of a root, so the keybed can mark it. */
export function rootPitchClass(root: RootNote): number {
  return PITCH_CLASS[root] ?? 0;
}

/** Note names as the chosen key spells them: its seven notes by degree, the rest by the key's sharp/flat preference. */
export function keyNoteNames(root: RootNote, mode: ScaleMode): string[] {
  const names = [...(prefersFlats(root, mode) ? FLAT_LABEL : NOTE_LABEL)];
  for (const [pc, name] of scaleSpelling(root, mode)) names[pc] = name;
  return names;
}

/** Old pages saved D#, G# and A# before the picker named those keys Eb, Ab and Bb. */
const ROOT_ALIASES: Record<string, RootNote> = {
  "D#": "Eb",
  "G#": "Ab",
  "A#": "Bb",
  Db: "C#",
  Gb: "F#",
  Cb: "B",
  Fb: "E",
  "E#": "F",
  "B#": "C",
};

/** The picked key as a known root, mapping a legacy sharp name onto its flat equivalent and anything else to C. */
export function normalizeRoot(value: string | null | undefined): RootNote {
  const raw = (value ?? "").trim();
  if ((ROOT_NOTES as readonly string[]).includes(raw)) return raw as RootNote;
  return ROOT_ALIASES[raw] ?? "C";
}

/**
 * The key's signature on a piano: how many of its seven notes are black keys. C major and A natural minor use all
 * seven naturals, so every white key is already in the key and darkening the whole keybed says nothing.
 */
export function keySignature(
  root: RootNote,
  mode: ScaleMode,
): { accidentals: number; allNaturals: boolean } {
  const accidentals = scaleSteps(root, mode).filter((pc) => BLACK.has(pc)).length;
  return { accidentals, allNaturals: accidentals === 0 };
}

export function pianoKeys(): { midi: number; name: string; black: boolean }[] {
  const keys: { midi: number; name: string; black: boolean }[] = [];
  for (let midi = PIANO_FIRST_MIDI; midi <= PIANO_LAST_MIDI; midi += 1) {
    keys.push({ midi, name: midiName(midi), black: BLACK.has(midi % 12) });
  }
  return keys;
}

const SEVENTH_GENRES = new Set<GenreVoicing>([
  "R&B",
  "Classic R&B",
  "Neo-Soul",
  "Soul",
  "Gospel",
  "Afrocentric",
]);
const BASS_GENRES = new Set<GenreVoicing>(["Hip Hop", "Trap", "Boom Bap", "EDM"]);

export type ChordPad = {
  degree: number;
  roman: string;
  name: string;
  notes: number[];
};

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

function chordQuality(intervals: number[]): {
  suffix: string;
  minor: boolean;
  diminished: boolean;
} {
  const third = intervals[1]! - intervals[0]!;
  const fifth = intervals[2]! - intervals[0]!;
  if (third === 3 && fifth === 6) return { suffix: "°", minor: true, diminished: true };
  if (third === 4 && fifth === 8) return { suffix: "+", minor: false, diminished: false };
  if (third === 3) return { suffix: "m", minor: true, diminished: false };
  return { suffix: "", minor: false, diminished: false };
}

/**
 * Seven diatonic pads for a key. A genre that lives on sevenths gets the seventh; a bass-forward genre gets the root
 * doubled an octave down in `notes`, so one tap sounds like the records the writer is aiming at.
 */
/** The pads are voiced around middle C, so octave 4 is their home. */
export const PAD_BASE_OCTAVE = 4;

/**
 * Moves the pads to the octave the keybed is showing, so a progression can be played anywhere on the 88 keys. A note
 * that would leave A0–C8 is folded back inside it by octaves, so every pad still sounds at every octave.
 */
export function transposeChordPads(pads: ChordPad[], octave: number): ChordPad[] {
  const target = Math.max(0, Math.min(8, Math.round(octave)));
  const shift = (target - PAD_BASE_OCTAVE) * 12;
  if (shift === 0) return pads;
  return pads.map((pad) => {
    const notes = pad.notes.map((note) => {
      let moved = note + shift;
      while (moved > PIANO_LAST_MIDI) moved -= 12;
      while (moved < PIANO_FIRST_MIDI) moved += 12;
      return moved;
    });
    return { ...pad, notes: [...new Set(notes)].sort((a, b) => a - b) };
  });
}

export function buildChordPads(
  root: RootNote,
  mode: ScaleMode,
  genre: GenreVoicing = "Hip Hop",
): ChordPad[] {
  const steps = SCALE_INTERVALS[mode];
  const rootPc = PITCH_CLASS[root] ?? 0;
  const labels = keyNoteNames(root, mode);
  const seventh = SEVENTH_GENRES.has(genre);
  const bass = BASS_GENRES.has(genre);
  const pads: ChordPad[] = [];
  for (let degree = 0; degree < 7; degree += 1) {
    const pick = (offset: number) => {
      const index = degree + offset;
      const octave = Math.floor(index / 7) * 12;
      return steps[index % 7]! + octave;
    };
    const intervals = [pick(0), pick(2), pick(4), ...(seventh ? [pick(6)] : [])];
    const quality = chordQuality(intervals);
    const chordRoot = rootPc + intervals[0]!;
    const suffix = seventh
      ? quality.diminished
        ? "7♭5"
        : quality.minor
          ? "m7"
          : "maj7"
      : quality.suffix;
    const name = `${labels[((chordRoot % 12) + 12) % 12]}${suffix}`;
    const roman = `${quality.minor ? ROMAN[degree]!.toLowerCase() : ROMAN[degree]}${
      seventh ? "7" : ""
    }${quality.diminished ? "°" : ""}`;
    const voiced = [60 + chordRoot, ...intervals.slice(1).map((i) => 60 + rootPc + i)];
    if (bass) voiced.push(48 + chordRoot);
    pads.push({ degree, roman, name, notes: [...new Set(voiced)].sort((a, b) => a - b) });
  }
  return pads;
}

// ------------------------------------------------------------------ invites & money

export function validShare(share: number): boolean {
  return Number.isFinite(share) && share >= 0 && share <= SHARE_TOTAL;
}

export function sharesFit(shares: number[]): boolean {
  return shares.every(validShare) && shares.reduce((sum, n) => sum + n, 0) <= SHARE_TOTAL;
}

export function formatCents(cents: number): string {
  return `$${(Math.max(0, cents) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

import { shopTier, tierPriceCents } from "./beat-sales";

export const LICENSE_LABELS = {
  non_exclusive: "Non-exclusive",
  limited_non_exclusive: "Limited non-exclusive",
  exclusive: "Exclusive",
  trackout: "Trackout",
} as const;
export type LicenseType = keyof typeof LICENSE_LABELS;

export const DEAL_STATUS_LABELS = {
  pending: "Offer sent",
  countered: "Countered",
  accepted_awaiting_payment: "Accepted · awaiting payment",
  escrow_funded: "Funds in escrow",
  stems_uploaded: "Stems delivered",
  completed: "Completed",
  declined: "Declined",
} as const;
export type DealStatus = keyof typeof DEAL_STATUS_LABELS;

export function dealStatusLabel(status: string): string {
  return DEAL_STATUS_LABELS[status as DealStatus] ?? status;
}

/**
 * The four license tiers (founder, 2026-12-09), named the way a buyer reads them. `trackout` is the old third tier and
 * now reads as Limited Exclusive, so an order saved before the change keeps its label.
 */
export const BEAT_TIER_LABELS = {
  non_exclusive: "Non-Exclusive lease",
  limited_non_exclusive: "Limited Non-Exclusive lease",
  limited_exclusive: "Limited Exclusive lease",
  exclusive: "Exclusive",
  trackout: "Limited Exclusive lease",
} as const;
export type BeatTier = keyof typeof BEAT_TIER_LABELS;

/** The listed price of a tier; the rules (and the old `trackout` column) live in `beat-sales.ts`. */
export function beatPrice(b: Parameters<typeof tierPriceCents>[0], tier: BeatTier): number {
  return tierPriceCents(b, shopTier(tier)) ?? 0;
}

/** The invite link the email and the copy button share. */
export function journalInvitePath(token: string): string {
  return `/journal/invite/${token}`;
}
