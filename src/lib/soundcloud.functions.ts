import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireStaffAccess } from "@/lib/staff-access.server";
import { canPublishArtistSpotlight } from "@/lib/departments";
import { safeFileName } from "@/lib/staff-submissions";
import {
  FOCUS_GENRES,
  MAX_MP3_BYTES,
  MP3_TYPES,
  SOUNDCLOUD_BUCKET,
  VOTE_ROUNDS,
  WEEKLY_TRACK_CAP,
  reviewWeeks,
  submissionCheck,
  submissionWeek,
  voteTally,
  weeklySpotlightPick,
  type VoteChoice,
} from "@/lib/soundcloud";
import {
  publishSpotlightForWeek,
  queueNumbersForWeek,
  readWeeklySpotlight,
  submitTrackForUser,
  voteOnTrack,
  type TrackRow,
  type VoteRow,
  type WeeklyArtistSpotlight,
} from "@/lib/soundcloud.server";

/**
 * The SoundCloud submission queue and the staff A&R session (founder, 2026-12-07).
 *
 * The server is the source of truth for every cap: the form is a courtesy, and each upload asks again before it issues
 * a signed URL. MP3s go straight to the private bucket with that signed URL, so a 25 MB file never travels through a
 * server function's payload. Staff reads and votes use the service role after `requireStaffAccess`, which is the same
 * `resolveAccess` gate the rest of the admin panels use.
 */
const adminDb = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

/** The public ticker: how much of this week's queue is gone, and when it fills up again. */
export const getSoundcloudQueueStatus = createServerFn({ method: "GET" }).handler(async () => {
  const week = submissionWeek();
  const db = await adminDb();
  const { used, limit } = await queueNumbersForWeek(db, week.weekStart);
  return {
    weekStart: week.weekStart,
    opensAt: week.opensAt,
    resetsAt: week.nextResetAt,
    used,
    cap: WEEKLY_TRACK_CAP,
    open: used < WEEKLY_TRACK_CAP,
    artistLimit: limit,
  };
});

/** The signed-in artist's own standing: whether the queue is open, and how many of their slots are gone. */
export const getMySoundcloudStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const week = submissionWeek();
    const db = await adminDb();
    const { used, limit } = await queueNumbersForWeek(db, week.weekStart);
    const { count } = await db
      .from("soundcloud_submissions")
      .select("id", { count: "exact", head: true })
      .eq("week_start", week.weekStart)
      .eq("user_id", context.userId);
    const mine = count ?? 0;
    const check = submissionCheck({ used, mine, limit });
    return {
      weekStart: week.weekStart,
      resetsAt: week.nextResetAt,
      used,
      cap: WEEKLY_TRACK_CAP,
      mine,
      limit,
      open: used < WEEKLY_TRACK_CAP,
      canSubmit: check.ok,
      reason: check.ok ? null : check.reason,
    };
  });

/** A signed upload URL for one MP3. The server picks the path, so a row can never point at another artist's file. */
export const createSoundcloudUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(200),
        size: z.number().int().positive().max(MAX_MP3_BYTES),
        type: z.string().trim().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ path: string; token: string }> => {
    const week = submissionWeek();
    const db = await adminDb();
    const { used, limit } = await queueNumbersForWeek(db, week.weekStart);
    const { count } = await db
      .from("soundcloud_submissions")
      .select("id", { count: "exact", head: true })
      .eq("week_start", week.weekStart)
      .eq("user_id", context.userId);
    const check = submissionCheck({ used, mine: count ?? 0, limit });
    if (!check.ok) throw new Error(check.reason);
    const isMp3 = (MP3_TYPES as readonly string[]).includes(data.type) || /\.mp3$/i.test(data.name);
    if (!isMp3) throw new Error("Upload an MP3 — that is the only format the queue takes.");
    const path = `${context.userId}/${crypto.randomUUID()}/${safeFileName(data.name)}`;
    const { data: signed, error } = await db.storage
      .from(SOUNDCLOUD_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !signed)
      throw new Error("Couldn't start the upload. Has migration 20261207033808 been run?");
    return { path, token: signed.token };
  });

const trackInput = z.object({
  trackTitle: z.string().trim().min(1, "Add the track title").max(120),
  artistName: z.string().trim().min(1, "Add the artist or band name").max(120),
  genre: z.enum(FOCUS_GENRES),
  mp3Path: z.string().trim().min(1).max(500),
  agreement: z.literal(true, { message: "Agree to the playlist terms to submit." }),
});

