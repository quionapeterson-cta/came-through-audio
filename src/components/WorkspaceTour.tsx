import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FULL_TOUR,
  QUICK_TOUR,
  fullChapters,
  quickStops,
  type PlannedStop,
  type TourMode,
} from "@/lib/workspace-tour";
import type { Tier } from "@/lib/plans";

/**
 * Where the tour draws. It is handed to the workspace's tab panel and drawn inside it, so it shares the panel's light or
 * dark colours. Drawn anywhere else, the card took the page's colours and went black-on-black in dark theme (found by
 * the demo account, 2026-12-10: the card was there but unreadable).
 */
const TourSurface = createContext<HTMLElement | null>(null);

/** Wraps a screen that should hold the tour. The tour draws inside it, in a layer over the page. */
export function TourFrame({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  return (
    <TourSurface.Provider value={el}>
      {children}
      <div ref={setEl} className="relative" data-tour-surface="" />
    </TourSurface.Provider>
  );
}

/** The nav row's words for each tab, so a spotlight is aimed at one entry and nothing else. */
const NAV_LABEL: Record<string, string> = Object.fromEntries(QUICK_TOUR.map((s) => [s.tab, s.title]));

const RING = 6;
const GAP = 14;
const CARD_W = 380;
/** The workspace header is fixed at the top; the card never slides under it. */
const HEADER_ROOM = 88;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * The nav entry for a tab, found by its words rather than by a class or a position, so the tour keeps working when the
 * strip is restyled or moved. The tab strip is the row of role="tab" buttons.
 */
export function findNavTarget(tab: string): HTMLElement | null {
  const label = NAV_LABEL[tab];
  if (!label) return null;
  const buttons = Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]'));
  return (
    buttons.find((b) => (b.textContent ?? "").replace(/^\d+\.\s*/, "").trim() === label) ??
    buttons.find((b) => (b.textContent ?? "").includes(label)) ??
    null
  );
}

type Geometry = {
  /** The ring around the nav entry, in the viewport. */
  ring: { top: number; left: number; width: number; height: number };
  /** The page part this stop names, when it has one. */
  focus?: { top: number; left: number; width: number; height: number } | undefined;
  at: string;
};

