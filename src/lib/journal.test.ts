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
