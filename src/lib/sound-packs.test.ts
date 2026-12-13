import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PUBLISHED_AMOUNTS, amountProblem } from "./price-check";
import {
  SOUND_PACKS,
  basketPacks,
  basketTotal,
  packLookupKey,
  packPrice,
  packsFromParam,
  packsIn,
  parseBasket,
  usdCents,
} from "./sound-packs";
import { packZip, packZipBytes, packZipName } from "./sound-pack-files";
import { VOCAL_CHAINS } from "./collective-no1";
import { vocalChainZipBytes } from "./vc-templates";

describe("the five Sound Packs", () => {
  it("prices every pack at the amount its card prints, on the lookup key checkout reads", () => {
    expect(SOUND_PACKS).toHaveLength(5);
    for (const pack of SOUND_PACKS) {
      expect(PUBLISHED_AMOUNTS[packLookupKey(pack.id)]).toBe(pack.priceCents);
      expect(amountProblem(packLookupKey(pack.id), pack.priceCents)).toBeNull();
      expect(amountProblem(packLookupKey(pack.id), pack.priceCents + 100)).toContain("published price");
      expect(packPrice(pack)).toMatch(/^\$(24|29)\.00$/);
    }
  });

  it("keeps a basket to the packs we sell, each once, at the packs' own prices", () => {
    expect(basketPacks(["collective-03", "late-night-soul", "collective-03", "not-a-pack"]).map((p) => p.id)).toEqual([
      "collective-03",
      "late-night-soul",
    ]);
    const total = basketTotal(basketPacks(["collective-03", "neo-soul-velvet", "late-night-soul"]));
    // $29 + $29 + $24, read from the packs, never from the browser.
    expect(usdCents(total)).toBe("$82.00");
    expect(usdCents(basketTotal(basketPacks(["collective-02"])))).toBe("$24.00");
    expect(parseBasket(JSON.stringify(["neo-soul-velvet", 42, "no-such-pack"]))).toEqual(["neo-soul-velvet"]);
    expect(parseBasket("not json")).toEqual([]);
    expect(packsFromParam("late-night-soul,melodic-midwest").map((p) => p.id)).toEqual(["late-night-soul", "melodic-midwest"]);
  });

  it("always names the pack's price and its Stripe key, so the wait is a missing price and not a broken button", () => {
    for (const pack of SOUND_PACKS) {
      expect(pack.priceCents === 2400 || pack.priceCents === 2900).toBe(true);
      expect(packLookupKey(pack.id)).toMatch(/^sound_pack_[a-z0-9_]+$/);
      expect(packLookupKey(pack.id)).not.toContain("-");
    }
    expect(SOUND_PACKS.every((pack) => pack.specs.trim() && pack.blurb.trim() && pack.demos.length === 4)).toBe(true);
  });

  it("gives every pack its own cover picture", () => {
    for (const pack of SOUND_PACKS) {
      expect(existsSync(`public/sound-packs/${pack.id}.jpg`)).toBe(true);
    }
  });

  it("fills every filter shelf and gives every pack four demos", () => {
    for (const filter of ["chords", "drums", "midi", "melody"] as const) {
      expect(packsIn(filter).length).toBeGreaterThan(0);
    }
    expect(packsIn("drums").map((p) => p.id)).toEqual(["collective-03"]);
    for (const pack of SOUND_PACKS) expect(pack.demos.map((d) => d.label)).toEqual(["Demo 1", "Demo 2", "Demo 3", "Demo 4"]);
  });

  it("names every file after Karma Came, with a Read Me, and no free or third-party name in the archive", () => {
    for (const pack of SOUND_PACKS) {
      expect(packZip(pack).type).toBe("application/zip");
      const text = new TextDecoder("latin1").decode(packZipBytes(pack));
      expect(text.startsWith("PK")).toBe(true);
      expect(text).toContain("Karma Came - Read Me & License.txt");
      expect(text).toContain("Karma Came - ");
      expect(packZipName(pack).startsWith("Karma Came - ")).toBe(true);
      expect(text.toLowerCase()).not.toContain("free tier");
    }
  });

  it("hands over a real ZIP for both vocal chains, credited to Karma Came", () => {
    expect(VOCAL_CHAINS.map((c) => c.fileName)).toEqual([
      "Karma Came - Male Rap Pop Vocal Chain (Pro Tools).zip",
      "Karma Came - Female Rap Pop Vocal Chain (Pro Tools).zip",
    ]);
    for (const chain of VOCAL_CHAINS) {
      const text = new TextDecoder("latin1").decode(vocalChainZipBytes(chain.id));
      expect(text.startsWith("PK")).toBe(true);
      expect(text).toContain("Karma Came - Studio Setup & Read Me.txt");
      expect(text).toContain("Track Colors & I/O Routing Guide.txt");
      expect(text).toContain("EQ3 7-Band");
      expect(text).toContain("D-Verb");
    }
  });
});
