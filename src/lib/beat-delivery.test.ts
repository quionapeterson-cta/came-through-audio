import { describe, expect, it } from "vitest";
import {
  BEAT_FILES,
  BEAT_FILE_MAX_BYTES,
  beatDownloadFiles,
  beatFileKeyAllowed,
  beatFileKind,
  beatFileTypeAllowed,
} from "./beat-delivery";

describe("what a beat licence delivers", () => {
  it("gives a Non-Exclusive lease the MP3 only", () => {
    expect(beatDownloadFiles("non_exclusive")).toEqual(["mp3"]);
  });

  // The founder's rule (2026-12-09): Limited Non-Exclusive is the WAV alone, with no MP3.
  it("gives a Limited Non-Exclusive lease the WAV only", () => {
    expect(beatDownloadFiles("limited_non_exclusive")).toEqual(["wav"]);
  });

  it("gives a Limited Exclusive lease the WAV and the stems", () => {
    expect(beatDownloadFiles("limited_exclusive")).toEqual(["wav", "trackout"]);
  });

  it("gives an exclusive the WAV and the stems", () => {
    expect(beatDownloadFiles("exclusive")).toEqual(["wav", "trackout"]);
  });

  it("reads an old trackout order as Limited Exclusive", () => {
    expect(beatDownloadFiles("trackout")).toEqual(["wav", "trackout"]);
  });

  it("treats an unknown tier as the smallest licence, never the largest", () => {
    expect(beatDownloadFiles("mystery")).toEqual(["mp3"]);
  });
});

describe("the file columns", () => {
  it("points each kind at the key the beat stores", () => {
    expect(BEAT_FILES.mp3.column).toBe("master_mp3_key");
    expect(BEAT_FILES.wav.column).toBe("master_wav_key");
    expect(BEAT_FILES.trackout.column).toBe("trackout_zip_key");
  });

  it("only accepts the three kinds", () => {
    expect(beatFileKind("wav")).toBe("wav");
    expect(beatFileKind("flac")).toBeNull();
  });

  it("keeps the trackout upload the largest", () => {
    expect(BEAT_FILE_MAX_BYTES.trackout).toBeGreaterThan(BEAT_FILE_MAX_BYTES.wav);
  });

  it("accepts the audio and zip types it uploads", () => {
    expect(beatFileTypeAllowed("mp3", "audio/mpeg")).toBe(true);
    expect(beatFileTypeAllowed("wav", "audio/x-wav")).toBe(true);
    expect(beatFileTypeAllowed("trackout", "application/zip")).toBe(true);
    expect(beatFileTypeAllowed("mp3", "application/zip")).toBe(false);
  });

  it("keeps a file inside its owner's folder and under its own beat", () => {
    expect(beatFileKeyAllowed("u1/beats/b1/master.mp3", "u1", "b1")).toBe(true);
    expect(beatFileKeyAllowed("u2/beats/b1/master.mp3", "u1", "b1")).toBe(false);
    expect(beatFileKeyAllowed("u1/beats/b2/master.mp3", "u1", "b1")).toBe(false);
    expect(beatFileKeyAllowed("u1/beats/b1/../b2/x.mp3", "u1", "b1")).toBe(false);
  });
});
