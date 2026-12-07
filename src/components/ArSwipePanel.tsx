import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  ExternalLink,
  Headphones,
  Loader2,
  Music,
  RotateCcw,
  Star,
  ThumbsDown,
  Trophy,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  castSwipeVote,
  getArSwipeDeck,
  getArtistSpotlightBoard,
  publishWeeklySpotlight,
} from "@/lib/soundcloud.functions";
import { APPROVAL_VOTES, SOUNDCLOUD_PLAYLIST_URL } from "@/lib/soundcloud";

/**
 * The staff A&R session (founder, 2026-12-07): one unreviewed submission at a time, each track twice, Pass on the left
 * and Approve on the right. The MP3 is the submission itself, so the card plays it directly — a SoundCloud iframe would
 * need a SoundCloud track URL, which an upload to our queue does not have.
 *
 * Three positive staff votes approve a track for the SoundCloud playlist. The week's most-approved track is the
 * Spotlight pick, and the publish form below writes it to the homepage with the admin's own blurb.
 */
export function ArSwipePanel({ canPublish }: { canPublish: boolean }) {
  const qc = useQueryClient();
  const deckFn = useServerFn(getArSwipeDeck);
  const boardFn = useServerFn(getArtistSpotlightBoard);
  const voteFn = useServerFn(castSwipeVote);

  const deck = useQuery({ queryKey: ["ar-deck"], queryFn: () => deckFn() });
  const board = useQuery({ queryKey: ["ar-board"], queryFn: () => boardFn() });

  const [decided, setDecided] = useState<string[]>([]);
  const [drag, setDrag] = useState(0);
  const [voting, setVoting] = useState(false);
  const [notice, setNotice] = useState("");
  const startX = useRef<number | null>(null);

  // A new week is a new deck: the keys from last week must not hide this week's first card.
  useEffect(() => setDecided([]), [deck.data?.weekStart]);

  const cards = (deck.data?.cards ?? []).filter((c) => !decided.includes(c.key));
  const card = cards[0];
  const progress =
    deck.data && deck.data.totalTracks
      ? Math.round((deck.data.reviewed / (deck.data.totalTracks * 2)) * 100)
      : 0;

  async function vote(choice: "approve" | "pass") {
    if (!card || voting) return;
    setVoting(true);
    setNotice("");
    try {
      const result = await voteFn({
        data: { submissionId: card.submissionId, round: card.round, vote: choice },
      });
      setDecided((rows) => [...rows, card.key]);
      if (result.approved && card.approvals < APPROVAL_VOTES)
        setNotice(`“${card.trackTitle}” is approved for the SoundCloud playlist.`);
      else if (choice === "approve")
        setNotice(
          `${result.approvals} of ${APPROVAL_VOTES} positive votes for “${card.trackTitle}”.`,
        );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["ar-deck"] }),
        qc.invalidateQueries({ queryKey: ["ar-board"] }),
      ]);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Couldn't save that vote.");
    } finally {
      setVoting(false);
      // A refused vote used to leave the card rotated, as if it had been swiped.
      setDrag(0);
    }
  }

  function release() {
    const dx = drag;
    startX.current = null;
    if (dx > 100) void vote("approve");
    else if (dx < -100) void vote("pass");
    else setDrag(0);
  }

  return (
    <div className="space-y-10">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Daily swipe session</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              About fifteen minutes covers the week&apos;s queue. A track filed before Monday&apos;s
              7:00 AM reset stays in the deck until it is heard, and every track comes back for a
              second listen, so a grower gets its chance.
            </p>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-muted-foreground">
              {deck.data?.totalTracks ?? 0} tracks · {deck.data?.approvedTracks ?? 0} approved
            </span>
            <span className="rounded-full border border-border px-3 py-1 font-semibold">
              {progress}% swiped
            </span>
            {/* Where the approved tracks actually live, so the team can open the playlist the session feeds. */}
            <a
              href={SOUNDCLOUD_PLAYLIST_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline"
            >
              <ExternalLink className="h-4 w-4" /> Official playlist
            </a>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
      </section>

      {notice ? (
        <p className="rounded-xl border border-primary/40 bg-primary/5 px-4 py-3 text-sm font-semibold">
          {notice}
        </p>
      ) : null}

      {deck.isLoading ? (
        <p className="text-muted-foreground">Loading the queue…</p>
      ) : deck.isError ? (
        <p className="text-destructive">Couldn&apos;t load the queue.</p>
      ) : !card ? (
        <section className="rounded-2xl border border-border bg-card p-10 text-center">
          <Check className="mx-auto h-9 w-9 text-primary" />
          <h3 className="mt-3 text-xl font-bold">You&apos;re caught up</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            {deck.data?.totalTracks
              ? "You've swiped every track in this week's queue. The Spotlight pick is below."
              : "No tracks have come in this week yet."}
          </p>
        </section>
      ) : (
        <section className="mx-auto max-w-xl">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <span>{card.round === 1 ? "First listen" : "Second listen"}</span>
            <span>{cards.length} cards left</span>
          </div>
          <div
            role="group"
            aria-label={`${card.trackTitle} by ${card.artistName}`}
            onPointerDown={(e) => {
              // The MP3's own scrubber owns the pointer: dragging its seek bar must never vote.
              if ((e.target as HTMLElement).closest("audio")) return;
              startX.current = e.clientX;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (startX.current !== null) setDrag(e.clientX - startX.current);
            }}
            onPointerUp={release}
            onPointerCancel={() => {
              startX.current = null;
              setDrag(0);
            }}
            style={{
              transform: `translateX(${drag}px) rotate(${drag / 30}deg)`,
              transition: startX.current === null ? "transform 180ms ease-out" : "none",
              touchAction: "pan-y",
            }}
            className="relative select-none rounded-3xl border border-border bg-card p-6 shadow-xl sm:p-8"
          >
            {drag > 20 ? (
              <span className="pointer-events-none absolute right-5 top-5 rounded-full border-2 border-emerald-500 px-3 py-1 text-sm font-bold uppercase tracking-wide text-emerald-500">
                Approve
              </span>
            ) : null}
            {drag < -20 ? (
              <span className="pointer-events-none absolute left-5 top-5 rounded-full border-2 border-destructive px-3 py-1 text-sm font-bold uppercase tracking-wide text-destructive">
                Pass
              </span>
            ) : null}

            <p className="text-xs font-bold uppercase tracking-[2px] text-primary">{card.genre}</p>
            <h3 className="mt-2 text-2xl font-extrabold leading-tight">{card.trackTitle}</h3>
            <p className="mt-1 flex items-center gap-2 text-muted-foreground">
              <Music className="h-4 w-4" /> {card.artistName}
            </p>

            <div className="mt-5 rounded-xl bg-muted/60 p-3">
              {card.audioUrl ? (
                <audio
                  key={card.key}
                  src={card.audioUrl}
                  controls
                  preload="metadata"
                  className="w-full"
                >
                  Your browser can&apos;t play this MP3.
                </audio>
              ) : (
                <p className="text-sm text-muted-foreground">
                  The audio link couldn&apos;t be signed. Reload the session.
                </p>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
              <span>
                {card.approvals} positive · {card.passes} pass
              </span>
              <span>Needs {APPROVAL_VOTES} positive</span>
            </div>

            <p className="mt-4 text-center text-xs text-muted-foreground">
              Swipe the card, or use the buttons below.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={voting}
              onClick={() => void vote("pass")}
              className="h-16 rounded-2xl border-2 text-base font-bold"
            >
              {voting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ThumbsDown className="h-5 w-5" />
              )}
              Pass (Left)
            </Button>
            <Button
              type="button"
              disabled={voting}
              onClick={() => void vote("approve")}
              className="h-16 rounded-2xl text-base font-bold"
            >
              {voting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Check className="h-5 w-5" />
              )}
              Approve (Right)
            </Button>
          </div>
          <button
            type="button"
            onClick={() => {
              setDecided([]);
              void qc.invalidateQueries({ queryKey: ["ar-deck"] });
            }}
            className="mx-auto mt-3 flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3 w-3" /> Refresh the queue
          </button>
        </section>
      )}

      <SpotlightBoard
        board={board.data}
        loading={board.isLoading}
        failed={board.isError}
        canPublish={canPublish}
        onPublished={() => {
          void qc.invalidateQueries({ queryKey: ["ar-board"] });
          void qc.invalidateQueries({ queryKey: ["weekly-spotlight"] });
        }}
      />
    </div>
  );
}

