import { describe, expect, it } from "vitest";
import {
  COUNT_IN_DEFAULT,
  COUNT_IN_STORAGE_KEY,
  countInBeats,
  nextCountIn,
  normalizeCountIn,
  readCountIn,
  writeCountIn,
} from "./count-in";

function memoryStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe("count-in", () => {
  it("only ever offers four clicks, two clicks or none", () => {
    expect(normalizeCountIn(4)).toBe(4);
    expect(normalizeCountIn("2")).toBe(2);
    expect(normalizeCountIn(0)).toBe(0);
    expect(normalizeCountIn("off")).toBe(0);
    expect(normalizeCountIn(9)).toBe(0);
    expect(normalizeCountIn(null)).toBe(0);
  });

  it("cycles 4 → 2 → off with one tap", () => {
    expect(nextCountIn(4)).toBe(2);
    expect(nextCountIn(2)).toBe(0);
    expect(nextCountIn(0)).toBe(4);
  });

  it("counts the visual beats down to one", () => {
    expect(countInBeats(4)).toEqual([4, 3, 2, 1]);
    expect(countInBeats(2)).toEqual([2, 1]);
    expect(countInBeats(0)).toEqual([]);
  });

  it("opens on four clicks and remembers the last choice", () => {
    const storage = memoryStorage();
    expect(readCountIn(storage)).toBe(COUNT_IN_DEFAULT);
    expect(COUNT_IN_DEFAULT).toBe(4);

    writeCountIn(2, storage);
    expect(storage.getItem(COUNT_IN_STORAGE_KEY)).toBe("2");
    expect(readCountIn(storage)).toBe(2);

    writeCountIn(0, storage);
    expect(readCountIn(storage)).toBe(0);
  });

  it("falls back to four clicks rather than trusting a corrupt value", () => {
    expect(readCountIn(memoryStorage({ [COUNT_IN_STORAGE_KEY]: "loud" }))).toBe(0);
    expect(readCountIn(null)).toBe(4);
  });
});
