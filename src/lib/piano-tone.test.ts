import { describe, expect, it } from "vitest";
import {
  DEFAULT_PIANO_TONE,
  GLUE_SETTINGS,
  PIANO_TONES,
  TONE_SETTINGS,
  normalizePianoTone,
  panForMidi,
  toneLabel,
} from "./piano-tone";
import {
  SAMPLE_LAST_MIDI,
  SAMPLE_FIRST_MIDI,
  noteName,
  sampleFor,
  sampleUrls,
} from "./piano-samples";

describe("the piano's studio tones", () => {
  it("offers the four presets, opening on the Steinway", () => {
    expect(PIANO_TONES.map((tone) => tone.id)).toEqual(["steinway", "felt", "dark", "bright"]);
    expect(DEFAULT_PIANO_TONE).toBe("steinway");
    expect(toneLabel("felt")).toBe("Warm Felt / Soul");
  });

  it("keeps every preset to the studio's own numbers", () => {
    expect(TONE_SETTINGS.steinway).toMatchObject({
      lowShelfHz: 180,
      lowShelfGainDb: 2,
      reverbSeconds: 1.6,
      reverbWet: 0.15,
    });
    expect(TONE_SETTINGS.felt).toMatchObject({
      lowpassHz: 2800,
      lowShelfHz: 220,
      lowShelfGainDb: 3,
    });
    expect(TONE_SETTINGS.dark).toMatchObject({
      lowpassHz: 3500,
      lowShelfHz: 140,
      lowShelfGainDb: 3.5,
    });
    expect(TONE_SETTINGS.bright).toMatchObject({
      highShelfHz: 4500,
      highShelfGainDb: 3,
      highpassHz: 90,
    });
  });

  it("shares one gentle glue compressor across the presets", () => {
    expect(GLUE_SETTINGS).toEqual({
      threshold: -16,
      knee: 10,
      ratio: 2.5,
      attack: 0.015,
      release: 0.2,
    });
  });

  it("reads an unknown tone as the default rather than breaking a saved idea", () => {
    expect(normalizePianoTone("felt")).toBe("felt");
    expect(normalizePianoTone("jazz")).toBe("steinway");
    expect(normalizePianoTone(null)).toBe("steinway");
  });
});

describe("the pianist's perspective", () => {
  it("puts the bass a little left and the treble a little right, never past a quarter", () => {
    expect(panForMidi(21)).toBe(-0.25);
    expect(panForMidi(108)).toBe(0.25);
    expect(panForMidi(60)).toBe(0);
    expect(panForMidi(48)).toBeLessThan(0);
    expect(panForMidi(72)).toBeGreaterThan(0);
  });
});

describe("the sampled grand", () => {
  it("names notes the way the soundfont does", () => {
    expect(noteName(21)).toBe("A0");
    expect(noteName(60)).toBe("C4");
    expect(noteName(61)).toBe("Db4");
    expect(noteName(108)).toBe("C8");
  });

  it("plays the nearest sample, at most a semitone or two away", () => {
    expect(sampleFor(21)).toEqual({ midi: 21, rate: 1 });
    const sharp = sampleFor(23);
    expect(sharp.midi).toBe(24);
    expect(sharp.rate).toBeCloseTo(0.944, 3);
    expect(Math.abs(sampleFor(35).rate - 1)).toBeLessThan(0.13);
  });

  it("covers all 88 keys with one sample every three semitones", () => {
    const urls = sampleUrls();
    expect(urls[0]).toContain("/A0.mp3");
    expect(urls.at(-1)).toContain(`${noteName(SAMPLE_LAST_MIDI)}.mp3`);
    expect(urls.length).toBe(Math.ceil((SAMPLE_LAST_MIDI - SAMPLE_FIRST_MIDI) / 3) + 1);
    expect(urls.every((url) => url.startsWith("https://"))).toBe(true);
  });
});
