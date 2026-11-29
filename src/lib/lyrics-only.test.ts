import { describe, expect, it } from "vitest";
import { embedMetadata, emptyMetadata, readMetadata } from "@/lib/metadata";

// The test DOM's Blob has no arrayBuffer(); FileReader does the same job.
const bytes = (b: Blob) =>
  new Promise<ArrayBuffer>((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as ArrayBuffer);
    r.readAsArrayBuffer(b);
  });

describe("lyrics-only embed", () => {
  it("writes the lyrics alone, even when the title and artist are blank", async () => {
    const song = { ...emptyMetadata(), lyrics: "First line\nSecond line" };
    const blob = await embedMetadata(new ArrayBuffer(0), song, undefined, true);
    expect(readMetadata(await bytes(blob))).toEqual({ lyrics: "First line\nSecond line" });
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
