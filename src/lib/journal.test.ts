import { describe, expect, it } from "vitest";
import {
  buildChordPads,
  countSyllables,
  formatCents,
  isInKey,
  journalTitle,
  lyricsToText,
  normalizeLyrics,
  perfectRhyme,
  possessiveName,
  rhymesFor,
  slantRhyme,
  validShare,
  beatPrice,
  coverLuminance,
  journalCoverFromHex,
  normalizeCoverHex,
  WEEKDAY_CIRCLES,
  weekdayLetterFromIndex,
  WEEKDAY_NAMES,
  weekdayIndexFromStored,
  type RootNote,
  type ScaleMode,
} from "./journal";

describe("the journal title", () => {
  it("uses the possessive a name actually takes", () => {
    expect(possessiveName("Karma")).toBe("Karma’s");
    expect(possessiveName("Chris")).toBe("Chris’");
    expect(possessiveName("James")).toBe("James’");
    expect(journalTitle("Karma")).toBe("Karma’s Songwriting Journal");
    expect(journalTitle("  ")).toBe("My Songwriting Journal");
  });
});

describe("the lyric document", () => {
  it("keeps blank pages usable and refuses a malformed row", () => {
    expect(normalizeLyrics(null).blocks).toHaveLength(1);
    const doc = normalizeLyrics({
      blocks: [
        { id: "a", type: "Verse", text: "Line one" },
        { id: "b", type: "Not a type", text: "Line two" },
      ],
    });
    expect(doc.blocks.map((b) => b.type)).toEqual(["Verse", "Free"]);
    expect(lyricsToText(doc)).toContain("[Verse]");
  });
});

describe("the key and chord engine", () => {
  it("spells G minor the way the spec does", () => {
    const pads = buildChordPads("G", "Natural Minor", "Hip Hop");
    expect(pads.map((p) => p.name)).toEqual(["Gm", "A°", "Bb", "Cm", "Dm", "Eb", "F"]);
  });

  it("adds sevenths for neo-soul without losing the seven pads", () => {
    const pads = buildChordPads("G", "Natural Minor", "Neo-Soul");
    expect(pads).toHaveLength(7);
    expect(pads[0]!.name).toBe("Gm7");
  });

  it("knows which piano keys belong to the key", () => {
    // G minor: G, A, Bb, C, D, Eb, F. B natural is out, C and A are in.
    expect(isInKey(59, "G", "Natural Minor")).toBe(false); // B3
    expect(isInKey(60, "G", "Natural Minor")).toBe(true); // C4
    expect(isInKey(69, "G", "Natural Minor")).toBe(true); // A4
  });

  it("covers every root and mode without a gap", () => {
    const modes = [
      "Major",
      "Natural Minor",
      "Harmonic Minor",
      "Melodic Minor",
      "Dorian",
      "Mixolydian",
      "Phrygian",
    ] as ScaleMode[];
    for (const root of ["C", "F#", "B"] as RootNote[]) {
      for (const mode of modes) expect(buildChordPads(root, mode, "Pop")).toHaveLength(7);
    }
  });
});

describe("writing helpers", () => {
  it("counts the beats a writer hears", () => {
    expect(countSyllables("love")).toBe(1);
    expect(countSyllables("little")).toBe(2);
    expect(countSyllables("beautiful")).toBe(3);
    expect(countSyllables("")).toBe(0);
  });

  it("separates a perfect rhyme from a slant", () => {
    expect(perfectRhyme("love", "above")).toBe(true);
    expect(slantRhyme("love", "gone")).toBe(true);
    const rhymes = rhymesFor("love");
    expect(rhymes.perfect).toContain("above");
    expect(rhymes.perfect).not.toContain("love");
  });
});

describe("deals and licenses", () => {
  it("keeps a share inside the composition", () => {
    expect(validShare(0)).toBe(true);
    expect(validShare(100)).toBe(true);
    expect(validShare(101)).toBe(false);
    expect(validShare(Number.NaN)).toBe(false);
  });

  it("prices each tier from its own column", () => {
    const beat = {
      non_exclusive_price_cents: 2999,
      trackout_price_cents: 9999,
      exclusive_price_cents: 49900,
    };
    expect(beatPrice(beat, "non_exclusive")).toBe(2999);
    expect(beatPrice(beat, "trackout")).toBe(9999);
    expect(beatPrice(beat, "exclusive")).toBe(49900);
    expect(formatCents(50000)).toBe("$500.00");
  });
});

describe("the day tracker", () => {
  it("keeps Tuesday and Thursday apart, though both are drawn T", () => {
    expect(WEEKDAY_CIRCLES[1]).toBe("T");
    expect(WEEKDAY_CIRCLES[3]).toBe("T");
    expect(WEEKDAY_NAMES[1]).toBe("Tuesday");
    expect(WEEKDAY_NAMES[3]).toBe("Thursday");
    expect(weekdayIndexFromStored("1")).toBe(1);
    expect(weekdayIndexFromStored("3")).toBe(3);
  });

  it("reads an older letter as the first day with that letter", () => {
    expect(weekdayIndexFromStored("M")).toBe(0);
    expect(weekdayIndexFromStored("T")).toBe(1);
    expect(weekdayIndexFromStored("s")).toBe(5);
  });

  it("ignores anything that is not a day", () => {
    expect(weekdayIndexFromStored(null)).toBeNull();
    expect(weekdayIndexFromStored("")).toBeNull();
    expect(weekdayIndexFromStored("7")).toBeNull();
    expect(weekdayIndexFromStored("q")).toBeNull();
  });
});

describe("a cover in your own colour", () => {
  it("accepts only a six-digit hex colour", () => {
    expect(normalizeCoverHex("#aabbcc")).toBe("#AABBCC");
    expect(normalizeCoverHex(" #112233 ")).toBe("#112233");
    expect(normalizeCoverHex("#abc")).toBeNull();
    expect(normalizeCoverHex("red")).toBeNull();
    expect(normalizeCoverHex(null)).toBeNull();
  });

  it("keeps the ink readable on a light and on a dark cover", () => {
    const light = journalCoverFromHex("#F4E3B2");
    const dark = journalCoverFromHex("#12223A");
    expect(coverLuminance(light.cover)).toBeGreaterThan(0.42);
    expect(coverLuminance(dark.cover)).toBeLessThan(0.42);
    expect(light.ink).toBe("#121212");
    expect(dark.ink).toBe("#F5F3EE");
    expect(light.stitch).not.toBe(light.cover);
    expect(light.paper).toContain("#F4E3B2");
  });

  it("falls back to the obsidian colour when nothing usable is saved", () => {
    expect(journalCoverFromHex("nope").cover).toBe("#0B0B0B");
    expect(journalCoverFromHex(null).cover).toBe("#0B0B0B");
  });
});

describe("the day saved for the database", () => {
  it("writes an index, and can fall back to the older letter", () => {
    expect(weekdayLetterFromIndex(1)).toBe("T");
    expect(weekdayLetterFromIndex(3)).toBe("T");
    expect(weekdayLetterFromIndex(null)).toBeNull();
    expect(weekdayLetterFromIndex(9)).toBeNull();
  });
});
