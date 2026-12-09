import { describe, expect, it } from "vitest";
import {
  filterStickerCovers,
  stickerCoverArt,
  stickerCoverValue,
  stickerCoverChoices,
  stickerCoverOf,
} from "@/lib/beat-cover";
import { JOURNAL_STICKERS } from "@/lib/journal-stickers";

describe("a beat's cover can be a sticker", () => {
  it("saves a sticker choice as its art path, and reads it back", () => {
    const art = JOURNAL_STICKERS[0]!.art;
    const stored = stickerCoverValue(art);
    expect(stored.startsWith("~sticker:")).toBe(true);
    // Never a key in the bucket, so the owner's folder check cannot read it as a file.
    expect(stored.startsWith("/")).toBe(false);
    expect(stickerCoverArt(stored)).toBe(art);
  });

  it("treats an uploaded cover as a file, and nothing as no cover", () => {
    expect(stickerCoverArt("")).toBeNull();
    expect(stickerCoverArt(null)).toBeNull();
    expect(stickerCoverArt("user-1/covers/abc.png")).toBeNull();
  });

  it("finds the sticker in the address the owner's own listing reports", () => {
    const art = JOURNAL_STICKERS[2]!.art;
    const signed = `https://wkdzqbkzcspkkkttwrpf.supabase.co/storage/v1/object/sign/producer-beats/user-1/covers/a.png?token=x`;
    expect(stickerCoverOf(signed)).toBeNull();
    expect(stickerCoverOf(`${art}?t=1`)).toBe(art);
    expect(stickerCoverOf(`https://art.example.com${encodeURI(art)}`)).toBe(art);
  });

  it("refuses a sticker value that is not in the set", () => {
    expect(stickerCoverArt("~sticker:/journal stickers/not-a-sticker.webp~")).toBeNull();
    expect(stickerCoverArt("~sticker:https://elsewhere.example/x.webp~")).toBeNull();
  });

  it("offers the whole sticker set, and searches it", () => {
    expect(stickerCoverChoices()).toHaveLength(JOURNAL_STICKERS.length);
    expect(filterStickerCovers("")).toHaveLength(JOURNAL_STICKERS.length);
    const hit = filterStickerCovers("microphone");
    expect(hit.length).toBeGreaterThan(0);
    expect(hit.every((s) => /microphone/i.test(`${s.title} ${s.slug} ${s.note}`))).toBe(true);
  });
});
