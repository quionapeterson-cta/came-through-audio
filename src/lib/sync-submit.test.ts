import { describe, expect, it } from "vitest";
import { startingBeatId, submittable, unmatchedAsk } from "./sync-submit";

const ready = [
  { id: "11111111-1111-4111-8111-111111111111", slug: "august-daze-c226d1", shareUrl: "https://camethroughaudio.com/beat/august-daze-c226d1" },
  { id: "22222222-2222-4222-8222-222222222222", slug: "arcade-beat-6738c1", shareUrl: "https://camethroughaudio.com/beat/arcade-beat-6738c1" },
];

describe("the sync submission opens on the beat the link carried", () => {
  it("picks the beat by its public slug, which Beat Hub sends", () => {
    expect(startingBeatId(ready, "arcade-beat-6738c1")).toBe(ready[1]!.id);
  });

  it("picks it by id, by share link, and whatever the case", () => {
    expect(startingBeatId(ready, ready[1]!.id)).toBe(ready[1]!.id);
    expect(startingBeatId(ready, ready[1]!.shareUrl)).toBe(ready[1]!.id);
    expect(startingBeatId(ready, "  August-Daze-C226D1 ")).toBe(ready[0]!.id);
  });

  it("falls back to the first ready beat with no link, and names one it cannot match", () => {
    expect(startingBeatId(ready, null)).toBe(ready[0]!.id);
    expect(startingBeatId(ready, "")).toBe(ready[0]!.id);
    expect(startingBeatId(ready, "gone-000000")).toBe(ready[0]!.id);
    expect(unmatchedAsk(ready, "gone-000000")).toBe("gone-000000");
    expect(unmatchedAsk(ready, "arcade-beat-6738c1")).toBeNull();
    expect(unmatchedAsk(ready, null)).toBeNull();
  });

  it("offers only a beat that is published, public and carries its trackout", () => {
    expect(submittable({ id: "b", isPublished: true, isPublic: true, hasTrackout: true })).toBe(true);
    expect(submittable({ id: "b", isPublished: true, isPublic: false, hasTrackout: true })).toBe(false);
    expect(submittable({ id: "b", isPublished: true, isPublic: true, hasTrackout: false })).toBe(false);
  });
});
