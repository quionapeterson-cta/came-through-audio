import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Lock, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { CelebrationStage, SharePanel } from "@/components/BadgeCelebration";
import { useBadges } from "@/hooks/useBadges";
import { badgePrefs, loadOnboarding, saveOnboarding, type Onboarding } from "@/lib/artist-profile";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  ALL_BADGES,
  BADGES,
  BADGE_TABS,
  COLLECTIONS,
  TIER_LABEL,
  badgeTab,
  tabTitle,
  earningPopup,
  isBigTier,
  limitText,
  rotationArt,
  withArtist,
  type BadgeDef,
  type BadgePrefs,
  type BadgeTab,
  type CollectionId,
} from "@/lib/badges";
import { ArtImage } from "@/components/ArtImage";
import { markBadgesSeen } from "@/lib/badge-events";
import { pickBadgeArt, resetMyBadges, type EarnedBadge } from "@/lib/badges.functions";
import { confirmAction } from "@/components/ConfirmHost";

export type BadgeState = {
  badge: BadgeDef;
  count: number;
  earned?: EarnedBadge | undefined;
  off: boolean;
  /** Art the founder replaced, if any. */ art?: string | undefined;
};

/** Every badge with the user's progress, plus the earned ones still waiting for their pop-up. */
export function useBadgeStates(userId: string | undefined) {
  const query = useBadges(userId);
  const states = useMemo(() => {
    const d = query.data;
    const held = new Map((d?.earned ?? []).map((e) => [e.id, e]));
    const off = new Set(d?.disabled ?? []);
    const art = d?.art ?? {};
    // A super admin's shelf carries the founder's own four; everyone else only ever sees the member badges.
    const list = d?.founder ? ALL_BADGES : BADGES;
    return list.map((badge): BadgeState => ({
      badge,
      count: d?.metrics[badge.metric] ?? 0,
      earned: held.get(badge.id),
      off: off.has(badge.id),
      art: art[badge.id],
    }));
  }, [query.data]);
  return {
    ...query,
    states,
    // undefined while the check is in flight, so a Free member never sees the upgrade note flash on a paid account.
    awarded: query.data?.awarded,
    unseen: states.filter((s) => s.earned && !s.earned.seenAt),
  };
}

/**
 * A badge's art path: the user's pick where it offers choices, else its rotation art for how many times it's been earned.
 * It stays a path (or the address it was saved as), so every surface can ask every address it has through ArtImage
 * (founder, 2026-12-09): returning a finished URL here is what left the share card with no badge in a preview.
 */
const artFor = (badge: BadgeDef, pick?: string | null, times = 1, override?: string) =>
  override ?? (pick && badge.choices?.includes(pick) ? pick : rotationArt(badge, times));
/** The art the shelf shows: the latest pick, or the badge's own art. */
/** Earned (or earned again) in the last 7 days. */
const isNew = (s: BadgeState) => {
  const last = s.earned?.log?.[s.earned.log.length - 1]?.at ?? s.earned?.earnedAt;
  return !!last && Date.now() - Date.parse(last) < 7 * 86_400_000;
};
/** The art a badge shows on the shelf and when shared. */
export const shelfArt = (s: BadgeState) =>
  artFor(
    s.badge,
    [...(s.earned?.log ?? [])].reverse().find((e) => e.pick)?.pick,
    s.earned?.times ?? 1,
    s.art,
  );

function TierChip({ badge }: { badge: BadgeDef }) {
  const label = TIER_LABEL[badge.tier];
  if (!label) return null;
  return (
    <span
      className={`${isBigTier(badge.tier) ? "cta-badge-gold" : "cta-badge-blue"} text-xs uppercase tracking-widest`}
    >
      {label}
    </span>
  );
}

/**
 * Celebrates badges as they're earned during a visit, following the user's settings: all, big moments only (others
 * get a quiet toast), or off (they wait, unseen, until celebrations are back on). Four or more at once show as one
 * summary. Badges already waiting when the page opens (earned while away) go straight to the shelf, marked New,
 * so logging in never starts with a string of pop-ups (founder, 2026-10-20).
 */