/** Save the submission once its MP3 is in the bucket. The caps are checked once more, against the queue as it is now. */
export const submitSoundcloudTrack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => trackInput.parse(d))
  .handler(async ({ data, context }) => {
    const db = await adminDb();
    try {
      const saved = await submitTrackForUser(db, context.userId, {
        trackTitle: data.trackTitle,
        artistName: data.artistName,
        genre: data.genre,
        mp3Path: data.mp3Path,
        weekStart: submissionWeek().weekStart,
      });
      return { ok: true as const, weekStart: saved.weekStart };
    } catch (error) {
      // A file that never became a row would sit in the private bucket for good. The path was checked against this
      // user's own folder inside submitTrackForUser, and the original refusal is still what the artist sees.
      try {
        await db.storage.from(SOUNDCLOUD_BUCKET).remove([data.mp3Path]);
      } catch {
        /* the submission error matters more than a cleanup failure */
      }
      throw error;
    }
  });

export type MySoundcloudTrack = {
  id: string;
  trackTitle: string;
  artistName: string;
  genre: string;
  createdAt: string;
  approved: boolean;
};

/** What the artist has in this week's queue, so the page can say "in review" instead of pretending it vanished. */
export const getMySoundcloudTracks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MySoundcloudTrack[]> => {
    const week = submissionWeek();
    const db = await adminDb();
    const { data } = await db
      .from("soundcloud_submissions")
      .select("id, track_title, artist_name, genre, created_at, approved_at")
      .eq("user_id", context.userId)
      .in("week_start", reviewWeeks(week.weekStart))
      .order("created_at");
    return (
      (data ?? []) as {
        id: string;
        track_title: string;
        artist_name: string;
        genre: string;
        created_at: string;
        approved_at: string | null;
      }[]
    ).map((row) => ({
      id: row.id,
      trackTitle: row.track_title,
      artistName: row.artist_name,
      genre: row.genre,
      createdAt: row.created_at,
      approved: !!row.approved_at,
    }));
  });

export type SwipeCard = {
  key: string;
  submissionId: string;
  round: number;
  trackTitle: string;
  artistName: string;
  genre: string;
  audioUrl: string | null;
  approvals: number;
  passes: number;
};

export type ArSwipeDeck = {
  weekStart: string;
  nextResetAt: string;
  totalTracks: number;
  reviewed: number;
  approvedTracks: number;
  cards: SwipeCard[];
};

/**
 * The staff session's deck: every track this week, each shown twice. A staff member's own votes are removed, so a
 * reload resumes where they stopped instead of replaying what they already decided.
 */
export const getArSwipeDeck = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ArSwipeDeck> => {
    await requireStaffAccess(context, "The A&R queue is for staff.");
    const week = submissionWeek();
    const db = await adminDb();
    // This week and the week before it: a Sunday-night upload is filed under the closing week, and must still be in the
    // deck on Monday instead of disappearing at the 7:00 AM reset.
    const { data: trackRows, error } = await db
      .from("soundcloud_submissions")
      .select("*")
      .in("week_start", reviewWeeks(week.weekStart))
      .order("week_start")
      .order("created_at")
      .limit(WEEKLY_TRACK_CAP * 2);
    if (error) throw new Error("Couldn't load this week's queue.");
    const tracks = (trackRows ?? []) as TrackRow[];
    const ids = tracks.map((t) => t.id);

    let votes: VoteRow[] = [];
    if (ids.length) {
      const { data } = await db
        .from("soundcloud_votes")
        .select("submission_id, voter_id, round, vote")
        .in("submission_id", ids);
      votes = (data ?? []) as VoteRow[];
    }

    const signed = new Map<string, string>();
    await Promise.all(
      tracks.map(async (t) => {
        const { data } = await db.storage
          .from(SOUNDCLOUD_BUCKET)
          .createSignedUrl(t.mp3_path, 60 * 60 * 6);
        if (data?.signedUrl) signed.set(t.id, data.signedUrl);
      }),
    );

    const mine = new Set(
      votes
        .filter((v) => v.voter_id === context.userId)
        .map((v) => `${v.submission_id}:${v.round}`),
    );
    const cards: SwipeCard[] = [];
    for (const t of tracks) {
      const tally = voteTally(
        votes
          .filter((v) => v.submission_id === t.id)
          .map((v) => ({
            voterId: v.voter_id,
            round: v.round,
            vote: v.vote,
          })),
      );
      for (const round of VOTE_ROUNDS) {
        if (mine.has(`${t.id}:${round}`)) continue;
        cards.push({
          key: `${t.id}:${round}`,
          submissionId: t.id,
          round,
          trackTitle: t.track_title,
          artistName: t.artist_name,
          genre: t.genre,
          audioUrl: signed.get(t.id) ?? null,
          approvals: tally.approvals,
          passes: tally.passes,
        });
      }
    }
    const reviewed = tracks.reduce(
      (n, t) => n + VOTE_ROUNDS.filter((r) => mine.has(`${t.id}:${r}`)).length,
      0,
    );
    return {
      weekStart: week.weekStart,
      nextResetAt: week.nextResetAt,
      totalTracks: tracks.length,
      reviewed,
      approvedTracks: tracks.filter((t) => !!t.approved_at).length,
      cards,
    };
  });

