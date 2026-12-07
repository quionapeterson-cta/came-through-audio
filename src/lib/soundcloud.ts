/**
 * SoundCloud & Artist Spotlight submissions (founder, 2026-12-07).
 *
 * The rules live here so the page, the server and the tests read one copy: fifty tracks a week for the whole queue, two
 * a week from one artist, and one a week once three weeks in a row have filled. A new week opens Monday at 7:00 AM in
 * the company's own clock (America/New_York), so the reset never drifts when daylight saving changes.
 *
 * A submission is played twice in the staff swipe session, and a track reaches the playlist at three positive staff
 * votes. The highest-approved track of the week is the Artist Spotlight candidate an admin publishes on the homepage.
 */
export const SOUNDCLOUD_BUCKET = "soundcloud-submissions";
export const WEEKLY_TRACK_CAP = 50;
export const ARTIST_WEEKLY_LIMIT = 2;
/** Three filled weeks in a row move every artist down to one submission until a week does not fill. */
export const FULL_WEEKS_BEFORE_TIGHTENING = 3;
export const ARTIST_LIMIT_AFTER_FULL_WEEKS = 1;
/** Positive staff votes that put a track on the playlist. */
export const APPROVAL_VOTES = 3;
/** Each track is reviewed on two passes, so an editor can live with it once before deciding. */
export const VOTE_ROUNDS = [1, 2] as const;
/** 25 MB is a long MP3 and well inside the project's storage limit. */
export const MAX_MP3_BYTES = 25 * 1024 * 1024;
export const MP3_TYPES = ["audio/mpeg", "audio/mp3", "audio/mpeg3", "audio/x-mpeg-3"] as const;
/** The founder's official playlist (given 2026-12-07): shown to staff on the A&R page and to artists on the submission page. */
export const SOUNDCLOUD_PLAYLIST_URL = "https://on.soundcloud.com/7M34cz2VoUVvhZhXC5";

export const FOCUS_GENRES = [
  "Hip-Hop / Rap",
  "R&B / Soul",
  "Pop",
  "Rock",
  "Alternative",
  "Country",
  "Electronic / Dance",
  "Afrobeats",
  "Latin",
  "Jazz",
  "Gospel / Christian",
  "Classical",
  "Reggae",
  "Other",
] as const;
export type FocusGenre = (typeof FOCUS_GENRES)[number];

export type VoteChoice = "approve" | "pass";
export type VoteRound = (typeof VOTE_ROUNDS)[number];

const RESET_TIME_ZONE = "America/New_York";
const RESET_HOUR = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The clock in the reset zone, read without the host's own timezone getting a vote. */
function partsInResetZone(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RESET_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour: pick("hour"),
    minute: pick("minute"),
    second: pick("second"),
  };
}

/** The UTC moment of a wall-clock time in the reset zone, corrected twice for the zone's offset. */
function utcForResetZone(year: number, month: number, day: number) {
  const target = Date.UTC(year, month - 1, day, RESET_HOUR, 0, 0);
  let guess = target;
  for (let i = 0; i < 2; i += 1) {
    const p = partsInResetZone(new Date(guess));
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess += target - asUtc;
  }
  return new Date(guess);
}

