import { describe, expect, it } from "vitest";
import {
  canActivateSync,
  canMoveSync,
  oneStopReady,
  submissionProblems,
  syncCatalog,
  termsFullySigned,
} from "./sync-licensing";

const beat = (over: Record<string, unknown>) => ({
  id: String(over["id"] ?? "b"),
  slug: String(over["id"] ?? "b"),
  title: "Beat",
  producerName: "Producer",
  musicalKey: "C",
  bpm: 140,
  genre: "Trap",
  coverUrl: null,
  nonExclusiveCents: 2999,
  trackoutCents: 9900,
  exclusiveCents: 49900,
  ...over,
});

describe("the sync catalog", () => {
  it("puts label-signed sync beats first, then the curated outside ones", () => {
    const out = syncCatalog([
      beat({ id: "outside", storeOwnerType: "independent", syncStatus: "active_in_sync" }),
      beat({ id: "label", storeOwnerType: "cta_label", syncStatus: "active_in_sync" }),
    ]);
    expect(out.map((b) => b.id)).toEqual(["label", "outside"]);
  });

  it("leaves out a beat that is not live in sync, or is sold exclusively", () => {
    const out = syncCatalog([
      beat({ id: "pending", storeOwnerType: "cta_label", syncStatus: "in_review" }),
      beat({ id: "sold", storeOwnerType: "cta_label", syncStatus: "active_in_sync", isExclusiveSold: true }),
      beat({ id: "live", storeOwnerType: "cta_label", syncStatus: "active_in_sync" }),
    ]);
    expect(out.map((b) => b.id)).toEqual(["live"]);
  });

  it("puts a label beat in as soon as it has its trackout files", () => {
    const out = syncCatalog(
      [
        beat({ id: "label-stems", storeOwnerType: "cta_label", syncStatus: "none", availableFiles: { trackout: true } }),
        beat({ id: "outside-stems", storeOwnerType: "independent", syncStatus: "none", availableFiles: { trackout: true } }),
      ],
      { stemsOnly: true },
    );
    expect(out.map((b) => b.id)).toEqual(["label-stems"]);
  });

  it("filters by mood, BPM, duration and stems", () => {
    const beats = [
      beat({ id: "a", storeOwnerType: "cta_label", syncStatus: "active_in_sync", mood: "Dark", bpm: 90, durationSec: 120, availableFiles: { trackout: true } }),
      beat({ id: "b", storeOwnerType: "cta_label", syncStatus: "active_in_sync", mood: "Warm", bpm: 150, durationSec: 300, availableFiles: {} }),
    ];
    expect(syncCatalog(beats, { mood: "Dark" }).map((b) => b.id)).toEqual(["a"]);
    expect(syncCatalog(beats, { bpmMax: 100 }).map((b) => b.id)).toEqual(["a"]);
    expect(syncCatalog(beats, { durationMaxSec: 200 }).map((b) => b.id)).toEqual(["a"]);
    expect(syncCatalog(beats, { stemsOnly: true }).map((b) => b.id)).toEqual(["a"]);
  });
});

describe("the sync gate", () => {
  it("moves one step at a time", () => {
    expect(canMoveSync("submitted", "in_review")).toBe(true);
    expect(canMoveSync("submitted", "active_in_sync")).toBe(false);
    expect(canMoveSync("rejected", "submitted")).toBe(true);
  });

  it("needs both signatures before an outside beat goes live", () => {
    expect(termsFullySigned({ producer_signed_at: "2026-12-09", cta_signed_at: null })).toBe(false);
    expect(termsFullySigned({ producer_signed_at: "2026-12-09", cta_signed_at: "2026-12-09" })).toBe(true);
    const base = { signed: false, syncEnabled: true, status: "approved_pending_terms" };
    expect(canActivateSync({ ...base, terms: { producer_signed_at: "x", cta_signed_at: null } })).toBe(false);
    expect(canActivateSync({ ...base, terms: { producer_signed_at: "x", cta_signed_at: "y" } })).toBe(true);
  });

  it("lets a signed producer use the beat's own switch", () => {
    expect(canActivateSync({ signed: true, syncEnabled: true, status: "none", terms: null })).toBe(true);
    expect(canActivateSync({ signed: true, syncEnabled: false, status: "none", terms: null })).toBe(false);
  });

  it("asks a submission for the declaration, the IPI and every co-producer's share", () => {
    expect(submissionProblems({ noUnclearedSamples: false, ipi: "", coProducers: [] })).toHaveLength(2);
    expect(
      submissionProblems({ noUnclearedSamples: true, ipi: "00123456789", coProducers: [{ name: "Ann", share: "" }] }),
    ).toHaveLength(1);
    expect(
      submissionProblems({ noUnclearedSamples: true, ipi: "00123456789", coProducers: [{ name: "Ann", share: "50" }] }),
    ).toHaveLength(0);
  });

  it("marks One-Stop Ready only on a live label beat", () => {
    expect(oneStopReady({ storeOwnerType: "cta_label", syncStatus: "active_in_sync" })).toBe(true);
    expect(oneStopReady({ storeOwnerType: "cta_label", syncStatus: "none", availableFiles: { trackout: true } })).toBe(true);
    expect(oneStopReady({ storeOwnerType: "cta_label", syncStatus: "none", availableFiles: {} })).toBe(false);
    expect(oneStopReady({ storeOwnerType: "independent", syncStatus: "active_in_sync" })).toBe(false);
  });
});