/** One vote. Three positive staff votes mark the track approved for the SoundCloud playlist. */
export const castSwipeVote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        submissionId: z.string().uuid(),
        round: z.union([z.literal(1), z.literal(2)]),
        vote: z.enum(["approve", "pass"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireStaffAccess(context, "The A&R queue is for staff.");
    const db = await adminDb();
    return voteOnTrack(db, context.userId, {
      submissionId: data.submissionId,
      round: data.round,
      vote: data.vote as VoteChoice,
    });
  });

export type SpotlightRankRow = {
  submissionId: string;
  trackTitle: string;
  artistName: string;
  genre: string;
  approvals: number;
  passes: number;
  approved: boolean;
  createdAt: string;
};

export type SpotlightBoard = {
  weekStart: string;
  nextResetAt: string;
  rows: SpotlightRankRow[];
  topId: string | null;
  published: {
    submissionId: string;
    blurb: string;
    playlistUrl: string;
    publishedAt: string;
  } | null;
};

/** The weekly ranking and the week's published Spotlight, for the admin who decides what reaches the homepage. */
export const getArtistSpotlightBoard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SpotlightBoard> => {
    await requireStaffAccess(context, "The A&R queue is for staff.");
    const week = submissionWeek();
    const db = await adminDb();
    const { data: trackRows } = await db
      .from("soundcloud_submissions")
      .select("*")
      .eq("week_start", week.weekStart)
      .order("created_at");
    const tracks = (trackRows ?? []) as TrackRow[];
    const ids = tracks.map((t) => t.id);
    let votes: VoteRow[] = [];
    if (ids.length) {
      const { data } = await db
        .from("soundcloud_votes")
        .select("submission_id, voter_id, round, vote")
        .in("submission_id", ids);
      votes = (data ?? []) as VoteRow[];
    }
    const rows: SpotlightRankRow[] = tracks
      .map((t) => {
        const tally = voteTally(
          votes
            .filter((v) => v.submission_id === t.id)
            .map((v) => ({
              voterId: v.voter_id,
              round: v.round,
              vote: v.vote,
            })),
        );
        return {
          submissionId: t.id,
          trackTitle: t.track_title,
          artistName: t.artist_name,
          genre: t.genre,
          approvals: tally.approvals,
          passes: tally.passes,
          approved: !!t.approved_at,
          createdAt: t.created_at,
        };
      })
      .sort(
        (a, b) =>
          b.approvals - a.approvals ||
          b.approvals - b.passes - (a.approvals - a.passes) ||
          a.createdAt.localeCompare(b.createdAt),
      );
    const { data: publishedRow } = await db
      .from("soundcloud_spotlights")
      .select("*")
      .eq("week_start", week.weekStart)
      .maybeSingle();
    return {
      weekStart: week.weekStart,
      nextResetAt: week.nextResetAt,
      rows,
      topId:
        weeklySpotlightPick(
          rows.map((row) => ({
            submissionId: row.submissionId,
            trackTitle: row.trackTitle,
            artistName: row.artistName,
            approvals: row.approvals,
            passes: row.passes,
            createdAt: row.createdAt,
          })),
        )?.submissionId ?? null,
      published: publishedRow
        ? {
            submissionId: publishedRow.submission_id,
            blurb: publishedRow.editorial_blurb,
            playlistUrl: publishedRow.playlist_url ?? "",
            publishedAt: publishedRow.published_at,
          }
        : null,
    };
  });

/**
 * Publish (or replace) this week's Artist Spotlight. A super admin or the Marketing lead may do it, and only a track the
 * team already approved can go up.
 */
export const publishWeeklySpotlight = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        submissionId: z.string().uuid(),
        editorialBlurb: z.string().trim().min(1, "Write the blurb").max(800),
        playlistUrl: z.string().trim().max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const access = await requireStaffAccess(context, "Only staff publish the Artist Spotlight.");
    if (!canPublishArtistSpotlight(access))
      throw new Error(
        "Only a super admin or the Marketing lead can publish the Weekly Artist Spotlight.",
      );
    const db = await adminDb();
    return publishSpotlightForWeek(db, { ...data, publishedBy: context.userId });
  });

export type { WeeklyArtistSpotlight };

/** The homepage's Weekly Artist Spotlight. Null until an admin publishes one, so the section stays out of the page. */
export const getWeeklySpotlight = createServerFn({ method: "GET" }).handler(
  async (): Promise<WeeklyArtistSpotlight | null> => readWeeklySpotlight(await adminDb()),
);
