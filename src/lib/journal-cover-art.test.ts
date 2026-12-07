import { describe, expect, it } from "vitest";
import {
  COVER_ART,
  COVER_ART_GROUPS,
  coverArtById,
  coverArtGroup,
  normalizeCoverArt,
} from "./journal-cover-art";

describe("journal cover art presets", () => {
  it("offers all three sets the founder asked for", () => {
    expect(COVER_ART_GROUPS.map((g) => g.id)).toEqual(["awards", "studio", "doodle"]);
  });

  it("has a few presets in every set", () => {
    for (const group of COVER_ART_GROUPS) {
      expect(COVER_ART.filter((art) => art.group === group.id).length).toBeGreaterThanOrEqual(4);
    }
  });

  it("keeps ids unique and every preset named", () => {
    expect(new Set(COVER_ART.map((a) => a.id)).size).toBe(COVER_ART.length);
    for (const art of COVER_ART) expect(art.label.trim().length).toBeGreaterThan(0);
  });

  it("reads a stored choice back, and anything unknown as a plain cover", () => {
    expect(normalizeCoverArt("laurel")).toBe("laurel");
    expect(normalizeCoverArt("not-a-preset")).toBeNull();
    expect(normalizeCoverArt(null)).toBeNull();
    expect(normalizeCoverArt(42)).toBeNull();
  });

  it("knows which set a choice belongs to, so the right tab opens", () => {
    expect(coverArtGroup("microphone")).toBe("studio");
    expect(coverArtGroup("hearts")).toBe("doodle");
    expect(coverArtGroup("trophy")).toBe("awards");
    expect(coverArtById("nope")).toBeNull();
  });
});
