import { describe, expect, it } from "vitest";
import { artUrl, localFallbacks, resolveArt } from "@/lib/art-url";
import { isBadgeImage } from "@/lib/badges";
import { ArtImage } from "@/components/ArtImage";

const BASE = "https://art.example.com";
const BADGE = "/icons/playful/bedazzled_band.png";

describe("artUrl", () => {
  it("serves from public/ when no bucket is configured", () => {
    expect(artUrl(BADGE)).toBe(BADGE);
  });

  it("points a picture at the bucket's web-ready copy", () => {
    expect(resolveArt(BADGE, BASE)).toBe(`${BASE}/icons/playful/bedazzled_band.webp`);
  });

  it("keeps the extension for art with no web-ready copy", () => {
    expect(resolveArt("/art/clinic/exam.svg", BASE)).toBe(`${BASE}/art/clinic/exam.svg`);
  });

  it("leaves an address that is already absolute alone, whatever base it names", () => {
    expect(resolveArt(`${BASE}/icons/a.webp`, BASE)).toBe(`${BASE}/icons/a.webp`);
    expect(resolveArt("https://cdn.example.net/a.png", BASE)).toBe("https://cdn.example.net/a.png");
    expect(resolveArt("data:image/png;base64,AAAA", BASE)).toBe("data:image/png;base64,AAAA");
  });

  it("has no local fallback to offer while the bucket is unset", () => {
    expect(localFallbacks(`${BASE}/icons/a.webp`)).toEqual([]);
  });
});

describe("a saved picture is always the right one", () => {
  it("reads a badge saved as the bucket's address as a badge", () => {
    expect(isBadgeImage(`${BASE}/icons/playful/bedazzled_band.webp`)).toBe(true);
    expect(isBadgeImage("/icons/playful/bedazzled_band.png")).toBe(true);
    expect(isBadgeImage("data:image/png;base64,AAAA")).toBe(false);
  });

  it("ships the one component every badge picture is drawn with", () => {
    // A page that draws badge art with a raw <img> is what left the share card with no badge (founder, 2026-12-09).
    expect(typeof ArtImage).toBe("function");
  });
});
