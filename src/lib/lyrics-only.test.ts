import { describe, expect, it } from "vitest";
import {
  embedMetadata,
  emptyMetadata,
  LYRICS_ONLY_UNSUPPORTED,
  readMetadata,
} from "@/lib/metadata";

// The test DOM's Blob has no arrayBuffer(); FileReader does the same job.
const bytes = (b: Blob) =>
  new Promise<ArrayBuffer>((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as ArrayBuffer);
    r.readAsArrayBuffer(b);
  });

const mp3 = () => new Uint8Array([0xff, 0xfb, 0x90, 0x00, ...new Array(400).fill(0)]).buffer;

// A tiny RIFF/WAVE with one data chunk: enough for the WAV tag path.
const wav = () => {
  const b = new Uint8Array(12 + 8 + 8);
  b.set(new TextEncoder().encode("RIFF"), 0);
  new DataView(b.buffer).setUint32(4, b.length - 8, true);
  b.set(new TextEncoder().encode("WAVE"), 8);
  b.set(new TextEncoder().encode("data"), 12);
  new DataView(b.buffer).setUint32(16, 8, true);
  return b.buffer;
};

describe("lyrics-only embed", () => {
  it("adds an MP3 master's lyrics while keeping its title, artist, album and cover", async () => {
    const cover = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const original = await embedMetadata(
      mp3(),
      {
        ...emptyMetadata(),
        title: "Original Title",
        artist: "Kara",
        album: "Original Album",
        lyrics: "Old lyrics",
      },
      cover.buffer,
    );
    const withLyrics = await embedMetadata(
      await bytes(original),
      { ...emptyMetadata(), title: "Ignored", artist: "Ignored", lyrics: "New lyrics" },
      undefined,
      true,
    );
    const got = readMetadata(await bytes(withLyrics));
    expect(got).toMatchObject({
      title: "Original Title",
      artist: "Kara",
      album: "Original Album",
      lyrics: "New lyrics",
    });
    expect(got.picture?.size).toBe(cover.length);
  });

  it("adds a WAV master's lyrics without replacing its INFO title and artist", async () => {
    const original = await embedMetadata(wav(), {
      ...emptyMetadata(),
      title: "Wav Title",
      artist: "Wav Artist",
      lyrics: "Old wav lyrics",
    });
    const withLyrics = await embedMetadata(
      await bytes(original),
      { ...emptyMetadata(), lyrics: "New wav lyrics" },
      undefined,
      true,
    );
    const got = readMetadata(await bytes(withLyrics));
    expect(got).toMatchObject({
      title: "Wav Title",
      artist: "Wav Artist",
      lyrics: "New wav lyrics",
    });
    // The RIFF INFO list survives too, so players that read it keep the name.
    const text = new TextDecoder("latin1").decode(await bytes(withLyrics));
    expect(text).toContain("INAM");
    expect(text).toContain("Wav Title");
  });

  it("still writes a lyrics-only tag when the master has no tag to keep", async () => {
    const song = { ...emptyMetadata(), lyrics: "First line\nSecond line" };
    const blob = await embedMetadata(mp3(), song, undefined, true);
    expect(readMetadata(await bytes(blob))).toEqual({ lyrics: "First line\nSecond line" });
  });

  it("refuses an old tag instead of wiping its title and artist", async () => {
    const old = new Uint8Array([
      0x49,
      0x44,
      0x33,
      0x02,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      ...new Uint8Array(mp3()),
    ]);
    await expect(
      embedMetadata(old.buffer, { ...emptyMetadata(), lyrics: "New" }, undefined, true),
    ).rejects.toThrow(LYRICS_ONLY_UNSUPPORTED);
  });

  it("still writes the full tag when the option is off", async () => {
    const song = {
      ...emptyMetadata(),
      title: "A Song",
      artist: "Kara",
      lyrics: "Words",
    };
    const got = readMetadata(await bytes(await embedMetadata(new ArrayBuffer(0), song)));
    expect(got).toMatchObject({ title: "A Song", artist: "Kara", lyrics: "Words" });
  });
});