function SpotlightBoard({
  board,
  loading,
  failed,
  canPublish,
  onPublished,
}: {
  canPublish: boolean;
  board:
    | {
        weekStart: string;
        nextResetAt: string;
        rows: {
          submissionId: string;
          trackTitle: string;
          artistName: string;
          genre: string;
          approvals: number;
          passes: number;
          approved: boolean;
        }[];
        topId: string | null;
        published: {
          submissionId: string;
          blurb: string;
          playlistUrl: string;
          publishedAt: string;
        } | null;
      }
    | undefined;
  loading: boolean;
  failed: boolean;
  onPublished: () => void;
}) {
  const publish = useServerFn(publishWeeklySpotlight);
  const [blurb, setBlurb] = useState("");
  const [playlist, setPlaylist] = useState(SOUNDCLOUD_PLAYLIST_URL);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const top = board?.rows.find((r) => r.submissionId === board.topId);
  useEffect(() => {
    if (!board) return;
    setBlurb((current) => current || board.published?.blurb || "");
    setPlaylist((current) => current || board.published?.playlistUrl || SOUNDCLOUD_PLAYLIST_URL);
  }, [board]);

  async function publishPick() {
    if (!board || !top) return;
    setBusy(true);
    setMessage("");
    try {
      await publish({
        data: {
          weekStart: board.weekStart,
          submissionId: top.submissionId,
          editorialBlurb: blurb,
          playlistUrl: playlist,
        },
      });
      setMessage("Published to the homepage.");
      onPublished();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Couldn't publish the Spotlight.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <Trophy className="h-5 w-5 text-primary" /> Weekly Artist Spotlight
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The #1 highest-voted approved track is highlighted. Publish it with your own blurb and
            the official playlist link.
          </p>
        </div>
        {board?.published ? (
          <span className="rounded-full border border-primary px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
            Published this week
          </span>
        ) : null}
      </div>

      {loading ? (
        <p className="mt-4 text-muted-foreground">Loading the week…</p>
      ) : failed ? (
        <p className="mt-4 text-destructive">Couldn&apos;t load the week&apos;s votes.</p>
      ) : !board?.rows.length ? (
        <p className="mt-4 text-muted-foreground">No tracks in this week&apos;s queue yet.</p>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-4 py-2 font-semibold">#</th>
                  <th className="px-4 py-2 font-semibold">Track</th>
                  <th className="px-4 py-2 font-semibold">Artist</th>
                  <th className="px-4 py-2 font-semibold">Genre</th>
                  <th className="px-4 py-2 font-semibold">Positive</th>
                  <th className="px-4 py-2 font-semibold">Pass</th>
                  <th className="px-4 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {board.rows.map((row, i) => {
                  const isTop = row.submissionId === board.topId;
                  return (
                    <tr
                      key={row.submissionId}
                      className={`border-t border-border ${isTop ? "bg-primary/10" : ""}`}
                    >
                      <td className="px-4 py-2">{i + 1}</td>
                      <td className="px-4 py-2 font-semibold">
                        <span className="flex items-center gap-1.5">
                          {isTop ? <Star className="h-4 w-4 text-primary" /> : null}
                          {row.trackTitle}
                        </span>
                      </td>
                      <td className="px-4 py-2">{row.artistName}</td>
                      <td className="px-4 py-2">{row.genre}</td>
                      <td className="px-4 py-2">{row.approvals}</td>
                      <td className="px-4 py-2">{row.passes}</td>
                      <td className="px-4 py-2">
                        {row.approved ? (
                          <span className="inline-flex items-center gap-1 text-primary">
                            <Check className="h-4 w-4" /> Playlist
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <X className="h-4 w-4" /> Needs votes
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {top && !canPublish ? (
            <p className="mt-4 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              “{top.trackTitle}” is this week&apos;s pick. A super admin or the Marketing lead
              publishes it to the homepage.
            </p>
          ) : null}

          {top && canPublish ? (
            <div className="mt-5 rounded-xl border border-primary/40 p-4">
              <h3 className="flex items-center gap-2 font-bold">
                <Headphones className="h-4 w-4 text-primary" /> Publish “{top.trackTitle}” by{" "}
                {top.artistName}
              </h3>
              <Textarea
                value={blurb}
                onChange={(e) => setBlurb(e.target.value)}
                rows={3}
                maxLength={800}
                placeholder="A short editorial blurb for the homepage — what makes this track the week's pick?"
                className="mt-3"
              />
              <Input
                value={playlist}
                onChange={(e) => setPlaylist(e.target.value)}
                placeholder="Official SoundCloud playlist link (https://…)"
                className="mt-2"
              />
              {message ? <p className="mt-2 text-sm font-semibold">{message}</p> : null}
              <Button
                onClick={() => void publishPick()}
                disabled={busy || !blurb.trim()}
                className="mt-3"
              >
                {busy
                  ? "Publishing…"
                  : board.published
                    ? "Replace this week's Spotlight"
                    : "Publish to homepage"}
              </Button>
            </div>
          ) : null}

          {!top ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No track has {APPROVAL_VOTES} positive votes yet, so there is nothing to publish.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
