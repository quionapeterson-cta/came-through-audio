import { describe, expect, it } from "vitest";
import { beatSharePath, beatShareUrl, beatSlugFrom } from "./beat-links";

describe("beat links", () => {
  it("makes a readable slug from the title", () => {
    expect(beatSlugFrom("Night Drive", "abc123def")).toBe("night-drive-abc123");
  });

  it("strips punctuation, accents and extra hyphens", () => {
    expect(beatSlugFrom("  Déjà Vu — (Remix)!! ", "Z9Y8X7")).toBe("deja-vu-remix-z9y8x7");
  });

  it("keeps two beats with the same title apart", () => {
    expect(beatSlugFrom("Trap", "aaaaaa")).not.toBe(beatSlugFrom("Trap", "bbbbbb"));
  });

  it("never returns an empty or over-long slug", () => {
    expect(beatSlugFrom("!!!", "123456")).toBe("beat-123456");
    const long = beatSlugFrom("a".repeat(200), "abcdef");
    expect(long.length).toBeLessThanOrEqual(55);
    expect(long.startsWith("a")).toBe(true);
  });

  it("builds a share path and a full link on our own site", () => {
    expect(beatSharePath("night-drive-abc123")).toBe("/beat/night-drive-abc123");
    expect(beatShareUrl("night-drive-abc123", "https://camethroughaudio.com/")).toBe(
      "https://camethroughaudio.com/beat/night-drive-abc123",
    );
  });
});
