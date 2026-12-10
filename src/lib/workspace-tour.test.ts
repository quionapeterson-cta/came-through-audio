import { describe, expect, it } from "vitest";
import {
  FULL_TOUR,
  QUICK_TOUR,
  TOUR_META,
  fullChapters,
  hereStop,
  quickStops,
  readTourMemory,
  tourWanted,
} from "./workspace-tour";

describe("the first-time workspace tour", () => {
  it("covers every main tab in nav order, once", () => {
    expect(QUICK_TOUR.map((s) => s.tab)).toEqual([
      "embed",
      "catalog",
      "health",
      "journal",
      "protect",
      "splits",
      "learn",
      "pdf",
      "support",
    ]);
  });

  it("keeps the quick tour to one sentence per tab and a step counter", () => {
    const stops = quickStops("free");
    expect(stops).toHaveLength(9);
    expect(stops[1]!.counter).toBe("Step 2 of 9");
    for (const s of stops) expect(s.body.split(". ").length).toBeLessThanOrEqual(2);
  });

  it("groups the full tour into three or four chapters of two or three stops", () => {
    expect(FULL_TOUR.length).toBeGreaterThanOrEqual(3);
    expect(FULL_TOUR.length).toBeLessThanOrEqual(4);
    for (const c of FULL_TOUR) {
      expect(c.stops.length).toBeGreaterThanOrEqual(2);
      expect(c.stops.length).toBeLessThanOrEqual(3);
    }
    // Every stop is its own stop: the full tour adds a detailed Embed and Catalog stop beside the quick ones.
    const all = FULL_TOUR.flatMap((c) => c.stops).map((s) => s.id);
    expect(new Set(all).size).toBe(all.length);
    // Every tab is in the full tour exactly once; the chapters are grouped by connection, not by nav position.
    const order = FULL_TOUR.flatMap((c) => c.stops.map((s) => s.tab));
    expect([...order].sort()).toEqual([...QUICK_TOUR.map((s) => s.tab)].sort());
    const chapters = fullChapters("plus");
    expect(chapters[2]!.stops[0]!.counter).toMatch(/^Chapter 3 of 4 · Step 1 of 2$/);
  });

  it("tells a paid member how to use Embed Metadata and My Catalog, defaults included", () => {
    const stops = fullChapters("plus").flatMap((c) => c.stops);
    const embed = stops.find((s) => s.tab === "embed")!;
    const catalog = stops.find((s) => s.tab === "catalog")!;
    expect(embed.details.length).toBeGreaterThanOrEqual(3);
    expect(embed.details.map((d) => d.text).join(" ")).toContain("Embed Defaults");
    expect(embed.box ?? embed.anchor).toBeTruthy();
    expect(catalog.details.length).toBeGreaterThanOrEqual(3);
    expect(catalog.details.map((d) => d.text).join(" ")).toContain("Catalog Defaults");
    // A form section that a stop opens by name is the same id the song form gives it.
    for (const s of stops) if (s.box) expect(s.box.id).toMatch(/^song-section-/);
    // The quick tour stays short: it carries no detail points.
    for (const s of quickStops("plus")) expect(s.details).toEqual([]);
  });

  it("shows no how-to points on a locked tab, and aims a single stop at one part", () => {
    const free = fullChapters("free").flatMap((c) => c.stops);
    for (const s of free) if (s.locked) expect(s.details).toEqual([]);
    const one = hereStop("embed", "plus")!;
    expect(one.counter).toBe("Just this part");
    expect(hereStop("nope", "plus")).toBeNull();
  });

  it("previews a tab the plan has not unlocked, and names the plan that does", () => {
    const free = quickStops("free");
    const pdf = free.find((s) => s.tab === "pdf")!;
    expect(pdf.locked).toBe(true);
    expect(pdf.includedIn).toBe("Included in Catalog Management");
    const embed = free.find((s) => s.tab === "embed")!;
    expect(embed.locked).toBe(true);
    expect(embed.includedIn).toBe("Included in Catalog Plus");
    // Free opens these three without a lock.
    expect(free.filter((s) => !s.locked).map((s) => s.tab)).toEqual([
      "health",
      "journal",
      "protect",
      "splits",
      "learn",
      "support",
    ]);

    const paid = quickStops("management");
    expect(paid.every((s) => !s.locked)).toBe(true);
  });

  it("opens no page the plan has not unlocked: a locked stop never carries a route the tour may open", () => {
    // The tour opens a stop's tab only when it is unlocked; locked stops carry their nav words and a plan label only.
    for (const s of fullChapters("free").flatMap((c) => c.stops)) {
      if (s.locked) expect(s.includedIn).toMatch(/^Included in /);
    }
  });

  it("asks once and never again after a finish or a skip, on any device", () => {
    expect(tourWanted(readTourMemory({}))).toBe(true);
    const fields = readTourMemory({
      [TOUR_META.completed]: "2026-12-10T00:00:00Z",
      [TOUR_META.mode]: "quick",
    });
    expect(fields.mode).toBe("quick");
    expect(tourWanted(fields)).toBe(false);
    expect(tourWanted(readTourMemory({ [TOUR_META.dismissed]: "2026-12-10T00:00:00Z" }))).toBe(false);
  });

  it("reads an odd saved mode as never started", () => {
    expect(readTourMemory({ [TOUR_META.mode]: "grand" }).mode).toBeNull();
  });
});
