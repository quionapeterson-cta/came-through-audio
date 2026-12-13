import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Loader2,
  Lock,
  MoreVertical,
  Pause,
  Play,
  Search,
  ShoppingBag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ArtImage } from "@/components/ArtImage";
import { buyProducerBeat } from "@/lib/journal.functions";
import { formatCents } from "@/lib/journal";
import { BEAT_LEASE_TERMS, beatTierOffers } from "@/lib/beat-lease-terms";
import { BEAT_TIER_NAMES, offeredTiers, type ShopTier } from "@/lib/beat-sales";
import { storeBeatHref, type StoreBeat } from "@/lib/beat-store";
import {
  CTA,
  FilePill,
  GLASS,
  GLASS_STYLE,
  CtaOfficialBadge,
  PILL,
  PILL_IDLE,
  RECORD,
  ROW_HOVER,
  beatRowClass,
} from "@/lib/cta-store-ui";

/**
 * The one compact beat row and the one sticky player (founder, 2026-12-09).
 *
 * Every store surface — CTA Roster Beats, a producer's own shelf, Beat Hub and the Studio's BEAT STORE —
 * draws the same 72–80px row. The row never grows: the four license tiers live in the slide-over License drawer, and
 * playback, scrubbing and the duration live in the sticky bar at the bottom of the page. No native <audio> element is
 * drawn anywhere.
 */

export type StoreRowBeat = StoreBeat & {
  /** The preview stream, when the surface may hand one out (a signed-in Beat Hub read). */
  previewUrl?: string | null;
  /** The beat's own page, for a surface that has no license drawer of its own. */
  beatHref?: string;
  /** Sold exclusively: off the store for buying, shown with the gold lock. */
  isExclusiveSold?: boolean;
  /** Whether the producer asks for a PRO and IPI before the license is issued. */
  requireBuyerProIpi?: boolean;
  /** The producer's account, when the surface reads it, so the page can keep it with the beat link. */
  producerId?: string;
};

/** The facts line: genre, tempo and key, with every missing field left out so no separator dangles. */
export function beatFacts(beat: StoreRowBeat): string {
  return [beat.genre, beat.bpm ? `${beat.bpm} BPM` : "", beat.musicalKey]
    .map((v) => (v ?? "").trim())
    .filter(Boolean)
    .join(" · ");
}

/** The lowest listed price, for "From $X". */
export function fromPrice(beat: StoreRowBeat): number | null {
  const tiers = offeredTiers({
    non_exclusive_price_cents: beat.nonExclusiveCents,
    limited_non_exclusive_price_cents: beat.limitedNonExclusiveCents ?? 0,
    limited_exclusive_price_cents: beat.limitedExclusiveCents || beat.trackoutCents,
    exclusive_price_cents: beat.exclusiveCents,
  });
  return tiers[0]?.cents ?? null;
}

/** The files a beat can deliver, for the compact pills. */
export function beatFiles(beat: StoreRowBeat): { label: string; have: boolean }[] {
  const files = beat.availableFiles ?? {};
  return [
    { label: "MP3", have: !!files.mp3 },
    { label: "WAV", have: !!files.wav },
    { label: "Stems", have: !!files.trackout },
  ];
}

// ------------------------------------------------------------------ the player

type PlayerState = {
  beats: StoreRowBeat[];
  index: number;
  playing: boolean;
  time: number;
  duration: number;
  expanded: boolean;
};

/** What a row needs from the player: the shared state, and a button the row can hand itself to. */
type Player = Omit<ReturnType<typeof useStorePlayer>, "bars">;

