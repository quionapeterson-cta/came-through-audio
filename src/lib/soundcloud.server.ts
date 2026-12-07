import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  APPROVAL_VOTES,
  SOUNDCLOUD_BUCKET,
  WEEKLY_TRACK_CAP,
  artistWeeklyLimit,
  submissionCheck,
  voteTally,
  weekStartBefore,
  type FocusGenre,
  type VoteChoice,
  type VoteRound,
} from "./soundcloud";

/**
 * The database side of the SoundCloud queue, kept out of the server-function wrappers so the real flow can be exercised
 * against a project without an HTTP session (the disposable-account verification) and so every cap is checked in one
 * place. Nothing here decides who the caller is: the server functions above it do the auth and the staff gate.
 */
export type Db = SupabaseClient<Database>;

export type TrackRow = {
  id: string;
  user_id: string;
  track_title: string;
  artist_name: string;
  genre: string;
  mp3_path: string;
  week_start: string;
  approved_at: string | null;
  created_at: string;
};

export type VoteRow = {
  submission_id: string;
  voter_id: string;
  round: number;
  vote: VoteChoice;
};

export type WeeklyArtistSpotlight = {
  weekStart: string;
  trackTitle: string;
  artistName: string;
  genre: string;
  blurb: string;
  playlistUrl: string;
  audioUrl: string | null;
};

async function countWeek(db: Db, weekStart: string): Promise<number> {
  const { count } = await db
    .from("soundcloud_submissions")
    .select("id", { count: "exact", head: true })
    .eq("week_start", weekStart);
  return count ?? 0;
}

/**
 * How many of the weeks immediately before this one filled. Three in a row move every artist down to one submission; a
 * week that did not fill breaks the run.
 */
async function filledWeeksInARow(db: Db, weekStart: string): Promise<number> {
  let streak = 0;
  for (let back = 1; back <= 3; back += 1) {
    const used = await countWeek(db, weekStartBefore(weekStart, back));
    if (used < WEEKLY_TRACK_CAP) break;
    streak += 1;
  }
  return streak;
}

/** This week's usage, the filled run behind it, and the artist limit those two produce. */
export async function queueNumbersForWeek(db: Db, weekStart: string) {
  const [used, streak] = await Promise.all([
    countWeek(db, weekStart),
    filledWeeksInARow(db, weekStart),
  ]);
  return { used, streak, limit: artistWeeklyLimit(streak) };
}

async function mineThisWeek(db: Db, userId: string, weekStart: string): Promise<number> {
  const { count } = await db
    .from("soundcloud_submissions")
    .select("id", { count: "exact", head: true })
    .eq("week_start", weekStart)
    .eq("user_id", userId);
  return count ?? 0;
}

/**
 * Save one artist's track for the current week, rechecking the queue cap and their own limit against the rows as they
 * are now — the page's count is never trusted. The path must be in the artist's own folder.
 */
export async function submitTrackForUser(
  db: Db,
  userId: string,
  input: {
    trackTitle: string;
    artistName: string;
    genre: FocusGenre;
    mp3Path: string;
    weekStart: string;
  },
): Promise<{ weekStart: string }> {
  if (!input.mp3Path.startsWith(`${userId}/`))
    throw new Error("That file doesn't belong to your account.");
  const { used, limit } = await queueNumbersForWeek(db, input.weekStart);
  const mine = await mineThisWeek(db, userId, input.weekStart);
  const check = submissionCheck({ used, mine, limit });
  if (!check.ok) throw new Error(check.reason);
  const { error } = await db.from("soundcloud_submissions").insert({
    user_id: userId,
    track_title: input.trackTitle,
    artist_name: input.artistName,
    genre: input.genre,
    mp3_path: input.mp3Path,
    perpetual_playlist_agreement: true,
    week_start: input.weekStart,
  });
  if (error) {
    // The database guard raises the same two sentences the page shows; a DB error is otherwise generic.
    const message = error.message ?? "";
    if (message.includes("ears are full") || message.includes("submission limit"))
      throw new Error(message);
    throw new Error("We couldn't save the submission. Please try again.");
  }
  return { weekStart: input.weekStart };
}

