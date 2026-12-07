import { describe, expect, it } from "vitest";
import {
  APPROVAL_VOTES,
  ARTIST_LIMIT_AFTER_FULL_WEEKS,
  ARTIST_WEEKLY_LIMIT,
  FULL_WEEKS_BEFORE_TIGHTENING,
  WEEKLY_TRACK_CAP,
  artistWeeklyLimit,
  isPlaylistApproved,
  queueOpen,
  rankSpotlightCandidates,
  reviewWeeks,
  submissionCheck,
  submissionWeek,
  voteTally,
  weekStartBefore,
  weeklySpotlightPick,
  type SpotlightCandidate,
} from "./soundcloud";

describe("submissionWeek", () => {
  it("opens a new week Monday at 7:00 AM in the company's clock", () => {
    // 2026-12-07 is a Monday. 11:59 UTC is 6:59 AM EST, still the previous Monday's week.
    expect(submissionWeek(new Date("2026-12-07T11:59:00Z")).weekStart).toBe("2026-11-30");
    expect(submissionWeek(new Date("2026-12-07T11:59:00Z")).nextResetAt).toBe(
      "2026-12-07T12:00:00.000Z",
    );
    // 12:00 UTC is 7:00 AM EST: the new week is open.
    const opened = submissionWeek(new Date("2026-12-07T12:00:00Z"));
    expect(opened.weekStart).toBe("2026-12-07");
    expect(opened.opensAt).toBe("2026-12-07T12:00:00.000Z");
    expect(opened.nextResetAt).toBe("2026-12-14T12:00:00.000Z");
  });

  it("keeps a Sunday-night upload in the week the team is about to hear", () => {
    expect(submissionWeek(new Date("2026-12-06T23:00:00Z")).weekStart).toBe("2026-11-30");
  });

  it("keeps the closing week in the deck after Monday's reset", () => {
    // A Sunday-night track is filed under 2026-11-30, so Monday's deck (week 2026-12-07) still has to carry it.
    expect(reviewWeeks("2026-12-07")).toEqual(["2026-11-30", "2026-12-07"]);
    expect(reviewWeeks("2026-01-05")).toEqual(["2025-12-29", "2026-01-05"]);
    expect(reviewWeeks("2026-12-07")).toContain(
      submissionWeek(new Date("2026-12-07T04:31:00Z")).weekStart,
    );
  });

  it("moves the reset with daylight saving instead of drifting an hour", () => {
    // US daylight saving starts Sunday 2026-03-08. Monday 2026-03-09 7:00 AM is EDT, 11:00 UTC.
    expect(submissionWeek(new Date("2026-03-09T10:59:00Z")).weekStart).toBe("2026-03-02");
    const spring = submissionWeek(new Date("2026-03-09T11:00:00Z"));
    expect(spring.weekStart).toBe("2026-03-09");
    expect(spring.nextResetAt).toBe("2026-03-16T11:00:00.000Z");
  });

  it("steps back by whole weeks on the calendar", () => {
    expect(weekStartBefore("2026-12-07", 1)).toBe("2026-11-30");
    expect(weekStartBefore("2026-12-07", 3)).toBe("2026-11-16");
    expect(weekStartBefore("2026-01-05", 1)).toBe("2025-12-29");
  });
});

describe("the weekly caps", () => {
  it("stops taking tracks at fifty", () => {
    expect(queueOpen(49)).toBe(true);
    expect(queueOpen(WEEKLY_TRACK_CAP)).toBe(false);
    expect(WEEKLY_TRACK_CAP).toBe(50);
  });

  it("gives an artist two a week, and one after three filled weeks", () => {
    expect(artistWeeklyLimit(0)).toBe(ARTIST_WEEKLY_LIMIT);
    expect(artistWeeklyLimit(FULL_WEEKS_BEFORE_TIGHTENING - 1)).toBe(ARTIST_WEEKLY_LIMIT);
    expect(artistWeeklyLimit(FULL_WEEKS_BEFORE_TIGHTENING)).toBe(ARTIST_LIMIT_AFTER_FULL_WEEKS);
    expect(ARTIST_LIMIT_AFTER_FULL_WEEKS).toBe(1);
  });

  it("refuses a full queue before it refuses one artist", () => {
    expect(submissionCheck({ used: 50, mine: 0, limit: 2 })).toEqual({
      ok: false,
      reason: "Our ears are full! The queue opens again Monday at 7:00 AM ET.",
    });
    expect(submissionCheck({ used: 20, mine: 2, limit: 2 })).toEqual({
      ok: false,
      reason: "You have reached your submission limit for this week.",
    });
    expect(submissionCheck({ used: 20, mine: 1, limit: 2 })).toEqual({ ok: true });
  });
});

describe("votes and the Spotlight", () => {
  it("counts both passes and approves at three positive votes", () => {
    const tally = voteTally([
      { voterId: "a", round: 1, vote: "approve" },
      { voterId: "a", round: 2, vote: "approve" },
      { voterId: "b", round: 1, vote: "pass" },
      { voterId: "c", round: 1, vote: "approve" },
    ]);
    expect(tally).toEqual({ approvals: 3, passes: 1, net: 2 });
    expect(isPlaylistApproved(tally)).toBe(true);
    expect(isPlaylistApproved({ approvals: APPROVAL_VOTES - 1 })).toBe(false);
  });

  const candidate = (
    submissionId: string,
    approvals: number,
    passes: number,
    createdAt = "2026-12-07T12:00:00.000Z",
  ): SpotlightCandidate => ({
    submissionId,
    trackTitle: submissionId,
    artistName: "Artist",
    approvals,
    passes,
    createdAt,
  });

  it("ranks approved tracks by approvals, then net, then arrival", () => {
    const ranked = rankSpotlightCandidates([
      candidate("unapproved", 2, 0),
      candidate("fewer", 3, 0),
      candidate("more", 5, 1),
      candidate("tie-late", 4, 2, "2026-12-08T12:00:00.000Z"),
      candidate("tie-early", 4, 2, "2026-12-07T12:00:00.000Z"),
    ]);
    expect(ranked.map((c) => c.submissionId)).toEqual(["more", "tie-early", "tie-late", "fewer"]);
    expect(weeklySpotlightPick([candidate("unapproved", 2, 0)])).toBeNull();
    expect(weeklySpotlightPick(ranked)?.submissionId).toBe("more");
  });
});
