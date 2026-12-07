import { describe, expect, it } from "vitest";
import {
  BLUETOOTH_LATENCY_MS,
  BED_DEFAULT_VOLUME,
  audibleTrackIds,
  clampVolume,
  demoTakeName,
  encodeWav,
  normalizeLatencyMs,
  normalizeMicGain,
  trackGain,
  vocalConstraints,
  wavBytes,
  waveformPeaks,
  DEFAULTS,
} from "./demo-studio";

describe("the demo mixer", () => {
  it("keeps a fader between silence and 125%, and defaults a broken one to full", () => {
    expect(clampVolume(0)).toBe(0);
    expect(clampVolume(2)).toBe(1.25);
    expect(clampVolume(-3)).toBe(0);
    expect(clampVolume("nonsense")).toBe(1);
  });

  it("sounds every unmuted track until one is soloed", () => {
    const tracks = [
      { id: "bed", volume: 0.8, muted: false, solo: false },
      { id: "a", volume: 1, muted: false, solo: false },
      { id: "b", volume: 1, muted: false, solo: true },
    ];
    // With no solo every unmuted track is heard.
    expect([...audibleTrackIds(tracks.map((t) => ({ ...t, solo: false })))]).toEqual([
      "bed",
      "a",
      "b",
    ]);
    // A solo takes the mix: the bed is not heard while a stem is soloed, muted or not.
    expect([...audibleTrackIds(tracks)]).toEqual(["b"]);
    expect([...audibleTrackIds(tracks.map((t) => ({ ...t, muted: t.id === "a" })))]).toEqual(["b"]);
  });

  it("silences a muted track even when it is the one soloed", () => {
    const tracks = [
      { id: "bed", volume: BED_DEFAULT_VOLUME, muted: false, solo: false },
      { id: "a", volume: 1, muted: true, solo: true },
    ];
    const audible = audibleTrackIds(tracks);
    expect([...audible]).toEqual([]);
    expect(trackGain(tracks[1]!, audible)).toBe(0);
    expect(trackGain(tracks[0]!, audible)).toBe(0);
  });

  it("gives the bed its own fader below a vocal's", () => {
    const audible = new Set(["bed", "a"]);
    expect(
      trackGain({ id: "bed", volume: BED_DEFAULT_VOLUME, muted: false, solo: false }, audible),
    ).toBe(0.8);
    expect(trackGain({ id: "a", volume: 1, muted: false, solo: false }, audible)).toBe(1);
  });
});

describe("the sync offset", () => {
  it("stays between 0 and 300 ms and rounds to a whole millisecond", () => {
    expect(normalizeLatencyMs(-20)).toBe(0);
    expect(normalizeLatencyMs(900)).toBe(300);
    expect(normalizeLatencyMs("140.6")).toBe(141);
    expect(normalizeLatencyMs(undefined)).toBe(0);
  });

  it("offers 140 ms for Bluetooth", () => {
    expect(BLUETOOTH_LATENCY_MS).toBe(140);
  });
});

describe("the microphone", () => {
  it("asks for the raw microphone, not the call-processing chain", () => {
    const constraints = vocalConstraints(false);
    expect(constraints.echoCancellation).toBe(false);
    expect(constraints.noiseSuppression).toBe(false);
    expect(constraints.autoGainControl).toBe(false);
    expect(constraints.channelCount).toBe(1);
  });

  it("turns on echo cancellation only in speaker mode", () => {
    expect(vocalConstraints(true).echoCancellation).toBe(true);
    expect(vocalConstraints(true).noiseSuppression).toBe(false);
  });

  it("keeps the input gain between 1x and 4x and defaults to 1.8", () => {
    expect(normalizeMicGain(0.2)).toBe(1);
    expect(normalizeMicGain(9)).toBe(4);
    expect(normalizeMicGain(undefined)).toBe(DEFAULTS.micGain);
  });
});

describe("the exported demo", () => {
  it("names the file after the song", () => {
    expect(demoTakeName("Karma Came Hits")).toBe("Karma Came Hits (full demo)");
    expect(demoTakeName("  ")).toBe("Demo (full demo)");
    expect(demoTakeName("Night/Drive: v2")).toBe("Night Drive v2 (full demo)");
  });

  it("writes a 16-bit stereo WAV header at the render's sample rate", () => {
    const frames = 4;
    const buffer = {
      numberOfChannels: 2,
      length: frames,
      sampleRate: 48000,
      getChannelData: () => new Float32Array(frames),
      duration: frames / 48000,
    } as unknown as AudioBuffer;
    expect(encodeWav(buffer).type).toBe("audio/wav");
    const bytes = wavBytes(buffer);
    expect(bytes.byteLength).toBe(44 + frames * 2 * 2);
    const view = new DataView(bytes);
    const text = (offset: number) => String.fromCharCode(...new Uint8Array(bytes, offset, 4));
    expect(text(0)).toBe("RIFF");
    expect(text(8)).toBe("WAVE");
    expect(text(36)).toBe("data");
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint16(34, true)).toBe(16);
  });
});

describe("the studio lane waveform", () => {
  const buffer = (samples: number[]) => ({
    length: samples.length,
    getChannelData: () => Float32Array.from(samples),
  });

  it("draws a loud slice tall and a quiet slice short", () => {
    const peaks = waveformPeaks(buffer([0.9, 0.9, 0.9, 0.9, 0.02, 0.02, 0.02, 0.02]), 2);
    expect(peaks).toHaveLength(2);
    expect(peaks[0]).toBe(1);
    expect(peaks[1]!).toBeGreaterThan(0.05);
    expect(peaks[1]!).toBeLessThan(0.2);
  });

  it("keeps a slice visible rather than drawing a zero-height bar", () => {
    for (const value of waveformPeaks(buffer(new Array(144).fill(0)), 72)) {
      expect(value).toBeGreaterThanOrEqual(0.08);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it("always fills the lane with the number of bars asked for", () => {
    const samples = new Array(1000).fill(0).map((_, index) => Math.sin(index / 9));
    expect(waveformPeaks(buffer(samples), 36)).toHaveLength(36);
    expect(waveformPeaks(buffer(samples))).toHaveLength(72);
  });
});
