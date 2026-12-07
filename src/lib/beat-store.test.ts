import { describe, expect, it } from "vitest";
import { groupByProducer, storeBeatMeta, storeUrl, type StoreBeat } from "./beat-store";

const beat = (over: Partial<StoreBeat>): StoreBeat => ({
  id: "b1",
  slug: "night-drive-ab12cd",
  title: "Night Drive",
  producerName: "Karma Came",
  musicalKey: "C Minor",
  bpm: 84,
  genre: "Trap",
  coverUrl: null,
  nonExclusiveCents: 1499,
  trackoutCents: 2999,
  exclusiveCents: 25000,
  ...over,
});

describe("the master beat store", () => {
  it("builds one link for the whole shelf", () => {
    expect(storeUrl("https://camethroughaudio.com")).toBe("https://camethroughaudio.com/store");
    expect(storeUrl("https://camethroughaudio.com/")).toBe("https://camethroughaudio.com/store");
  });

  it("groups cards under their producer, newest first", () => {
    const groups = groupByProducer([
      beat({ id: "a", producerName: "Karma Came" }),
      beat({ id: "b", producerName: "Drew" }),
      beat({ id: "c", producerName: "Karma Came" }),
    ]);
    expect(groups.map((g) => g.producerName)).toEqual(["Karma Came", "Drew"]);
    expect(groups[0]!.beats.map((b) => b.id)).toEqual(["a", "c"]);
  });

  it("names a producer with no display name rather than an empty shelf", () => {
    expect(groupByProducer([beat({ producerName: "" })])[0]!.producerName).toBe(
      "Came Through Audio",
    );
  });

  it("leaves blanks out of the facts line", () => {
    expect(storeBeatMeta(beat({}))).toBe("C Minor · 84 BPM · Trap");
    expect(storeBeatMeta(beat({ bpm: null, genre: "  " }))).toBe("C Minor");
  });
});
