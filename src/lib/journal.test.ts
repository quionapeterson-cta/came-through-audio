import { describe, expect, it } from "vitest";
import {
  BEAT_FILE_ACCEPT,
  BEAT_FILE_EXTENSION,
  buildChordPads,
  countSyllables,
  formatCents,
  isInKey,
  journalTitle,
  keyNoteNames,
  normalizeRoot,
  keySignature,
  rootPitchClass,
  transposeChordPads,
  legacyJournalTitle,
  normalizeDemo,
  lyricsToText,
  normalizeLyrics,
  normalizePianoIdeas,
  pianoKeys,
  perfectRhyme,
  possessiveName,
  rhymesFor,
  slantRhyme,
  validShare,
  beatPrice,
  coverLuminance,
  journalCoverFromHex,
  normalizeCoverHex,
  nextCoverSwatches,
  savedCoverSwatches,
  WEEKDAY_CIRCLES,
  weekdayLetterFromIndex,
  WEEKDAY_NAMES,
  weekdayIndexFromStored,
  type GenreVoicing,
  type RootNote,
  type ScaleMode,
} from "./journal";

describe("the journal title", () => {
  it("uses the possessive a name actually takes", () => {
    expect(possessiveName("Karma")).toBe("Karma’s");
    expect(possessiveName("Chris")).toBe("Chris’");
    expect(possessiveName("James")).toBe("James’");
    expect(journalTitle("Karma Came")).toBe("Karma Came Hits");
    expect(journalTitle("  ")).toBe("My Hits");
    expect(legacyJournalTitle("Karma Came")).toBe("Karma Came’s Songwriting Journal");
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

  it("keeps every chord pad — and the root an octave below it — on the 88-key piano", () => {
    // Pads play through the same sampled grand as the keys, so no voicing may fall outside A0–C8
    // (or below A0 once the pad adds its root an octave down, the way the piano plays it).
    const modes = [
      "Major",
      "Natural Minor",
      "Harmonic Minor",
      "Melodic Minor",
      "Dorian",
      "Mixolydian",
      "Phrygian",
    ] as ScaleMode[];
    const roots = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] as RootNote[];
    const genres = ["Pop", "Hip Hop", "Neo-Soul", "Gospel", "R&B"] as GenreVoicing[];
    for (const root of roots)
      for (const mode of modes)
        for (const genre of genres)
          for (const pad of buildChordPads(root, mode, genre)) {
            expect(pad.notes[0]! - 12).toBeGreaterThanOrEqual(21);
            expect(Math.min(...pad.notes) - 12).toBeGreaterThanOrEqual(21);
            expect(Math.max(...pad.notes)).toBeLessThanOrEqual(108);
          }
  });

  it("marks the key's signature, and knows when every note is a natural", () => {
    expect(keySignature("C", "Major")).toEqual({ accidentals: 0, allNaturals: true });
    expect(keySignature("A", "Natural Minor")).toEqual({ accidentals: 0, allNaturals: true });
    expect(keySignature("G", "Major")).toEqual({ accidentals: 1, allNaturals: false });
    expect(keySignature("C#", "Major").accidentals).toBe(5);
    expect(rootPitchClass("C")).toBe(0);
    expect(rootPitchClass("C#")).toBe(1);
  });

  it("spells note names the way the chosen key does", () => {
    expect(keyNoteNames("C", "Major")[1]).toBe("C#");
    expect(keyNoteNames("F", "Major")[10]).toBe("Bb");
    expect(keyNoteNames("G", "Natural Minor")[3]).toBe("Eb");
    expect(keyNoteNames("D", "Major")[1]).toBe("C#");
    // A sharp root stays sharp, so the keybed never says Gb under a control that says F#.
    expect(keyNoteNames("F#", "Major")[6]).toBe("F#");
    // The key is spelled by degree: F# major's seventh is E#, and C# major's seventh is B#.
    expect(keyNoteNames("F#", "Major")[5]).toBe("E#");
    expect(keyNoteNames("F#", "Major")[11]).toBe("B");
    expect(keyNoteNames("C#", "Major")[0]).toBe("B#");
    expect(buildChordPads("F#", "Major", "Hip Hop").map((p) => p.name)).toEqual([
      "F#",
      "G#m",
      "A#m",
      "B",
      "C#",
      "D#m",
      "E#°",
    ]);
  });

  it("names the twelve keys the way they are written", () => {
    expect(normalizeRoot("D#")).toBe("Eb");
    expect(normalizeRoot("G#")).toBe("Ab");
    expect(normalizeRoot("A#")).toBe("Bb");
    expect(normalizeRoot("Db")).toBe("C#");
    expect(normalizeRoot("Bb")).toBe("Bb");
    expect(normalizeRoot("")).toBe("C");
    expect(buildChordPads("Eb", "Major", "Hip Hop").map((p) => p.name)).toEqual([
      "Eb",
      "Fm",
      "Gm",
      "Ab",
      "Bb",
      "Cm",
      "D°",
    ]);
    expect(keyNoteNames("Eb", "Major")[8]).toBe("Ab");
  });

  it("moves the pads to the keybed's octave and keeps every note on the 88 keys", () => {
    const home = buildChordPads("C", "Major", "Hip Hop");
    expect(transposeChordPads(home, 4)).toBe(home);
    expect(transposeChordPads(home, 5)[0]!.notes).toEqual(home[0]!.notes.map((n) => n + 12));
    for (const octave of [0, 1, 2, 3, 5, 6, 7, 8]) {
      for (const pad of transposeChordPads(home, octave)) {
        expect(Math.min(...pad.notes)).toBeGreaterThanOrEqual(21);
        expect(Math.max(...pad.notes)).toBeLessThanOrEqual(108);
      }
    }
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

  it("keeps one saved swatch per colour, newest pick first, three at most", () => {
    // The same colour saved twice is one swatch, whatever its letter case (founder, 2026-12-07).
    expect(savedCoverSwatches(["#aabbcc", "#AABBCC", "#112233"])).toEqual(["#AABBCC", "#112233"]);
    expect(savedCoverSwatches(["#111111", "#222222", "#333333", "#444444"])).toEqual([
      "#111111",
      "#222222",
      "#333333",
    ]);
    expect(savedCoverSwatches(["red", null, "#abcdef"])).toEqual(["#ABCDEF"]);
    expect(nextCoverSwatches(["#AABBCC"], "#aabbcc")).toEqual(["#AABBCC"]);
    expect(nextCoverSwatches(["#AABBCC", "#112233"], "#445566")).toEqual([
      "#445566",
      "#AABBCC",
      "#112233",
    ]);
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

describe("the 88-key reference piano", () => {
  it("runs from A0 to C8 with a full grand's keys", () => {
    const keys = pianoKeys();
    expect(keys).toHaveLength(88);
    expect(keys[0]!.midi).toBe(21);
    expect(keys[87]!.midi).toBe(108);
    expect(keys.filter((key) => !key.black)).toHaveLength(52);
    expect(keys.filter((key) => key.black)).toHaveLength(36);
    expect(keys.find((key) => key.midi === 60)!.name).toBe("C4");
  });
});

describe("piano ideas on the page", () => {
  it("reads back only real notes and keeps them in time order", () => {
    const ideas = normalizePianoIdeas([
      {
        id: "one",
        name: "  verse lift  ",
        createdAt: "2026-12-07T00:00:00.000Z",
        notes: [
          { midi: 64, at: 900, dur: 300 },
          { midi: 60, at: 0, dur: 400 },
          { midi: 200, at: 0, dur: 400 },
          { midi: 62, at: -5, dur: 400 },
          { midi: 65, at: 0, dur: 1 },
        ],
      },
    ]);
    expect(ideas).toHaveLength(1);
    expect(ideas[0]!.name).toBe("verse lift");
    expect(ideas[0]!.notes.map((note) => note.midi)).toEqual([60, 64]);
  });

  it("keeps the studio tone with the idea, and reads a bad one as the Steinway", () => {
    const [kept] = normalizePianoIdeas([
      { id: "i1", name: "Hook", tone: "felt", notes: [{ midi: 60, at: 0, dur: 300 }] },
    ]);
    expect(kept!.tone).toBe("felt");
    const [odd] = normalizePianoIdeas([
      { id: "i2", name: "Hook", tone: "jazz", notes: [{ midi: 60, at: 0, dur: 300 }] },
    ]);
    expect(odd!.tone).toBe("steinway");
    const [bare] = normalizePianoIdeas([
      { id: "i3", name: "Hook", notes: [{ midi: 60, at: 0, dur: 300 }] },
    ]);
    expect(bare!.tone).toBeUndefined();
  });

  it("drops an idea with no playable notes", () => {
    expect(normalizePianoIdeas([{ name: "empty", notes: [] }])).toEqual([]);
    expect(normalizePianoIdeas("nope")).toEqual([]);
  });

  it("survives a lyric save and read", () => {
    const doc = normalizeLyrics({
      blocks: [{ id: "b1", type: "Verse", text: "line" }],
      piano: [{ id: "i1", name: "Hook", notes: [{ midi: 60, at: 0, dur: 300 }] }],
    });
    expect(doc.blocks[0]!.text).toBe("line");
    expect(doc.piano?.[0]?.name).toBe("Hook");
    expect(normalizeLyrics(doc).piano).toHaveLength(1);
  });
});

describe("a journal's demo", () => {
  it("keeps a beat bed and drops stems with no file", () => {
    const demo = normalizeDemo({
      bed: { kind: "beat", label: "  night drive  ", key: "user/song/beat.mp3" },
      stems: [
        {
          id: "s1",
          label: "Lead",
          kind: "vocal",
          key: "user/song/a.webm",
          durationSec: 62,
          createdAt: "2026-12-07T00:00:00.000Z",
        },
        { id: "s2", label: "No file", kind: "vocal", key: "", durationSec: 3 },
      ],
    });
    expect(demo.bed).toMatchObject({ kind: "beat", label: "night drive" });
    expect(demo.stems.map((stem) => stem.id)).toEqual(["s1"]);
    expect(demo.stems[0]!.durationSec).toBe(62);
  });

  it("clamps a piano loop to fifteen minutes and defaults it to two", () => {
    expect(
      normalizeDemo({ bed: { kind: "piano", label: "Loop", ideaId: "i1", loopMinutes: 99 } }).bed,
    ).toMatchObject({ kind: "piano", loopMinutes: 15 });
    expect(
      normalizeDemo({ bed: { kind: "piano", label: "Loop", ideaId: "i1", loopMinutes: "nope" } })
        .bed,
    ).toMatchObject({ loopMinutes: 2 });
  });

  it("reads an empty or malformed demo as no demo", () => {
    expect(normalizeDemo(null)).toEqual({ bed: null, stems: [] });
    expect(normalizeDemo({ bed: { kind: "beat" }, stems: "x" })).toEqual({ bed: null, stems: [] });
  });
});

describe("beat files", () => {
  it("names an MP3 by extension as well as by type, so a picker can offer it", () => {
    // An `audio/*` filter greys an MP3 out in several system pickers (founder, 2026-12-07).
    expect(BEAT_FILE_ACCEPT).toContain(".mp3");
    expect(BEAT_FILE_ACCEPT).toContain("audio/*");
    expect(BEAT_FILE_EXTENSION.test("beat.mp3")).toBe(true);
  });

  it("accepts the files a beat arrives as", () => {
    for (const name of [
      "a.mp3",
      "a.wav",
      "a.m4a",
      "a.aiff",
      "a.flac",
      "a.ogg",
      "a.opus",
      "a.webm",
    ]) {
      expect(BEAT_FILE_EXTENSION.test(name)).toBe(true);
    }
    expect(BEAT_FILE_EXTENSION.test("lyrics.pdf")).toBe(false);
  });
});