export function BadgeWatcher({
  userId,
  artist,
  eagle,
}: {
  userId: string;
  artist?: string | undefined;
  eagle?: boolean | undefined;
}) {
  const { unseen: waiting, isFetched, awarded } = useBadgeStates(userId);
  const arrived = useRef(false);
  const [queue, setQueue] = useState<BadgeState[]>([]);
  const [summary, setSummary] = useState<BadgeState[]>([]);
  // Badges already shown this visit, so a pop-up never repeats while the server copy catches up.
  const shown = useRef(new Set<string>());
  const unseen = waiting.filter((s) => !shown.current.has(`${s.badge.id}:${s.earned?.times}`));

  useEffect(() => {
    if (!isFetched || arrived.current) return;
    arrived.current = true;
    if (!unseen.length || badgePrefs(loadOnboarding(userId)).celebrations === "off") return;
    for (const s of unseen) shown.current.add(`${s.badge.id}:${s.earned?.times}`);
    void markBadgesSeen(
      userId,
      unseen.map((s) => s.badge.id),
    );
  }, [isFetched]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Re-checked here: the arrival effect above may have just set aside badges that were waiting at page open.
    const fresh = unseen.filter((s) => !shown.current.has(`${s.badge.id}:${s.earned?.times}`));
    if (!arrived.current || !fresh.length || queue.length || summary.length) return;
    const prefs = badgePrefs(loadOnboarding(userId));
    if (prefs.celebrations === "off") return;
    for (const s of fresh) shown.current.add(`${s.badge.id}:${s.earned?.times}`);
    const quiet = fresh.filter(
      (s) =>
        prefs.hidden.includes(s.badge.collection) ||
        (prefs.celebrations === "big" && !isBigTier(s.badge.tier)),
    );
    const loud = fresh.filter((s) => !quiet.includes(s));
    if (quiet.length) {
      void markBadgesSeen(
        userId,
        quiet.map((s) => s.badge.id),
      );
      for (const s of quiet.filter((q) => !prefs.hidden.includes(q.badge.collection)).slice(0, 3))
        toast.success(`New badge: ${s.badge.title}`);
    }
    if (loud.length >= 4) setSummary(loud);
    else setQueue(loud);
  }, [unseen.length, userId, isFetched]); // eslint-disable-line react-hooks/exhaustive-deps

  function next() {
    const [done, ...rest] = queue;
    if (done) void markBadgesSeen(userId, [done.badge.id]);
    setQueue(rest);
  }
  function closeSummary() {
    void markBadgesSeen(
      userId,
      summary.map((s) => s.badge.id),
    );
    setSummary([]);
  }

  // Free accounts are not awarded badges (founder, 2026-12-09), so there is nothing to celebrate.
  if (awarded === false) return null;

  const current = queue[0];
  return (
    <>
      <Dialog open={!!current} onOpenChange={(o) => !o && next()}>
        {current && (
          <UnlockPopup
            key={`${current.badge.id}:${current.earned?.times}`}
            state={current}
            artist={artist}
            more={queue.length - 1}
            onNext={next}
            share={badgePrefs(loadOnboarding(userId)).share}
            eagle={!!eagle}
          />
        )}
      </Dialog>
      <Dialog open={summary.length > 0} onOpenChange={(o) => !o && closeSummary()}>
        <DialogContent className="max-h-[90svh] max-w-2xl overflow-y-auto bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold">
              You came through: {summary.length} new badges
            </DialogTitle>
            <DialogDescription>
              Every one of these was earned by handling your music business. Open your profile to
              see what each one means.
            </DialogDescription>
          </DialogHeader>
          <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4">
            {summary.map((s) => (
              <li key={s.badge.id} className="flex flex-col items-center gap-2 text-center">
                <ArtImage
                  src={artFor(s.badge, undefined, s.earned?.times ?? 1, s.art)}
                  alt=""
                  className="aspect-square w-full object-contain drop-shadow-lg"
                  style={{ animation: "badge-pop 0.6s ease-out" }}
                />
                <span className="text-xs font-semibold">{s.badge.title}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button asChild onClick={closeSummary}>
              <Link to="/profile">See all my badges</Link>
            </Button>
            <Button variant="outline" onClick={closeSummary}>
              Keep going
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * The unlock pop-up: the big badge pops in, shines, rains and floats, with the message underneath and a Share button
 * that opens the share-card panel. Badges with art choices (Self-Produced) ask for the pick first.
 */
function UnlockPopup({
  state,
  artist,
  more,
  onNext,
  share,
  eagle,
}: {
  state: BadgeState;
  artist?: string | undefined;
  more: number;
  onNext: () => void;
  share: boolean;
  eagle: boolean;
}) {
  const { badge, earned } = state;
  const pickFn = useServerFn(pickBadgeArt);
  const qc = useQueryClient();
  const log = earned?.log ?? [];
  const open = badge.choices ? log.findIndex((e) => e.pick === null) : -1;
  const [picked, setPicked] = useState<string>();
  const [saving, setSaving] = useState(false);
  const choosing = open >= 0 && !picked;
  const src = artFor(badge, picked ?? log[log.length - 1]?.pick, earned?.times ?? 1, state.art);
  const line = earningPopup(badge, earned?.times ?? 1);

  async function choose(pick: string) {
    setSaving(true);
    try {
      await pickFn({ data: { badgeId: badge.id, index: open, pick } });
      setPicked(pick);
      void qc.invalidateQueries({ queryKey: ["badges"] });
    } catch {
      toast.error("Couldn't save your pick. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent className="h-full max-h-none max-w-none overflow-y-auto border-0 bg-transparent p-0 shadow-none sm:rounded-none [&>button]:!bg-transparent [&>button]:!text-white [&>button]:opacity-90">
      <DialogTitle className="sr-only">New badge: {badge.title}</DialogTitle>
      <DialogDescription className="sr-only">{withArtist(line, artist)}</DialogDescription>
      {/* The share screen's layout, applied to every badge celebration (founder, 2026-11-09): a safe-centred grid starts at
          the top when the badge and its message are taller than the screen, instead of centring the overflow past the top
          edge where the badge was cut off and nothing could scroll to it. */}
      {/* Even sides and level tops (founder, 2026-11-11): the same padding both sides of the pair, and the share card starts
          on the same line as the badge instead of being centred against a taller column. */}
      <div className="mx-auto grid min-h-full w-full max-w-[min(94vw,64rem)] justify-items-center gap-6 px-4 py-12 text-center text-white [align-content:safe_center] md:px-6">
        {choosing ? (
          <section className="w-full max-w-[40rem] space-y-6">
            <p className="text-xs font-bold uppercase tracking-[2px] text-[#4d8cff]">
              {badge.title}
            </p>
            <h2 className="text-2xl font-bold sm:text-3xl">{withArtist(line, artist)}</h2>
            <ul className="grid grid-cols-3 gap-3 sm:gap-6">
              {badge.choices!.map((c) => (
                <li key={c}>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void choose(c)}
                    aria-label={`Pick ${c
                      .split("/")
                      .pop()
                      ?.replace(/[_-]/g, " ")
                      .replace(/\.\w+$/, "")}`}
                    className="w-full rounded-2xl border border-white/20 p-2 transition hover:border-[#4d8cff] hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    <ArtImage
                      src={c}
                      alt=""
                      className="aspect-square w-full object-contain drop-shadow-xl"
                      style={{ animation: "badge-pop 0.6s ease-out" }}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <div
            className={`grid w-full gap-6 md:items-start md:gap-8 ${share ? "md:grid-cols-2" : ""}`}
          >
            <div className="space-y-4">
              {/* The award celebration keeps the rain without its "Make it rain again" button (founder, 2026-11-11): the
                replay label sat under the badge and read as an instruction; a badge opened from the profile still has it. */}
              <CelebrationStage src={src} name={badge.title} float replay={false} />
              {/* The badge, then its message, then the way on (founder, 2026-11-10): the award celebration is the same
                celebration a badge opens from the profile, so the card sits to the right of the badge and Keep going
                stays straight under the description. */}
              <div className="mx-auto max-w-md space-y-3">
                <p className="text-xs font-bold uppercase tracking-[2px] text-[#4d8cff]">
                  {TIER_LABEL[badge.tier] || "New badge"}
                  {(earned?.times ?? 0) > 1 ? ` · ×${earned!.times}` : ""}
                </p>
                <p className="text-2xl font-bold sm:text-3xl">{withArtist(line, artist)}</p>
                <p className="text-white/75">{badge.description}</p>
                {/* Keep going sits straight under the description (founder, 2026-11-09), so the way on is the first thing after
                  the words rather than below the milestone and the shelf link. */}
                <div className="flex flex-wrap justify-center gap-3 pt-3">
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-white/60 bg-transparent text-white hover:bg-white/10 hover:text-white"
                    onClick={onNext}
                  >
                    {more > 0 ? (
                      <>
                        Next badge ({more} more)
                        <ChevronRight />
                      </>
                    ) : (
                      "Keep going"
                    )}
                  </Button>
                </div>
                <p className="text-sm text-white/60">
                  <span className="font-semibold">Milestone: </span>
                  {badge.milestone}
                </p>
                <Link
                  to="/profile"
                  hash="badges"
                  onClick={onNext}
                  className="inline-block pt-1 text-sm text-white/70 underline-offset-4 hover:text-white hover:underline"
                >
                  See all my badges
                </Link>
              </div>
            </div>
            {share && (
              <SharePanel avatar={src} share={{ ctx: "profile", artist: artist ?? "", eagle }} />
            )}
          </div>
        )}
      </div>
    </DialogContent>
  );
}

const remaining = (s: BadgeState) => Math.max(0, s.badge.goal - s.count);

/**
 * The closest badge in these collections, as a card: what it is called, how to earn it, and a bar filling up toward
 * it (no counts, which read like song credits). Says "Badge" so nobody mistakes it for a real record certification.
 * Links to the profile shelf.
 */
export function NextBadgeHint({
  userId,
  collections,
  className = "",
}: {
  userId: string;
  collections: CollectionId[];
  className?: string;
}) {
  const { states, awarded } = useBadgeStates(userId);
  const prefs = badgePrefs(loadOnboarding(userId));
  // A Free account earns no badges, so a next-badge bar would point at nothing (founder, 2026-12-09).
  if (!prefs.hints || awarded === false) return null;
  const next = states
    .filter(
      (s) =>
        collections.includes(s.badge.collection) &&
        !prefs.hidden.includes(s.badge.collection) &&
        !s.earned &&
        !s.off,
    )
    .sort((a, b) => remaining(a) / a.badge.goal - remaining(b) / b.badge.goal)[0];
  if (!next) return null;
  const pct = Math.round((Math.min(next.count, next.badge.goal) / next.badge.goal) * 100);
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            to="/profile"
            hash="badges"
            aria-label={`Next badge: ${next.badge.title}. ${next.badge.milestone}. ${pct}% there.`}
            className={`flex w-full items-center gap-2.5 rounded-lg border border-border bg-card px-2.5 py-2 text-left transition hover:border-primary sm:w-56 ${className}`}
          >
            <ArtImage
              src={shelfArt(next)}
              alt=""
              className="h-8 w-8 shrink-0 object-contain opacity-60 grayscale"
            />
            <span className="min-w-0 flex-1 space-y-0.5">
              <span className="block text-[9px] font-bold uppercase tracking-widest text-primary">
                Badge
              </span>
              <span className="block truncate text-xs font-semibold leading-tight">
                {next.badge.title}
              </span>
              <span className="block truncate text-[11px] leading-snug text-muted-foreground">
                {next.badge.action}
              </span>
              <span
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                className="mt-1 block h-1 overflow-hidden rounded-full bg-muted"
              >
                <span
                  className="block h-full rounded-full bg-primary transition-[width] duration-700"
                  style={{ width: `${Math.max(pct, 4)}%` }}
                />
              </span>
            </span>
          </Link>
        </TooltipTrigger>
        <TooltipContent
          side="bottom"
          align="end"
          className="max-w-64 space-y-1 border border-border bg-popover px-3 py-2 text-popover-foreground"
        >
          <p className="font-semibold">{next.badge.milestone}</p>
          <p className="text-muted-foreground">{next.badge.description}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

type Size = "large" | "small";
const UP_NEXT = 3;
/** The tabs that always show, so a new member can see where badges come from. */
const ALWAYS_TABS = new Set<BadgeTab>(["embed", "catalog", "protect", "splits", "account"]);

/** Profile shelf: earned badges and the next few locked ones, grouped by the tab that earns them. */
export function BadgeShelf({
  userId,
  size,
  onOpen,
  onUsePicture,
}: {
  userId: string;
  size: Size;
  onOpen: (s: BadgeState, list: BadgeState[]) => void;
  /** Sets an earned founder badge as the profile picture, right from its shelf group. */
  onUsePicture?: ((src: string) => void) | undefined;
}) {
  const { states, isLoading, isError, awarded } = useBadgeStates(userId);
  const prefs = badgePrefs(loadOnboarding(userId));
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading your badges…</p>;
  if (isError)
    return (
      <p className="text-sm text-destructive">Couldn't load your badges. Refresh to try again.</p>
    );
  // Free accounts are not awarded badges, but they can still wear one as their picture (founder, 2026-12-09). Say so
  // here instead of showing dozens of locked tiles that will never open on this plan.
  if (awarded === false && !states.some((s) => s.earned))
    return (
      <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-5">
        <p className="text-sm font-semibold">Badges start on Catalog Plus</p>
        <p className="text-sm text-muted-foreground">
          A Free account can still use a badge as its profile picture — pick one in Edit profile. Earned
          awards begin with Catalog Plus, and a badge you earn is never taken away.
        </p>
        <Button asChild size="sm">
          <Link to="/plans">See the plans</Link>
        </Button>
      </div>
    );
  // The founder's own four get their own group first (founder, 2026-11-28). Left in the "Your account" group they sat
  // among dozens of milestones and looked missing after a claim.
  const founder = states.filter((s) => s.badge.founderOnly);
  const groups = [
    ...(founder.length
      ? [
          {
            id: "founders",
            title: "Founders",
            short: "Founders",
            earned: founder.filter((s) => s.earned),
            locked: founder.filter((s) => !s.earned && !s.off),
            total: founder.length,
          },
        ]
      : []),
    ...BADGE_TABS.map((t) => {
      const mine = states.filter(
        (s) =>
          badgeTab(s.badge) === t.id &&
          !s.badge.founderOnly &&
          !prefs.hidden.includes(s.badge.collection),
      );
      const earned = mine.filter((s) => s.earned);
      const started = ALWAYS_TABS.has(t.id) || earned.length > 0 || mine.some((s) => s.count > 0);
      const locked = started ? mine.filter((s) => !s.earned && !s.off).slice(0, UP_NEXT) : [];
      return { ...t, earned, locked, total: mine.length };
    }),
  ].filter((g) => g.earned.length || g.locked.length);
  // Large is the size small used to be and small is half that (founder, 2026-11-07): each step doubles the columns, so a
  // logo's width halves while every tile stays square. The spacing shrinks with the tiles so the halving is real, not eaten
  // by gaps the same width as a logo.
  const grid = size === "large" ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-6 sm:grid-cols-12";
  const gap = size === "large" ? "gap-6" : "gap-2 sm:gap-3";
  const pad = size === "large" ? "p-3" : "p-1.5";
  return (
    <div className="space-y-8">
      {groups.map((g, gi) => (
        <details
          key={g.id}
          open={gi === 0 || g.earned.some(isNew)}
          className="group/c border-t border-border pt-4 first:border-t-0 first:pt-0"
        >
          <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3">
            <h3 className="text-xs font-bold uppercase tracking-widest text-primary">{g.title}</h3>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {g.earned.length} of {g.total} earned
              <ChevronRight className="h-4 w-4 transition group-open/c:rotate-90" />
            </span>
          </summary>
          <ul className={`mt-4 grid ${gap} ${grid}`}>
            {[...g.earned, ...g.locked].map((s) => (
              <li key={s.badge.id}>
                <button
                  type="button"
                  onClick={() =>
                    onOpen(
                      s,
                      groups.flatMap((x) => [...x.earned, ...x.locked]),
                    )
                  }
                  aria-label={
                    s.earned
                      ? `View ${s.badge.title}`
                      : `${s.badge.title} (locked): ${s.badge.milestone}`
                  }
                  className={`group flex w-full flex-col items-center gap-2 rounded-xl ${pad} text-center transition hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                >
                  <span className="relative flex aspect-square w-full items-center justify-center">
                    <ArtImage
                      src={shelfArt(s)}
                      alt=""
                      loading="lazy"
                      className={`h-full w-full object-contain transition ${s.earned ? "drop-shadow-lg group-hover:drop-shadow-2xl" : "opacity-30 grayscale"}`}
                    />
                    {!s.earned && <Lock className="absolute h-6 w-6 text-muted-foreground" />}
                    {(s.earned?.times ?? 0) > 1 && (
                      <span
                        className="cta-badge-count absolute right-0 top-0"
                        aria-label={`Earned ${s.earned!.times} times`}
                      >
                        ×{s.earned!.times}
                      </span>
                    )}
                    {isNew(s) && (
                      <span className="absolute left-0 top-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                        New
                      </span>
                    )}
                  </span>
                  <span
                    className={`font-semibold ${size === "large" ? "text-sm" : "text-[10px] leading-tight"} ${s.earned ? "" : "text-muted-foreground"}`}
                  >
                    {s.badge.title}
                  </span>
                  {/* What earns it, in action words, on every tile (founder, 2026-11-21). It wraps instead of being
                    clipped, so the whole step reads at either shelf size. */}
                  <span
                    className={`break-words text-muted-foreground ${size === "large" ? "text-[10px]" : "text-[9px] leading-tight"}`}
                  >
                    {s.badge.action}
                  </span>
                  {/* A fraction only where the badge declares a real limit (founder, 2026-11-21). */}
                  {!s.earned && limitText(s.badge, s.count) && (
                    <span className="text-xs text-muted-foreground">
                      {limitText(s.badge, s.count)}
                    </span>
                  )}
                </button>
                {/* A founder badge is usable straight away: one click makes it the profile picture (founder, 2026-11-28). */}
                {g.id === "founders" && s.earned && onUsePicture && (
                  <button
                    type="button"
                    onClick={() => onUsePicture(shelfArt(s))}
                    className="mt-1 w-full rounded-md px-1 py-0.5 text-[10px] font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Use as profile picture
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

/**
 * Close-up of one badge, floating large in the middle of the screen with no box (founder, 2026-10-25): description
 * underneath, ← → (keys or swipe) to browse the list it was opened from, and earned badges can become the profile picture.
 */
export function BadgeDetail({
  state,
  list = [],
  artist,
  onClose,
  onShare,
  onMove,
  onUseAsAvatar,
}: {
  state?: BadgeState | undefined;
  list?: BadgeState[];
  artist?: string | undefined;
  onClose: () => void;
  onShare?: ((s: BadgeState) => void) | undefined;
  onMove?: ((s: BadgeState) => void) | undefined;
  onUseAsAvatar?: ((src: string) => void) | undefined;
}) {
  const s = state;
  const at = s ? list.findIndex((x) => x.badge.id === s.badge.id) : -1;
  const go = (d: number) => {
    if (at < 0 || !list.length || !onMove) return;
    onMove(list[(at + d + list.length) % list.length]!);
  };
  const touch = useRef<number | null>(null);
  return (
    <Dialog open={!!s} onOpenChange={(o) => !o && onClose()}>
      {s && (
        <DialogContent
          className="max-h-[95svh] max-w-[min(94vw,52rem)] overflow-y-auto border-0 bg-transparent p-2 text-white shadow-none [&>button]:text-white"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(1);
            if (e.key === "ArrowLeft") go(-1);
          }}
          onTouchStart={(e) => {
            touch.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const x = e.changedTouches[0]?.clientX;
            if (touch.current != null && x != null && Math.abs(x - touch.current) > 50)
              go(x < touch.current ? 1 : -1);
            touch.current = null;
          }}
        >
          <div className="flex items-center gap-2">
            {list.length > 1 && onMove && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Previous badge"
                className="shrink-0 text-white hover:bg-white/10 hover:text-white"
                onClick={() => go(-1)}
              >
                <ChevronLeft className="h-7 w-7" />
              </Button>
            )}
            <ArtImage
              src={shelfArt(s)}
              alt=""
              className={`cta-badge-float mx-auto max-h-[60svh] w-full min-w-0 object-contain sm:max-h-[68svh] ${s.earned ? "drop-shadow-2xl" : "opacity-40 grayscale"}`}
            />
            {list.length > 1 && onMove && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Next badge"
                className="shrink-0 text-white hover:bg-white/10 hover:text-white"
                onClick={() => go(1)}
              >
                <ChevronRight className="h-7 w-7" />
              </Button>
            )}
          </div>
          <div className="mx-auto max-w-xl space-y-2 text-center">
            {/* Which tab earns it, then what it takes in action words (founder, 2026-11-21). */}
            <p className="text-[11px] font-bold uppercase tracking-[2px] text-[#4d8cff]">
              {tabTitle(badgeTab(s.badge))}
            </p>
            <TierChip badge={s.badge} />
            <DialogTitle className="text-2xl font-bold text-white sm:text-3xl">
              {s.badge.title}
            </DialogTitle>
            <DialogDescription className="text-base text-white/80">
              {s.badge.description}
            </DialogDescription>
            {/* A first-timer's preview explains itself before it asks for anything (founder, 2026-11-21). Once they
              have started the task, the explainer has done its job and steps out of the way. */}
            {!s.earned && s.count === 0 && s.badge.intro && (
              <p className="mx-auto max-w-md text-sm text-white/70">{s.badge.intro}</p>
            )}
            {s.earned && (
              <p className="text-sm text-white/80">
                <span className="font-semibold text-white">Earned </span>
                {new Date(s.earned.earnedAt).toLocaleDateString(undefined, {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
                {s.earned.times > 1 ? ` · ${s.earned.times} times` : ""}
              </p>
            )}
            <div className="mx-auto mt-2 w-full max-w-md space-y-2 rounded-2xl border border-white/15 bg-white/5 p-4 text-left">
              <p className="text-[11px] font-bold uppercase tracking-[2px] text-[#4d8cff]">
                {s.earned
                  ? s.badge.every
                    ? "How to earn it again"
                    : "How it's earned"
                  : "How to earn it"}
              </p>
              {/* The action is the biggest words in the preview (founder, 2026-11-21): the step to take, not the
                badge's name, is what the member has to read. */}
              <p className="text-3xl font-extrabold leading-tight text-white sm:text-4xl">
                {s.badge.action}
              </p>
              <p className="text-sm text-white/70">{s.badge.milestone}</p>
              {/* A bar, never a fraction (founder, 2026-11-21): "5 of 10" reads as a cap on the badge, so the
                preview shows how far along it is without turning it into a limit. */}
              {!s.earned && (
                <div className="space-y-1">
                  <p className="text-sm text-white/85">
                    <span className="font-semibold text-white">Progress</span>
                    {limitText(s.badge, s.count) ? ` · ${limitText(s.badge, s.count)}` : null}
                  </p>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-white/20"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={s.badge.goal}
                    aria-valuenow={Math.min(s.count, s.badge.goal)}
                  >
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${Math.min(100, (s.count / s.badge.goal) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {s.earned && s.badge.every && (
                <p className="text-sm text-white/85">
                  <span className="font-semibold text-white">
                    {limitText(s.badge, s.count)
                      ? `Earn it again · ${limitText(s.badge, s.count)}`
                      : "Earn it again as you keep going."}
                  </span>
                </p>
              )}
            </div>
            {s.earned && (
              <p className="text-sm italic text-white/70">
                “{withArtist(earningPopup(s.badge, s.earned.times), artist)}”
              </p>
            )}
            {s.earned && (onShare || onUseAsAvatar) && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {onUseAsAvatar && (
                  <Button variant="secondary" onClick={() => onUseAsAvatar(shelfArt(s))}>
                    Use as my profile picture
                  </Button>
                )}
                {onShare && <Button onClick={() => onShare(s)}>Share your badge</Button>}
              </div>
            )}
            {list.length > 1 && (
              <p className="text-xs text-white/50">
                {at + 1} of {list.length}
              </p>
            )}
          </div>
          {s.earned && s.earned.times > 1 && (
            <div className="rounded-2xl bg-card p-4 text-card-foreground">
              <Earnings state={s} />
            </div>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

/** Every time a badge was earned, as its own small badge with its date. Earnings from before dates were kept show their number only. */
function Earnings({ state }: { state: BadgeState }) {
  const { badge, earned } = state;
  const log = earned?.log ?? [];
  const times = earned?.times ?? 0;
  // Badges earned before dates were kept have only their first date; later dates line up from the most recent.
  const gap = times - log.length;
  const items = Array.from({ length: times }, (_, i) =>
    i === 0 ? log[0] : i > gap ? log[i - gap] : undefined,
  );
  return (
    <section className="space-y-3 border-t border-border pt-5">
      <h3 className="text-xs font-bold uppercase tracking-widest text-primary">
        Earned {times} times
      </h3>
      <ol className="grid grid-cols-4 gap-4 sm:grid-cols-6">
        {items.map((e, i) => (
          <li key={i} className="flex flex-col items-center gap-1 text-center">
            <ArtImage
              src={artFor(badge, e?.pick, i + 1, state.art)}
              alt=""
              loading="lazy"
              className="aspect-square w-full object-contain drop-shadow-md"
            />
            <span className="text-xs text-muted-foreground">
              {e?.at
                ? new Date(e.at).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })
                : `#${i + 1}`}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Badge settings: what shows, never what's earned. Saved with the profile so it follows the user across devices. */
export function BadgeSettings({
  userId,
  open,
  onOpenChange,
  onSaved,
}: {
  userId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved?: (o: Onboarding) => void;
}) {
  const [prefs, setPrefs] = useState<BadgePrefs>(() => badgePrefs(loadOnboarding(userId)));
  useEffect(() => {
    if (open) setPrefs(badgePrefs(loadOnboarding(userId)));
  }, [open, userId]);
  function save(next: BadgePrefs) {
    setPrefs(next);
    const ob = loadOnboarding(userId);
    if (!ob) return;
    const updated = { ...ob, badgePrefs: next };
    saveOnboarding(userId, updated);
    onSaved?.(updated);
  }
  const choices = [
    ["all", "All"],
    ["big", "Big moments only"],
    ["off", "Off"],
  ] as const;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto bg-card text-card-foreground">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Badge settings</DialogTitle>
          <DialogDescription>
            You keep earning badges no matter what you choose here. These settings only change what
            you see.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6">
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Celebrations</legend>
            <p className="text-xs text-muted-foreground">
              "Big moments only" celebrates MEGA and Ultimate badges and quietly adds the rest. With
              celebrations off, new badges wait for you until you turn them back on.
            </p>
            <div
              role="radiogroup"
              aria-label="Celebrations"
              className="flex flex-wrap rounded-lg border border-border p-0.5"
            >
              {choices.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={prefs.celebrations === v}
                  onClick={() => save({ ...prefs, celebrations: v })}
                  className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${prefs.celebrations === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="flex items-start justify-between gap-4">
            <span>
              <span className="block text-sm font-semibold">Next-badge hints</span>
              <span className="text-xs text-muted-foreground">
                Shows how close you are to your next badge in My Catalog, Embed Metadata and the
                Royalties and Registrations.
              </span>
            </span>
            <Switch checked={prefs.hints} onCheckedChange={(v) => save({ ...prefs, hints: v })} />
          </label>
          <label className="flex items-start justify-between gap-4">
            <span>
              <span className="block text-sm font-semibold">Badge sharing</span>
              <span className="text-xs text-muted-foreground">
                Shows the share card with your earned badges.
              </span>
            </span>
            <Switch checked={prefs.share} onCheckedChange={(v) => save({ ...prefs, share: v })} />
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Collections</legend>
            <p className="text-xs text-muted-foreground">
              Turn off collections that don't fit your music. Hidden collections still earn quietly.
            </p>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {COLLECTIONS.map((c) => (
                <li key={c.id}>
                  <label className="flex items-center justify-between gap-4 px-3 py-2 text-sm">
                    {c.title}
                    <Switch
                      checked={!prefs.hidden.includes(c.id)}
                      aria-label={`Show ${c.title}`}
                      onCheckedChange={(v) =>
                        save({
                          ...prefs,
                          hidden: v
                            ? prefs.hidden.filter((h) => h !== c.id)
                            : [...prefs.hidden, c.id],
                        })
                      }
                    />
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <StartOver userId={userId} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Clears every earned badge so they're earned and celebrated again from scratch (founder, 2026-10-27). */
function StartOver({ userId }: { userId: string }) {
  const reset = useServerFn(resetMyBadges);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function run() {
    if (
      !(await confirmAction({
        title: "Reset all your badges?",
        text: "All of your badges will disappear, and you'll have to earn each one again from the start. Badges for work you still have saved, like songs in My Catalog, come back on their own. This can't be undone.",
        action: "Reset badges",
      }))
    )
      return;
    setBusy(true);
    try {
      await reset();
      // The "stars aligned" catalog celebration plays again too.
      try {
        localStorage.removeItem(`cta.catalogComplete.${userId}`);
      } catch {
        /* storage blocked */
      }
      await qc.invalidateQueries({ queryKey: ["badges", userId] });
      toast.success("Badges reset. Time to earn them again.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't reset your badges.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="text-sm font-semibold">Start over</p>
      <p className="text-xs text-muted-foreground">
        ⚠️ Resetting removes all of your badges. You'll earn them again, and see every celebration
        again, as you rebuild your catalog.
      </p>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={run}>
        {busy ? "Resetting…" : "Reset my badges"}
      </Button>
    </div>
  );
}

export function BadgeSettingsButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      <Settings2 />
      Badge settings
    </Button>
  );
}