/** The one audio element the whole page shares: the sticky bar owns it, and every row only asks it to play. */
export function useStorePlayer() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<PlayerState>({
    beats: [],
    index: -1,
    playing: false,
    time: 0,
    duration: 0,
    expanded: false,
  });
  useEffect(() => {
    const el = new Audio();
    el.preload = "metadata";
    audio.current = el;
    const onTime = () => setState((s) => ({ ...s, time: el.currentTime }));
    const onMeta = () => setState((s) => ({ ...s, duration: Number.isFinite(el.duration) ? el.duration : 0 }));
    const onEnd = () => setState((s) => ({ ...s, playing: false }));
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("ended", onEnd);
    return () => {
      el.pause();
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("ended", onEnd);
      audio.current = null;
    };
  }, []);
  const play = (beats: StoreRowBeat[], index: number) => {
    const el = audio.current;
    const beat = beats[index];
    if (!el || !beat) return;
    if (!beat.previewUrl) {
      toast.info("This beat has no preview to play yet.");
      return;
    }
    // Pause only the row that is playing; a different row is this same list's row, so it plays from the top
    // (founder, 2026-12-09: the row asked for was compared to another list's index, so it never played).
    if (state.index === index && state.playing) {
      el.pause();
      setState((s) => ({ ...s, playing: false }));
      return;
    }
    if (state.index !== index) el.currentTime = 0;
    if (el.src !== beat.previewUrl) el.src = beat.previewUrl;
    void el.play().then(
      () => setState((s) => ({ ...s, beats, index, playing: true, time: 0 })),
      (error: unknown) => {
        // Say why, so a broken preview link is not mistaken for a dead button.
        console.error("Beat preview did not play:", beat.previewUrl, error);
        setState((s) => ({ ...s, beats, index, playing: false }));
        toast.error("The preview could not play. Check the connection, then tap again.");
      },
    );
  };
  const step = (delta: number) => {
    const next = state.index + delta;
    if (next < 0 || next >= state.beats.length) return;
    const el = audio.current;
    const beat = state.beats[next];
    if (!el || !beat?.previewUrl) return;
    el.src = beat.previewUrl;
    void el.play().then(
      () => setState((s) => ({ ...s, index: next, playing: true, time: 0 })),
      () => undefined,
    );
  };
  const seek = (seconds: number) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = seconds;
    setState((s) => ({ ...s, time: seconds }));
  };
  const barPlayer = { state, play, step, seek, toggleExpand: () => setState((s) => ({ ...s, expanded: !s.expanded })) };
  return {
    state,
    play,
    step,
    seek,
    toggleExpand: () => setState((s) => ({ ...s, expanded: !s.expanded })),
    /**
     * The one bar, drawn by whoever owns the player in the tree (founder, 2026-12-09). Beat Hub draws its own rows and
     * had no bar at all, so a beat played with nothing to see, pause or scrub. Empty until the first row is tapped, so
     * the stores show the bar only after a preview starts.
     */
    bars: <PlayerBar player={barPlayer} />,
  };
}

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function PlayerBar({
  player,
}: {
  player: Player;
}) {
  const { state, step, seek, toggleExpand } = player;
  const beat = state.beats[state.index];
  if (!beat) return null;
  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-40 ${GLASS}`}
      style={GLASS_STYLE}
      role="region"
      aria-label="Beat player"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-2.5 sm:px-4">
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white/10">
          {beat.coverUrl ? <ArtImage src={beat.coverUrl} alt="" className="h-full w-full object-cover" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-white">{beat.title || "Untitled beat"}</p>
          <p className="truncate text-[10px] text-white/55">
            {beat.producerName ? `Prod. by ${beat.producerName}` : null}
          </p>
        </div>
        <button
          type="button"
          aria-label="Previous beat"
          className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
          onClick={() => step(-1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label={state.playing ? "Pause" : "Play"}
          className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#004AAD]"
          onClick={() => player.play(state.beats, state.index)}
        >
          {state.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button
          type="button"
          aria-label="Next beat"
          className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
          onClick={() => step(1)}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="hidden w-9 text-right text-[10px] tabular-nums text-white/55 sm:block">{clock(state.time)}</span>
        <input
          type="range"
          aria-label="Scrub"
          min={0}
          max={Math.max(1, state.duration)}
          step={0.1}
          value={Math.min(state.time, state.duration || 0)}
          onChange={(e) => seek(Number(e.target.value))}
          className="h-1 min-w-0 flex-1 cursor-pointer accent-[#4D8CFF]"
        />
        <span className="hidden w-9 text-[10px] tabular-nums text-white/55 sm:block">{clock(state.duration)}</span>
        <button
          type="button"
          aria-pressed={state.expanded}
          className={`hidden shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold uppercase tracking-[0.1em] sm:flex ${
            state.expanded ? "border-[#4D8CFF]/70 text-white" : "border-white/15 text-white/60"
          }`}
          onClick={toggleExpand}
        >
          Visualizer
        </button>
      </div>
      {state.expanded ? (
        <div className="mx-auto flex h-16 max-w-6xl items-end gap-[2px] px-4 pb-3" aria-hidden>
          {Array.from({ length: 64 }).map((_, i) => {
            const level = Math.abs(Math.sin((i + 1) * 0.7 + state.time * 2.2));
            return (
              <span
                key={i}
                className="flex-1 rounded-sm bg-[#4D8CFF]"
                style={{ height: `${8 + level * (state.playing ? 48 : 16)}%`, opacity: 0.35 + level * 0.5 }}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ the row

export function BeatRow({
  beat,
  player,
  beats,
  index,
  onLicense,
  onRecord,
  recordToStudio = false,
  activeGenre,
  onMore,
  menu,
  menuOpen = false,
}: {
  beat: StoreRowBeat;
  player: Player;
  beats: StoreRowBeat[];
  index: number;
  onLicense?: ((beat: StoreRowBeat) => void) | undefined;
  onRecord?: ((beat: StoreRowBeat) => void) | undefined;
  /** Record links to the Studio's demo with this beat picked, for a store nobody is signed in on. */
  recordToStudio?: boolean;
  /** The genre filter in force, so a matching row glows like a hover. */
  activeGenre?: string | null;
  /**
   * The producer's own row: one "⋮" in place of Record and License (founder, 2026-12-12), and the menu it opens drawn
   * under the row.
   */
  onMore?: ((beat: StoreRowBeat) => void) | undefined;
  menu?: ReactNode;
  menuOpen?: boolean;
}) {
  const playing = player.state.index === index && player.state.playing;
  const locked = !!beat.isExclusiveSold;
  const genreMatch = !!activeGenre && activeGenre !== "All" && beat.genre === activeGenre;
  const state = locked ? "locked" : playing ? "playing" : genreMatch ? "hover" : "resting";
  const price = fromPrice(beat);
  const href = beat.beatHref ?? (beat.ownerSlug ? storeBeatHref(beat.ownerSlug, beat.slug) : undefined);
  const recordHref = !recordToStudio || locked || !beat.slug ? undefined : `/workspace?tab=journal&record_beat=${encodeURIComponent(beat.slug)}`;
  return (
    <li className={`${beatRowClass(state)} ${state === "resting" ? ROW_HOVER : ""} min-h-[76px]`}>
      {/* A phone stacks the cover and the buttons beside the words in one 72px column each (founder, 2026-12-12): two 36px
          pills stacked were taller than the row and the cover, which only had 52px of room, spilled over the title. */}
      <div className="flex min-h-[76px] items-center gap-3 px-2.5 py-2">
        <button
          type="button"
          aria-label={playing ? `Pause ${beat.title}` : `Play ${beat.title}`}
          onClick={() => player.play(beats, index)}
          className="relative grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-white/5"
        >
          {beat.coverUrl ? (
            <ArtImage src={beat.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : null}
          <span className="absolute inset-0 grid place-items-center bg-black/35">
            {playing ? <Pause className="h-5 w-5 text-white" /> : <Play className="h-5 w-5 text-white" />}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
            {href ? (
              <Link to={href} className="text-sm font-bold leading-tight text-white hover:underline">
                {beat.title || "Untitled beat"}
              </Link>
            ) : (
              <span className="text-sm font-bold leading-tight text-white">{beat.title || "Untitled beat"}</span>
            )}
            {locked ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#FFD700]/45 px-1.5 py-0.5 text-[10px] font-bold text-[#FFD700]">
                <Lock className="h-3 w-3" /> Sold
              </span>
            ) : null}
          </div>
          {/* The metadata line carries "Prod. by", the label's CTA Official badge, then the facts (founder, 2026-12-12).
              The facts wrap onto a second line rather than being cut at the right edge, and the two lines keep 4px–6px
              apart so they never touch. Every label beat carries the badge, on a phone too; All Beats pins these rows
              above the independent marketplace. */}
          <div className="mt-1 space-y-[5px] text-[11px] leading-tight text-white/55 [overflow-wrap:anywhere]">
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              {beat.producerName ? (
                <span className="inline-flex items-baseline gap-1">
                  <span className="text-white/40">Prod. by</span>
                  <span className="font-semibold text-white/75">{beat.producerName}</span>
                </span>
              ) : null}
              {beat.storeOwnerType === "cta_label" ? <CtaOfficialBadge /> : null}
            </p>
            {beatFacts(beat) ? <p>{beatFacts(beat)}</p> : null}
          </div>
          <div className="mt-1 flex items-center gap-1">
            {beatFiles(beat).map((f) => (
              <FilePill key={f.label} label={f.label} have={f.have} />
            ))}
          </div>
        </div>
        {onMore ? (
          <button
            type="button"
            aria-label={`Actions for ${beat.title || "this beat"}`}
            aria-expanded={menuOpen}
            onClick={() => onMore(beat)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/[0.04] text-white hover:bg-white/[0.08]"
          >
            <MoreVertical className="h-5 w-5" />
          </button>
        ) : (
        <div className="flex shrink-0 flex-col items-stretch gap-1 sm:w-auto sm:flex-row sm:items-center sm:gap-1.5">
          <span className="hidden text-xs font-bold text-white sm:block">
            {price !== null ? `From ${formatCents(price)}` : "—"}
          </span>
          {onRecord ? (
            <button
              type="button"
              className={RECORD}
              onClick={() => onRecord(beat)}
              disabled={locked}
            >
              Record
            </button>
          ) : recordHref ? (
            // A public store row (founder, 2026-12-09): Record opens the Studio's demo with this beat on its
            // reference lane, so a visitor hears a beat and records on it without finding the tab first.
            <Link
              to={recordHref}
              className={RECORD}
              aria-disabled={locked}
            >
              Record
            </Link>
          ) : null}
          {onLicense ? (
            <button
              type="button"
              className={PILL}
              onClick={() => onLicense(beat)}
              disabled={locked}
            >
              License
            </button>
          ) : href ? (
            <Link to={href} className={PILL}>
              License
            </Link>
          ) : null}
        </div>
        )}
      </div>
      {onMore && menuOpen && menu ? menu : null}
    </li>
  );
}

// ------------------------------------------------------------------ the license drawer

function LicenseDrawer({
  beat,
  onClose,
  signedIn,
}: {
  beat: StoreRowBeat;
  onClose: () => void;
  signedIn: boolean;
}) {
  const fn = useServerFn(buyProducerBeat);
  const offers = beatTierOffers({
    nonExclusiveCents: beat.nonExclusiveCents,
    limitedNonExclusiveCents: beat.limitedNonExclusiveCents ?? 0,
    limitedExclusiveCents: beat.limitedExclusiveCents || beat.trackoutCents,
    exclusiveCents: beat.exclusiveCents,
  });
  const first = offers.find((o) => o.available)?.tier ?? "non_exclusive";
  const [tier, setTier] = useState<ShopTier>(first);
  const [legalName, setLegalName] = useState("");
  const [pro, setPro] = useState("");
  const [ipi, setIpi] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = offers.find((o) => o.tier === tier);
  const terms = BEAT_LEASE_TERMS[tier];
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`License ${beat.title}`}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <aside
        className={`relative flex h-full w-full max-w-md flex-col overflow-y-auto ${GLASS}`}
        style={GLASS_STYLE}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3" style={GLASS_STYLE}>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">{beat.title || "Untitled beat"}</p>
            {/* The license card names the producer the same way a row does (founder, 2026-12-12). */}
            <p className="mt-[5px] truncate text-[11px] text-white/55">
            {beat.producerName ? (
              <>
                <span className="text-white/40">Prod. by</span> <span className="font-semibold text-white/75">{beat.producerName}</span>
              </>
            ) : null}
          </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-white/15 px-2 py-1 text-xs text-white/70">
            Close
          </button>
        </div>
        <div className="space-y-3 p-4">
          {offers.map((offer) => {
            const t = BEAT_LEASE_TERMS[offer.tier];
            const active = offer.tier === tier;
            return (
              <button
                key={offer.tier}
                type="button"
                disabled={!offer.available}
                onClick={() => setTier(offer.tier)}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  active ? "border-[#4D8CFF]/70 bg-white/[0.09]" : "border-white/10 bg-white/[0.04] hover:border-[#4D8CFF]/35"
                } ${offer.available ? "" : "opacity-45"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">{BEAT_TIER_NAMES[offer.tier]}</span>
                  <span className="text-sm font-black text-white">
                    {offer.available ? formatCents(offer.cents!) : "Unavailable"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-white/60">{t.summary}</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-white/40">{t.files.join(" · ")}</p>
              </button>
            );
          })}
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div>
              <Label className="text-white/70">Legal name</Label>
              <Input value={legalName} onChange={(e) => setLegalName(e.target.value)} className="bg-white/5 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-white/70">PRO</Label>
                <Input value={pro} onChange={(e) => setPro(e.target.value)} placeholder="BMI" className="bg-white/5 text-white" />
              </div>
              <div>
                <Label className="text-white/70">IPI</Label>
                <Input value={ipi} onChange={(e) => setIpi(e.target.value)} className="bg-white/5 text-white" />
              </div>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-white/50">
            {beat.requireBuyerProIpi
              ? "This producer needs your PRO and IPI before the license is issued."
              : "The license is issued in your legal name."}{" "}
            {terms.mayNot[0] ? `You may not ${terms.mayNot[0].charAt(0).toLowerCase()}${terms.mayNot[0].slice(1)}.` : ""}
          </p>
          {signedIn ? (
            <Button
              className="w-full bg-white text-[#004AAD] hover:bg-white/90"
              disabled={busy || !legalName.trim() || !chosen?.available}
              onClick={() => {
                setBusy(true);
                void fn({ data: { beatId: beat.id, tier, legalName, pro, ipi } })
                  .then((r) => window.location.assign(r.url))
                  .catch((e) => {
                    toast.error(e instanceof Error ? e.message : "Checkout couldn't open.");
                    setBusy(false);
                  });
              }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <DollarSign className="h-4 w-4" />}
              Continue to checkout{chosen?.available ? ` · ${formatCents(chosen.cents!)}` : ""}
            </Button>
          ) : (
            <Link to="/login" className={`${PILL} w-full`}>
              Sign in to license
            </Link>
          )}
        </div>
      </aside>
    </div>
  );
}

// ------------------------------------------------------------------ the license gate

/**
 * The demo's export gate (founder, 2026-12-09): a store beat that is not licensed yet opens its License drawer with
 * "Save and buy later", which keeps the vocal take and the beat link and exports nothing.
 */
export function LicenseGate({
  beat,
  onClose,
  onBuyLater,
}: {
  beat: StoreRowBeat;
  onClose: () => void;
  onBuyLater: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="License needed">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className={`relative w-full max-w-md rounded-2xl p-4 text-white ${GLASS}`} style={GLASS_STYLE}>
        <h3 className="text-sm font-black">License this beat to export</h3>
        <p className="mt-1 text-xs leading-relaxed text-white/65">
          “{beat.title || "This beat"}” is not licensed yet, so the demo cannot be exported with it. Your vocal take and
          the beat stay on the page either way.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={PILL} onClick={onBuyLater}>
            Save and buy later
          </button>
          <button type="button" className={`${RECORD} h-8`} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the surface

/**
 * One store surface: a compact header, a row of genre pills, and the compact rows. `labelOnly` is the CTA Official Label
 * Store (`/store/cta`), which shows label-signed beats alone; Beat Hub passes every beat it has.
 */
export function BeatStoreSurface({
  beats,
  title,
  subtitle,
  labelOnly = false,
  /** The caller draws its own header, so only the rows are drawn (founder, 2026-12-13: CTA Roster Beats' two tabs). */
  hideHeader = false,
  signedIn = false,
  onRecord,
  emptyNote,
  bare = false,
  recordToStudio = false,
  defaultGenres = true,
  defaultSearch = true,
}: {
  beats: StoreRowBeat[];
  title: string;
  subtitle?: string;
  labelOnly?: boolean;
  hideHeader?: boolean;
  /**
   * The store's own genre pills and search box (founder, 2026-12-12). CTA Roster Beats and the sync page draw their own
   * filters, so each leaves these off.
   */
  defaultGenres?: boolean;
  defaultSearch?: boolean;
  signedIn?: boolean;
  onRecord?: ((beat: StoreRowBeat) => void) | undefined;
  emptyNote?: string;
  /** The caller filters the beats itself (the sync catalog), so the store's own search, pills and links are left out. */
  bare?: boolean;
  /**
   * A public store shows no Record button, because nobody on it is signed in. With this set (the CTA Official Label
   * Store and a producer's shelf) a row's Record links to the Studio's demo with the beat already picked.
   */
  recordToStudio?: boolean;
}) {
  const player = useStorePlayer();
  const [genre, setGenre] = useState("All");
  const [query, setQuery] = useState("");
  const [licensing, setLicensing] = useState<StoreRowBeat | null>(null);
  const shown = useMemo(() => {
    const base = labelOnly ? beats.filter((b) => b.storeOwnerType === "cta_label") : beats;
    const q = query.trim().toLowerCase();
    return base.filter(
      (b) =>
        (genre === "All" || b.genre === genre) &&
        (!q || `${b.title} ${b.producerName} ${b.genre} ${b.mood ?? ""}`.toLowerCase().includes(q)),
    );
  }, [beats, labelOnly, genre, query]);
  const genres = useMemo(
    () => ["All", ...new Set((labelOnly ? beats.filter((b) => b.storeOwnerType === "cta_label") : beats).map((b) => b.genre).filter(Boolean))],
    [beats, labelOnly],
  );
  // `?beat=<slug>` opens that beat's License drawer on arrival (founder, 2026-12-12): the share link a producer sends
  // lands on the license, not on the top of the shelf. It is read once, so closing the drawer keeps it closed.
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current || !beats.length) return;
    deepLinked.current = true;
    const wanted = new URLSearchParams(window.location.search).get("beat");
    if (!wanted) return;
    const hit = beats.find((b) => b.slug === wanted);
    if (hit) setLicensing(hit);
  }, [beats]);
  return (
    <div className="pb-24">
      <header className="flex flex-col gap-2">
        {hideHeader ? null : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl font-black leading-tight text-white sm:text-2xl">{title}</h1>
            {subtitle ? <p className="text-xs text-white/55">{subtitle}</p> : null}
          </div>
          {bare ? null : (
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/sync" className={PILL_IDLE}>
                Sync licensing
              </Link>
              <Link to="/store" className={PILL_IDLE}>
                <ShoppingBag className="h-3.5 w-3.5" /> All stores
              </Link>
            </div>
          )}
        </div>
        )}
        {bare ? null : (
          <>
            {defaultSearch ? (
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search beats, producers, genres"
                  className="h-9 border-white/10 bg-white/[0.04] pl-8 text-white placeholder:text-white/35"
                />
              </div>
            </div>
            ) : null}
            {defaultGenres ? (
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {genres.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenre(g)}
                  className={g === genre ? PILL : PILL_IDLE}
                >
                  {g}
                </button>
              ))}
            </div>
            ) : null}
          </>
        )}
      </header>
      {shown.length ? (
        <ul className="mt-3 space-y-2">
          {shown.map((beat, i) => (
            <BeatRow
              key={beat.id}
              beat={beat}
              beats={shown}
              index={i}
              player={player}
              activeGenre={genre}
              onLicense={setLicensing}
              onRecord={onRecord}
              recordToStudio={recordToStudio}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-xl border border-white/10 bg-white/[0.04] p-6 text-center text-sm text-white/60">
          {emptyNote ?? "No beats match that yet."}
        </p>
      )}
      {licensing ? (
        <LicenseDrawer beat={licensing} onClose={() => setLicensing(null)} signedIn={signedIn} />
      ) : null}
      <PlayerBar player={player} />
    </div>
  );
}

/** A small "show more" control for a long shelf, so the first beats stay above the fold on a phone. */
export function ShowMore({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`${PILL_IDLE} mt-2 w-full`}>
      <ChevronDown className="h-3.5 w-3.5" /> Show {count} more
    </button>
  );
}

export { CTA };
