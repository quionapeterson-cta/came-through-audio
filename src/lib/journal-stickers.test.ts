import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { MAX_SLUG, SLUG_PATTERN } from "./badge-protocol";
import { resolveArt } from "./art-url";
import { JOURNAL_STICKER_DIR, JOURNAL_STICKERS, journalSticker } from "./journal-stickers";

const DIR = path.join(process.cwd(), "public", JOURNAL_STICKER_DIR);

/** The canvas size a WebP header declares, so a re-encoded sticker can never slip through at another size. */
function webpSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.subarray(0, 4).toString() !== "RIFF" || bytes.subarray(8, 12).toString() !== "WEBP")
    return null;
  const chunk = bytes.subarray(12, 16).toString();
  const read24 = (at: number) => bytes.readUIntLE(at, 3);
  if (chunk === "VP8X") return { width: read24(24) + 1, height: read24(27) + 1 };
  if (chunk === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  // Lossy VP8: the start code sits at 23, then two 16-bit little-endian dimensions.
  const at = bytes.indexOf(Buffer.from([0x9d, 0x01, 0x2a]), 20);
  if (at < 0) return null;
  return {
    width: bytes.readUInt16LE(at + 3) & 0x3fff,
    height: bytes.readUInt16LE(at + 5) & 0x3fff,
  };
}

describe("journal stickers", () => {
  it("is 17 pictures, each named once", () => {
    expect(JOURNAL_STICKERS).toHaveLength(17);
    expect(new Set(JOURNAL_STICKERS.map((s) => s.slug)).size).toBe(17);
    expect(journalSticker("first-draft")?.title).toBe("Songwriter: First Draft");
    expect(journalSticker("no-such-sticker")).toBeUndefined();
  });

  it("names every sticker by the same rule badge art follows", () => {
    for (const sticker of JOURNAL_STICKERS) {
      expect(sticker.slug).toMatch(SLUG_PATTERN);
      expect(sticker.slug.length).toBeLessThanOrEqual(MAX_SLUG);
      expect(sticker.art).toBe(`${JOURNAL_STICKER_DIR}/${sticker.slug}.webp`);
      expect(sticker.title.trim()).not.toBe("");
      expect(sticker.note.trim()).not.toBe("");
    }
  });

  it("carries no award wiring: nothing to earn, count or unlock", () => {
    for (const sticker of JOURNAL_STICKERS) {
      expect(Object.keys(sticker).sort()).toEqual(["art", "note", "slug", "title"]);
    }
  });

  it("ships a 512 square transparent WebP under 120 KB for every sticker, and nothing else", () => {
    expect(existsSync(DIR)).toBe(true);
    const files = readdirSync(DIR)
      .filter((name) => name.endsWith(".webp"))
      .sort();
    expect(files).toEqual(JOURNAL_STICKERS.map((s) => `${s.slug}.webp`).sort());
    for (const sticker of JOURNAL_STICKERS) {
      const file = path.join(DIR, `${sticker.slug}.webp`);
      const bytes = readFileSync(file);
      expect(statSync(file).size).toBeLessThanOrEqual(120 * 1024);
      expect(webpSize(bytes)).toEqual({ width: 512, height: 512 });
      // A VP8X chunk means the file carries an alpha channel: no sticker ships with an opaque box behind it.
      expect(bytes.subarray(12, 16).toString()).toBe("VP8X");
    }
  });

  it("points at the bucket copy through artUrl, never at the bucket itself", () => {
    expect(resolveArt(JOURNAL_STICKERS[0]!.art, "https://art.example")).toBe(
      "https://art.example/icons/playful/songwriter journal/first-draft.webp",
    );
  });
});
