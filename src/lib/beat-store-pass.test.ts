import { describe, expect, it } from "vitest";
import { BEAT_PLATFORM_FEE_BPS } from "./journal";
import {
  isSignedProducer,
  producerSlug,
  producerStorePath,
  producerStoreTitle,
  producerStoreUrl,
  storeProducers,
  type StoreBeat,
} from "./beat-store";
import {
  BEAT_STORE_LOOKUP_KEYS,
  BEAT_STORE_PASSES,
  beatStorePass,
  hasBeatStoreEntitlement,
  isBeatStorePassKey,
} from "./plans";

const now = new Date("2026-12-08T12:00:00Z");
const future = "2027-01-08T12:00:00Z";
const past = "2026-11-08T12:00:00Z";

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

describe("the Beat Store access passes", () => {
  it("sells the three approved passes by their lookup keys", () => {
    expect(BEAT_STORE_PASSES.map((p) => [p.lookupKey, p.amount, p.mode])).toEqual([
      ["beat_store_monthly", 4.99, "subscription"],
      ["beat_store_yearly", 39.99, "subscription"],
      ["beat_store_lifetime", 99.99, "payment"],
    ]);
    expect(BEAT_STORE_LOOKUP_KEYS).toEqual([
      "beat_store_monthly",
      "beat_store_yearly",
      "beat_store_lifetime",
    ]);
    expect(isBeatStorePassKey("beat_store_yearly")).toBe(true);
    expect(isBeatStorePassKey("catalog_plus_yearly")).toBe(false);
    expect(beatStorePass("beat_store_lifetime")?.price).toBe("$99.99");
    expect(beatStorePass("nope")).toBeNull();
  });

  it("takes no commission from a beat sale", () => {
    expect(BEAT_PLATFORM_FEE_BPS).toBe(0);
  });

  it("opens listing from an active monthly or yearly pass", () => {
    for (const price_id of ["beat_store_monthly", "beat_store_yearly"]) {
      expect(
        hasBeatStoreEntitlement(
          { subscriptions: [{ price_id, status: "active", current_period_end: future }] },
          now,
        ),
      ).toBe(true);
    }
  });

  it("keeps a cancelled pass until its paid period ends, then closes it", () => {
    expect(
      hasBeatStoreEntitlement(
        {
          subscriptions: [
            { price_id: "beat_store_yearly", status: "canceled", current_period_end: future },
          ],
        },
        now,
      ),
    ).toBe(true);
    expect(
      hasBeatStoreEntitlement(
        {
          subscriptions: [
            { price_id: "beat_store_yearly", status: "canceled", current_period_end: past },
          ],
        },
        now,
      ),
    ).toBe(false);
  });

  it("ignores a plan subscription and a pass that lapsed", () => {
    expect(
      hasBeatStoreEntitlement(
        {
          subscriptions: [
            { price_id: "catalog_plus_yearly", status: "active", current_period_end: future },
            { price_id: "beat_store_monthly", status: "active", current_period_end: past },
          ],
        },
        now,
      ),
    ).toBe(false);
  });

  it("opens listing from the lifetime purchase, or a staff seat", () => {
    expect(
      hasBeatStoreEntitlement({ purchases: [{ price_ids: ["beat_store_lifetime"] }] }, now),
    ).toBe(true);
    expect(hasBeatStoreEntitlement({ staff: true }, now)).toBe(true);
    expect(hasBeatStoreEntitlement({}, now)).toBe(false);
  });
});

describe("producer shelves", () => {
  it("makes a shelf address from the stage name", () => {
    expect(producerSlug("Karma Came")).toBe("karma-came");
    expect(producerSlug("  DJ Trel!! ")).toBe("dj-trel");
    expect(producerSlug("")).toBe("");
    expect(producerStorePath("karma-came")).toBe("/store/karma-came");
    expect(producerStoreUrl("karma-came", "https://camethroughaudio.com/")).toBe(
      "https://camethroughaudio.com/store/karma-came",
    );
  });

  it('names the shelf "[Stage Name] Beats"', () => {
    expect(producerStoreTitle("Karma Came")).toBe("Karma Came Beats");
    expect(producerStoreTitle("")).toBe("Pick a Beat");
  });

  it("lists the signed roster first", () => {
    const producers = storeProducers([
      beat({ id: "a", producerName: "Drew" }),
      beat({ id: "b", producerName: "Karma Came" }),
      beat({ id: "c", producerName: "Karma Came" }),
    ]);
    expect(producers.map((p) => [p.slug, p.beatCount, p.signed])).toEqual([
      ["karma-came", 2, true],
      ["drew", 1, false],
    ]);
    expect(isSignedProducer("karma  came")).toBe(true);
    expect(isSignedProducer("Drew")).toBe(false);
  });
});