function rectOf(el: Element, pad = 0) {
  const r = el.getBoundingClientRect();
  return { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
}

/**
 * The first-time tour's launcher (founder, 2026-12-10): three answers. "Quick tour" is the primary one. "Skip for now"
 * is an answer too: it is saved, so the tour never opens by itself again.
 */
export function TourLauncher({
  open,
  tier,
  onStart,
  onSkip,
}: {
  open: boolean;
  tier: Tier;
  onStart: (mode: TourMode) => void;
  onSkip: () => void;
}) {
  const quick = quickStops(tier);
  const lockedTabs = fullChapters(tier)
    .flatMap((c) => c.stops)
    .filter((s) => s.locked).length;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onSkip();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Show me around</DialogTitle>
          <DialogDescription>
            You are set up. A short tour points at every main tab. The full tour walks the tabs in order and says how
            the work connects.{lockedTabs > 0 ? " Nothing opens that your plan does not include." : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 space-y-3">
          <section className="rounded-2xl border-2 border-primary/70 bg-primary/5 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-bold">Quick tour</h3>
              <span className="text-xs font-semibold text-muted-foreground">
                ~45 sec · {quick.length} tabs
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Every main tab, in order, one sentence each. The page does not move.
            </p>
            <Button className="mt-3 w-full sm:w-auto" onClick={() => onStart("quick")}>
              Quick tour <ArrowRight className="h-4 w-4" />
            </Button>
          </section>
          <section className="rounded-2xl border border-border p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-bold">Full tour</h3>
              <span className="text-xs font-semibold text-muted-foreground">
                ~2–3 min · {FULL_TOUR.length} chapters
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Tabs in order, and how they connect: a beat, the studio, the journal, and a split sheet on the way out.
              You can stop and finish it later.
            </p>
            <Button variant="outline" className="mt-3 w-full sm:w-auto" onClick={() => onStart("full")}>
              Full tour <ArrowRight className="h-4 w-4" />
            </Button>
          </section>
          <button
            type="button"
            className="mx-auto block text-sm font-semibold text-muted-foreground underline hover:text-foreground"
            onClick={onSkip}
          >
            Skip for now
          </button>
          <p className="text-center text-xs text-muted-foreground">
            You can replay either tour any time from Help or the top bar.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The tour itself. Quick mode only points: it lights the nav entries in order and changes no page. Full mode opens each
 * tab it visits, and only that: it clicks nothing, so it never starts a recording, saves a song or opens a checkout. A
 * locked tab is never opened; its nav entry is lit with the plan that includes it. Esc, Skip and "Finish later" close
 * it and put the member back on the tab they were reading, with focus returned to where it was.
 */
export function WorkspaceTour({
  open,
  mode,
  tier,
  setTab,
  onClose,
  onSwitchMode,
}: {
  open: boolean;
  mode: TourMode;
  tier: Tier;
  /** The workspace's own tab switch. The tour writes no address; it opens a tab, nothing more. */
  setTab: (tab: string) => void;
  onClose: (how: "done" | "skip") => void;
  onSwitchMode: (mode: TourMode) => void;
}) {
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [missing, setMissing] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  /** The tab the member was on when the tour opened; "Finish later" and Esc put them back on it. */
  const returnTo = useRef("embed");
  const lastFocus = useRef<Element | null>(null);
  const closing = useRef(false);
  /**
   * Which mode the counters belong to. Switching mode re-seeds `chapter`/`index`, and both setters apply in the same
   * render, so the counters only count for the mode they were seeded for. Until then the card shows "Next"; after a
   * click it is right in the same render, so no click ever runs on a stale position.
   */
  const [stepped, setStepped] = useState<TourMode | null>(null);
  useEffect(() => setStepped(mode), [mode]);
  /**
   * The stop the card shows. A click moves it in the same render, so the card never shows one stop while the buttons
   * act on another. The effect below only catches up when the mode changes from outside (the Help Desk, the top bar).
   */
  const [shown, setShown] = useState<{ mode: TourMode; chapter: number; index: number }>({
    mode,
    chapter: 0,
    index: 0,
  });
  useEffect(() => {
    setShown((s) => (s.mode === mode ? s : { mode, chapter: 0, index: 0 }));
  }, [mode]);
  const surface = useContext(TourSurface);

  const chapters = fullChapters(tier);
  const quick = quickStops(tier);
  const ready = stepped === mode && shown.mode === mode;
  const stops: PlannedStop[] = mode === "quick" ? quick : chapters[shown.chapter]?.stops ?? [];
  const stop: PlannedStop | undefined = stops[shown.index];
  const chapter = shown.chapter;
  const index = shown.index;
  /** Move the card to a stop, and the page with it when a full stop opens a tab. */
  const show = (next: { mode?: TourMode; chapter?: number; index: number }) => {
    const at = { mode: next.mode ?? mode, chapter: next.chapter ?? chapter, index: next.index };
    setShown(at);
    setStepped(at.mode);
    const target = (at.mode === "quick" ? quick : chapters[at.chapter]?.stops ?? [])[at.index];
    // A full stop opens an unlocked tab. A locked one is only named: the page behind stays where it is.
    if (at.mode === "full" && target && !target.locked) setTab(target.tab);
  };

  useEffect(() => {
    if (!open) return;
    const params = new URLSearchParams(window.location.search);
    returnTo.current = params.get("tab") || "embed";
    lastFocus.current = document.activeElement;
  }, [open]);

  /** End the tour and put everything back where the member left it. */
  const close = (how: "done" | "skip") => {
    if (closing.current) return;
    closing.current = true;
    setTab(returnTo.current);
    const back = lastFocus.current;
    onClose(how);
    window.setTimeout(() => {
      if (back instanceof HTMLElement && back.isConnected) back.focus();
      closing.current = false;
    }, 0);
  };

  const next = () => {
    if (!stop || !ready) return;
    if (mode === "quick") {
      if (index + 1 >= stops.length) return close("done");
      return show({ index: index + 1 });
    }
    if (index + 1 < stops.length) return show({ index: index + 1 });
    if (chapter + 1 < chapters.length) return show({ chapter: chapter + 1, index: 0 });
    close("done");
  };
  const back = () => {
    if (index > 0) return show({ index: index - 1 });
    if (mode === "full" && chapter > 0) {
      const prev = chapters[chapter - 1]!;
      return show({ chapter: chapter - 1, index: prev.stops.length - 1 });
    }
    close("skip");
  };
  const nextChapter = () => {
    if (!ready || chapter + 1 >= chapters.length) return;
    show({ chapter: chapter + 1, index: 0 });
  };
  /**
   * Change mode without losing the place: the same tab is the next stop. "Switch to Quick tour" therefore never opens a
   * locked tab: a quick stop only points, whatever tab it lands on.
   */
  const switchMode = (to: TourMode) => {
    if (!ready) return;
    onSwitchMode(to);
    const here = stop?.tab;
    const at = here ? quick.findIndex((s) => s.tab === here) : -1;
    if (to === "quick") {
      setTab(returnTo.current);
      show({ mode: to, chapter: 0, index: Math.max(0, at) });
      return;
    }
    show({ mode: to, chapter: 0, index: 0 });
  };

  // Esc stops the tour. Back is the browser's own: it leaves the workspace, which ends the tour with it. Esc is caught
  // in the capture phase, because a dialog under the tour closes itself on Esc and would leave the tour running.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close("skip");
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, chapter, mode]);

  /**
   * A tab may scroll its page when it opens. The next stop is aimed at the top of the page, where the page part and the
   * card are, instead of wherever the last tab left the scroll (found with the demo account, 2026-12-10).
   */
  useEffect(() => {
    if (!open) return;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [open, stop?.tab]);

  /**
   * Aim the ring, and give up cleanly when the nav or a stop's page part never arrives: the card says so and the tour
   * moves on. A scroll or a resize aims again, so the ring never floats away from its entry.
   */
  useEffect(() => {
    if (!open || !stop) return;
    let live = true;
    const started = performance.now();
    const giveUpMs = stop.anchor?.settleMs ?? 1500;
    setGeo(null);
    setMissing(false);
    let frame = 0;
    const aim = () => {
      if (!live) return;
      const nav = findNavTarget(stop.tab);
      const focus = stop.anchor ? document.getElementById(stop.anchor.id) : null;
      if (nav) {
        const at = `${stop.tab}:${stop.anchor?.id ?? ""}`;
        setGeo({ ring: rectOf(nav, RING), ...(focus ? { focus: rectOf(focus, RING) } : {}), at });
        if (stop.anchor && !focus && performance.now() - started < giveUpMs) {
          frame = requestAnimationFrame(aim);
        } else if (stop.anchor && !focus) {
          setMissing(true);
        }
        return;
      }
      if (performance.now() - started > giveUpMs) {
        // The nav entry never mounted: this stop is skipped, not stalled on.
        setMissing(true);
        if (mode === "quick") {
          if (index + 1 < stops.length) show({ index: index + 1 });
        } else if (mode === "full") {
          next();
        }
        return;
      }
      frame = requestAnimationFrame(aim);
    };
    frame = requestAnimationFrame(aim);
    const again = () => {
      const nav = findNavTarget(stop.tab);
      if (!nav) return;
      const focus = stop.anchor ? document.getElementById(stop.anchor.id) : null;
      setGeo({ ring: rectOf(nav, RING), ...(focus ? { focus: rectOf(focus, RING) } : {}), at: `${stop.tab}` });
    };
    window.addEventListener("resize", again);
    window.addEventListener("scroll", again, true);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", again);
      window.removeEventListener("scroll", again, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, chapter, index, stop?.tab, stop?.anchor?.id]);

  // A full stop's page part scrolls into view once its tab has painted.
  useLayoutEffect(() => {
    if (!open || mode !== "full" || !stop?.anchor) return;
    const id = stop.anchor.id;
    const t = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 300);
    return () => window.clearTimeout(t);
  }, [open, mode, chapter, index, stop?.anchor?.id]);

  if (!open || (mode === "full" && !stop && chapter >= chapters.length)) return null;

  /*
   * Before the nav has mounted, the card opens at a steady place rather than jumping around. Once it has, the card sits
   * where it fits first, lowest cost first: below the lit part, above it, beside it. The tab strip runs across the full
   * width low on the screen, so "below" almost never fits there; without the side choice the card was squeezed into the
   * thin space between the strip and the top edge (found with the demo account, 2026-12-10).
   */
  const vw = typeof window === "undefined" ? 1024 : window.innerWidth;
  const vh = typeof window === "undefined" ? 768 : window.innerHeight;
  const cardW = Math.min(CARD_W, vw - 24);
  const cardH = Math.min(vh - 24, card.current?.offsetHeight || 250);
  const anchorRect = geo?.focus ?? geo?.ring;
  let cardTop = 88;
  let cardLeft = Math.max(12, (vw - cardW) / 2);
  if (anchorRect) {
    const aTop = anchorRect.top;
    const aBottom = anchorRect.top + anchorRect.height;
    const aLeft = anchorRect.left;
    const aRight = anchorRect.left + anchorRect.width;
    const roomBelow = vh - 8 - (aBottom + GAP);
    const roomAbove = aTop - GAP - 8;
    const roomRight = vw - 8 - (aRight + GAP);
    const roomLeft = aLeft - GAP - 8;
    if (roomBelow >= cardH) {
      cardTop = aBottom + GAP;
      cardLeft = clamp(aLeft, 12, vw - 12 - cardW);
    } else if (roomAbove >= cardH) {
      cardTop = aTop - GAP - cardH;
      cardLeft = clamp(aLeft, 12, vw - 12 - cardW);
    } else if (roomRight >= cardW) {
      cardLeft = aRight + GAP;
      // Beside the lit part, low enough that the card's top stays under the fixed header (78px) where one is showing.
      cardTop = clamp(aTop + anchorRect.height / 2 - cardH / 2, HEADER_ROOM, vh - 12 - cardH);
    } else if (roomLeft >= cardW) {
      cardLeft = aLeft - GAP - cardW;
      cardTop = clamp(aTop + anchorRect.height / 2 - cardH / 2, HEADER_ROOM, vh - 12 - cardH);
    } else {
      // No room on any side: the card takes the wider of the bands above and below the lit part, and never overlaps it.
      cardTop = roomBelow >= roomAbove ? aBottom + GAP : Math.max(8, aTop - GAP - cardH);
      cardTop = clamp(cardTop, 8, Math.max(8, vh - 8 - cardH));
      cardLeft = clamp(aLeft, 12, Math.max(12, vw - 12 - cardW));
    }
  }

  const lastStop = !ready || index + 1 >= stops.length;
  const lastChapter = chapter + 1 >= chapters.length;

  const layer = (
    <div className="fixed inset-0 z-[70]">
      {/* The page stays as it is; only a thin dim sits over it, and the ring is drawn above that so the words in it keep
          their own colour in light and dark themes. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-black/45" />
      {geo && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-xl"
          style={{
            top: geo.ring.top,
            left: geo.ring.left,
            width: geo.ring.width,
            height: geo.ring.height,
            boxShadow: "0 0 0 2px rgba(255,255,255,0.92), 0 0 28px 8px rgba(255,255,255,0.26)",
          }}
        />
      )}
      {geo?.focus && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-xl border-2 border-dashed border-white/80"
          style={{ top: geo.focus.top, left: geo.focus.left, width: geo.focus.width, height: geo.focus.height }}
        />
      )}
      <div
        ref={card}
        role="dialog"
        aria-modal="false"
        aria-label={mode === "quick" ? "Quick tour" : "Full tour"}
        className="absolute w-[min(380px,calc(100vw-24px))] rounded-2xl bg-background p-4 text-foreground shadow-2xl ring-1 ring-border"
        style={{ top: cardTop, left: cardLeft }}
      >
        <p className="text-[11px] font-bold uppercase tracking-[2px] text-muted-foreground">
          {mode === "full" && `${chapters[chapter]?.title} · `}
          {stop?.counter}
        </p>
        {missing && (
          <p className="mt-2 flex items-start gap-2 rounded-lg bg-muted p-2 text-xs font-semibold">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> That part is not on the page yet, so the tour
            moves on.
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold">{stop?.title}</h2>
          {stop?.includedIn && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
              {stop.includedIn}
            </span>
          )}
          {!stop?.locked && stop?.precondition === "when-written" && (
            <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
              Opens once you write a song
            </span>
          )}
          {!stop?.locked && stop?.precondition === "when-sent" && (
            <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
              Free when someone sends you one
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{stop?.body}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {/* Back never sits disabled: on the first stop of a tour it stops the tour, the same as Esc. */}
          <Button variant="ghost" size="sm" onClick={back}>
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          <Button size="sm" onClick={next} disabled={!ready}>
            {ready && lastStop && (mode === "quick" || lastChapter)
              ? mode === "quick"
                ? "Finish"
                : "Finish tour"
              : "Next"}
            <ArrowRight className="h-4 w-4" />
          </Button>
          {mode === "full" && ready && lastStop && !lastChapter && (
            <Button size="sm" variant="outline" onClick={nextChapter}>
              Next chapter
            </Button>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            className="font-semibold text-muted-foreground underline hover:text-foreground"
            onClick={() => close("skip")}
          >
            {mode === "full" ? "Finish later" : "Skip"}
          </button>
          <button
            type="button"
            className="font-semibold text-primary underline"
            onClick={() => switchMode(mode === "quick" ? "full" : "quick")}
          >
            {mode === "quick" ? "Switch to the full tour" : "Switch to Quick tour"}
          </button>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">Press Esc to stop. Nothing on the page is changed.</p>
      </div>
    </div>
  );
  return surface ? createPortal(layer, surface) : layer;
}

/** Two small buttons, "Quick tour" and "Full tour", for the top bar and the Help Desk. */
export function TourMenuButton({ onPick }: { onPick: (mode: TourMode) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        onClick={() => onPick("quick")}
        className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-bold text-foreground transition hover:bg-muted"
      >
        Quick tour
      </button>
      <button
        type="button"
        onClick={() => onPick("full")}
        className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-bold text-foreground transition hover:bg-muted"
      >
        Full tour
      </button>
    </div>
  );
}