const isoDate = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** A `YYYY-MM-DD` week start, moved back by whole weeks without the timezone shifting the date. */
export function weekStartBefore(weekStart: string, weeks: number): string {
  const [year, month, day] = weekStart.split("-").map(Number);
  const moved = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1) - weeks * 7 * DAY_MS);
  return isoDate(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

/**
 * The weeks a staff session still carries: this week, plus the one before it. A track uploaded late on Sunday is filed
 * under the week that just ended, so a deck that read only `weekStart` dropped it at Monday's 7:00 AM reset, before
 * anyone heard it (founder, 2026-12-07: two Sunday-night tracks vanished from the queue that way). The previous week is
 * included so those tracks are still in the deck the team opens on Monday, and its leftovers do not disappear.
 */
export function reviewWeeks(weekStart: string): string[] {
  return [weekStartBefore(weekStart, 1), weekStart];
}

export type SubmissionWeek = {
  /** The Monday this submission week belongs to, as a plain date. */
  weekStart: string;
  /** The moment the week opened: Monday 7:00 AM in the reset zone. */
  opensAt: string;
  /** The moment the next week opens and the counter resets. */
  nextResetAt: string;
};

/**
 * The submission week `now` falls in. Before Monday 7:00 AM the week that just ended is still the open one, so a late
 * Sunday-night upload goes into the queue the team is about to listen to rather than a week that has not opened.
 */
export function submissionWeek(now: Date = new Date()): SubmissionWeek {
  const local = partsInResetZone(now);
  const localDay = Date.UTC(local.year, local.month - 1, local.day);
  const weekday = new Date(localDay).getUTCDay();
  let daysBack = (weekday + 6) % 7;
  if (weekday === 1 && local.hour < RESET_HOUR) daysBack = 7;
  const start = new Date(localDay - daysBack * DAY_MS);
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth() + 1;
  const day = start.getUTCDate();
  const next = new Date(start.getTime() + 7 * DAY_MS);
  return {
    weekStart: isoDate(year, month, day),
    opensAt: utcForResetZone(year, month, day).toISOString(),
    nextResetAt: utcForResetZone(
      next.getUTCFullYear(),
      next.getUTCMonth() + 1,
      next.getUTCDate(),
    ).toISOString(),
  };
}

/** Whether the queue takes another track this week. */
export function queueOpen(used: number, cap: number = WEEKLY_TRACK_CAP): boolean {
  return used < cap;
}

/** Two submissions a week, or one once the three weeks before this one all filled. */
export function artistWeeklyLimit(filledWeeksInARow: number): number {
  return filledWeeksInARow >= FULL_WEEKS_BEFORE_TIGHTENING
    ? ARTIST_LIMIT_AFTER_FULL_WEEKS
    : ARTIST_WEEKLY_LIMIT;
}

export type SubmissionCheck = { ok: true } | { ok: false; reason: string };

/** Why a track cannot be submitted right now, or that it can. The server asks this before every upload. */
export function submissionCheck(input: {
  used: number;
  mine: number;
  limit: number;
  cap?: number;
}): SubmissionCheck {
  const cap = input.cap ?? WEEKLY_TRACK_CAP;
  if (!queueOpen(input.used, cap))
    return { ok: false, reason: "Our ears are full! The queue opens again Monday at 7:00 AM ET." };
  if (input.mine >= input.limit)
    return { ok: false, reason: "You have reached your submission limit for this week." };
  return { ok: true };
}

export type Vote = { voterId: string; round: number; vote: VoteChoice };

/**
 * The votes on one track, counted across both passes. Three positive votes put it on the playlist; the net is the
 * tiebreaker when two tracks share a positive count in the Spotlight ranking.
 */
export function voteTally(votes: Vote[]): { approvals: number; passes: number; net: number } {
  const approvals = votes.filter((v) => v.vote === "approve").length;
  const passes = votes.filter((v) => v.vote === "pass").length;
  return { approvals, passes, net: approvals - passes };
}

export function isPlaylistApproved(tally: { approvals: number }): boolean {
  return tally.approvals >= APPROVAL_VOTES;
}

export type SpotlightCandidate = {
  submissionId: string;
  trackTitle: string;
  artistName: string;
  approvals: number;
  passes: number;
  createdAt: string;
};

/**
 * The weekly ranking: most positive votes first, then the better net, then whoever arrived first. Only a track the
 * team already approved is a Spotlight candidate.
 */
export function rankSpotlightCandidates(candidates: SpotlightCandidate[]): SpotlightCandidate[] {
  return [...candidates]
    .filter((c) => isPlaylistApproved(c))
    .sort(
      (a, b) =>
        b.approvals - a.approvals ||
        b.approvals - b.passes - (a.approvals - a.passes) ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

/** The one track an admin can publish as this week's Artist Spotlight, or null when nothing is approved yet. */
export function weeklySpotlightPick(candidates: SpotlightCandidate[]): SpotlightCandidate | null {
  return rankSpotlightCandidates(candidates)[0] ?? null;
}

/** A short label for the file input's rules, shown under it. */
export const mp3RuleLabel = "MP3 only · 25 MB max";