/** One staff vote, counted across both passes. Three positive votes approve the track. */
export async function voteOnTrack(
  db: Db,
  voterId: string,
  input: { submissionId: string; round: VoteRound; vote: VoteChoice },
) {
  const { data: track, error } = await db
    .from("soundcloud_submissions")
    .select("id, approved_at")
    .eq("id", input.submissionId)
    .maybeSingle();
  if (error || !track) throw new Error("That track isn't in the queue any more.");
  const { error: voteError } = await db.from("soundcloud_votes").upsert(
    {
      submission_id: input.submissionId,
      voter_id: voterId,
      round: input.round,
      vote: input.vote,
    },
    { onConflict: "submission_id,voter_id,round" },
  );
  if (voteError) throw new Error("Couldn't save that vote. Try again.");
  const { data: rows } = await db
    .from("soundcloud_votes")
    .select("voter_id, round, vote")
    .eq("submission_id", input.submissionId);
  const tally = voteTally(
    ((rows ?? []) as { voter_id: string; round: number; vote: VoteChoice }[]).map((v) => ({
      voterId: v.voter_id,
      round: v.round,
      vote: v.vote,
    })),
  );
  let approved = !!track.approved_at;
  if (!approved && tally.approvals >= APPROVAL_VOTES) {
    await db
      .from("soundcloud_submissions")
      .update({ approved_at: new Date().toISOString() })
      .eq("id", input.submissionId);
    approved = true;
  }
  return { ok: true as const, ...tally, approved };
}

/** Publish (or replace) a week's Spotlight. Only an approved track from that week can go up. */
export async function publishSpotlightForWeek(
  db: Db,
  input: {
    weekStart: string;
    submissionId: string;
    editorialBlurb: string;
    playlistUrl: string;
    publishedBy: string;
  },
): Promise<{ ok: true }> {
  const { data: track } = await db
    .from("soundcloud_submissions")
    .select("id, approved_at, week_start")
    .eq("id", input.submissionId)
    .maybeSingle();
  if (!track || track.week_start !== input.weekStart)
    throw new Error("That track isn't in this week's queue.");
  if (!track.approved_at)
    throw new Error("The team hasn't approved that track yet (three positive votes).");
  const playlistUrl = input.playlistUrl.trim();
  if (playlistUrl && !/^https?:\/\//i.test(playlistUrl))
    throw new Error("The playlist link has to start with https://.");
  const { error } = await db.from("soundcloud_spotlights").upsert(
    {
      week_start: input.weekStart,
      submission_id: input.submissionId,
      editorial_blurb: input.editorialBlurb,
      playlist_url: playlistUrl || null,
      published_by: input.publishedBy,
      published_at: new Date().toISOString(),
    },
    { onConflict: "week_start" },
  );
  if (error) throw new Error("Couldn't publish the Spotlight. Try again.");
  return { ok: true };
}

/** The homepage's Weekly Artist Spotlight, or null until one is published. The audio link is short-lived and signed. */
export async function readWeeklySpotlight(db: Db): Promise<WeeklyArtistSpotlight | null> {
  const { data: row } = await db
    .from("soundcloud_spotlights")
    .select("*")
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!row) return null;
  const { data: track } = await db
    .from("soundcloud_submissions")
    .select("track_title, artist_name, genre, mp3_path")
    .eq("id", row.submission_id)
    .maybeSingle();
  if (!track) return null;
  const { data: signed } = await db.storage
    .from(SOUNDCLOUD_BUCKET)
    .createSignedUrl(track.mp3_path, 60 * 60 * 24 * 7);
  return {
    weekStart: row.week_start,
    trackTitle: track.track_title,
    artistName: track.artist_name,
    genre: track.genre,
    blurb: row.editorial_blurb,
    playlistUrl: row.playlist_url ?? "",
    audioUrl: signed?.signedUrl ?? null,
  };
}
