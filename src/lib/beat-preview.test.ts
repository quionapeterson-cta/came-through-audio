import { describe, expect, it } from "vitest";
import {
  beatCoverUrl,
  beatShareDescription,
  beatShareTitle,
  beatShareUrlFor,
} from "./beat-preview";

const beat = {
  title: "Night Drive",
  producerName: "Karma Came",
  musicalKey: "A min",
  bpm: 140,
  genre: "Trap",
  nonExclusiveCents: 2900,
  trackoutCents: 9900,
  exclusiveCents: 29900,
};

describe("a shared beat's preview card", () => {
  it("titles itself with the beat, then the producer", () => {
    expect(beatShareTitle(beat)).toBe("Night Drive · Karma Came");
  });

  it("keeps the title on one line", () => {
    expect(beatShareTitle({ ...beat, title: "  Night\n Drive  " })).toBe(
      "Night Drive · Karma Came",
    );
  });

  it("falls back to a name when the title is blank", () => {
    expect(beatShareTitle({ ...beat, title: "   " })).toBe("Untitled beat · Karma Came");
  });

  it("drops the separator when there is no producer name", () => {
    expect(beatShareTitle({ ...beat, producerName: "" })).toBe("Night Drive");
  });

  it("describes the beat with its key, tempo, genre and the producer's own prices", () => {
    expect(beatShareDescription(beat)).toBe(
      "Listen to “Night Drive” by Karma Came — A min, 140 BPM, Trap. Lease $29.00 · Trackout $99.00 · Exclusive $299.00.",
    );
  });

  it("leaves out facts the beat does not carry", () => {
    expect(
      beatShareDescription({
        ...beat,
        musicalKey: "",
        bpm: null,
        genre: "",
        nonExclusiveCents: 1000,
      }),
    ).toBe(
      "Listen to “Night Drive” by Karma Came. Lease $10.00 · Trackout $99.00 · Exclusive $299.00.",
    );
  });

  it("builds the cover preview from our own address, not a signed storage link", () => {
    expect(beatCoverUrl("night-drive-abc123", true, "https://camethroughaudio.com/")).toBe(
      "https://camethroughaudio.com/beat/night-drive-abc123/cover",
    );
  });

  it("shows no picture when the beat has no cover art", () => {
    expect(beatCoverUrl("night-drive-abc123", false)).toBe("");
    expect(beatCoverUrl("", true)).toBe("");
  });

  it("encodes a slug that needs it and never doubles the site's slash", () => {
    expect(beatCoverUrl("a b", true, "https://camethroughaudio.com//")).toBe(
      "https://camethroughaudio.com/beat/a%20b/cover",
    );
    expect(beatShareUrlFor("night-drive-abc123", "https://camethroughaudio.com/")).toBe(
      "https://camethroughaudio.com/beat/night-drive-abc123",
    );
  });
});
