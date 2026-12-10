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
  hereStop,
  quickStops,
  type PlannedStop,
  type TourMode,
  type TourRun,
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
const CARD_W = 400;
/** The workspace header is fixed at the top; the card never slides under it. */
const HEADER_ROOM = 88;
/** Room the card needs under the header. A lit part below this line leaves that room for the card. */
const CARD_MIN_ROOM = 120;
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

type Box = { top: number; left: number; width: number; height: number };

type Geometry = {
  /** The ring around the nav entry, in the viewport. */
  ring: Box;
  /** A part of the page to read, inside the box it names: the tour scrolls it here and rings it. */
  box?: Box | undefined;
  at: string;
};

function rectOf(el: Element, pad = 0): Box {
  const r = el.getBoundingClientRect();
  return { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
}

/**
 * Bring a nav entry fully into view. The strip scrolls sideways on a narrow screen, so a stop whose tab sat out of
 * sight was ringed off-screen and the card aimed at nothing (founder, 2026-12-10: the highlight glitched over the wrong
 * area). It scrolls the strip, and only the strip, never the page.
 */
function revealNav(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const list = el.parentElement;
  // The strip scrolls the entry fully into sight and centres it, with 16px to spare on each side, so the ring (6px out)
  // is never cut at the screen's edge. `scrollIntoView` stops early when the strip's own box already reaches the edge
  // (found on a phone, 2026-12-10: CTA Studio's ring sat 46px past the right edge).
  if (list && list.scrollWidth > list.clientWidth + 1) {
    const lr = list.getBoundingClientRect();
    list.scrollTo({ left: list.scrollLeft + (r.left - lr.left) - (lr.width - r.width) / 2, behavior: "instant" });
  }
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
}

/**
 * Aim one spot and ring it. A box wider than the card sits beside the card instead: otherwise the card would cover the
 * fields the stop names (founder, 2026-12-10: "the highlighted box needs to show on screen").
 */
function place(geo: Geometry, vw: number) {
  const cardW = Math.min(CARD_W, vw - 24);
  const target = geo.box ?? geo.ring;
  const wide = target.width + RING * 2 > cardW;
  const band = wide ? geo.box ?? geo.ring : geo.ring;
  return { target: band, wide };
}

/** Scroll a part of the page to a steady place, so the ring and the card both stay on the screen. */
function revealBox(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  if (r.top >= CARD_MIN_ROOM && r.bottom <= window.innerHeight - 24) return;
  const top = r.top + window.scrollY - Math.min(CARD_MIN_ROOM, Math.max(24, window.innerHeight - r.height) / 2);
  window.scrollTo({ top, behavior: "smooth" });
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
            to use each one, including the defaults that fill your forms.{lockedTabs > 0 ? " Nothing opens that your plan does not include." : ""}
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
                ~4 min · {FULL_TOUR.length} chapters
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Every tab and how to use it: Embed Metadata and My Catalog with their defaults, then the studio, the
              paperwork and the split sheet on the way out. You can stop and finish it later.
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
 * locked tab is never opened; its nav entry is lit with the plan that includes it. A stop with a box opens the form
 * section it names and rings it, so the member reads the real words on the page. "here" aims one stop at the tab the
 * member is already on. Esc, Skip and "Finish later" close it and put the member back on the tab they were reading.
 */
export function WorkspaceTour({
  open,
  mode,
  tier,
  here,
  setTab,
  onClose,
  onSwitchMode,
}: {
  open: boolean;
  mode: TourRun;
  tier: Tier;
  /** The tab a "here" run points at. */
  here?: string | undefined;
  /** The workspace's own tab switch. The tour writes no address; it opens a tab, nothing more. */
  setTab: (tab: string) => void;
  onClose: (how: "done" | "skip") => void;
  onSwitchMode: (mode: TourMode) => void;
}) {
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [missing, setMissing] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  /** The card's measured height. Measured after each stop, because the placement depends on it. */
  const [cardH, setCardH] = useState(250);
  useLayoutEffect(() => {
    const h = card.current?.offsetHeight;
    if (h) setCardH(h);
  });
  /** The tab the member was on when the tour opened; "Finish later" and Esc put them back on it. */
  const returnTo = useRef("embed");
  const lastFocus = useRef<Element | null>(null);
  const closing = useRef(false);
  /**
   * Which mode the counters belong to. Switching mode re-seeds `shown`, and both setters apply in the same render,
   * so the counters only count for the mode they were seeded for. Until then the card shows "Next"; after a click it
   * is right in the same render, so no click ever runs on a stale position.
   */
  const [stepped, setStepped] = useState<TourRun | null>(null);
  useEffect(() => setStepped(mode), [mode]);
  /**
   * The stop the card shows. A click moves it in the same render, so the card never shows one stop while the buttons
   * act on another. Starting a run always shows its first stop: a switch from the other mode lands on the same tab, but
   * a new tour never opened on its own step 1 before (founder, 2026-12-10).
   */
  const [shown, setShown] = useState<{ mode: TourRun; chapter: number; index: number }>({
    mode,
    chapter: 0,
    index: 0,
  });
  useEffect(() => {
    setShown((s) => (s.mode === mode ? s : { mode, chapter: 0, index: 0 }));
  }, [mode]);
  // A run starts on its first stop. A switch keeps its place, so this only fires when a tour is opened fresh.
  const [startedAt, setStartedAt] = useState(0);
  useEffect(() => {
    if (open) setStartedAt((n) => n + 1);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    // The first stop of the mode that opened: a stop kept from the last visit would be the wrong one.
    setShown((s) => (s.mode === mode && s.chapter === 0 && s.index === 0 ? s : { mode, chapter: 0, index: 0 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAt]);
  const surface = useContext(TourSurface);

  const chapters = fullChapters(tier);
  const quick = quickStops(tier);
  const alone = mode === "here" && here ? hereStop(here, tier) : null;
  const ready = stepped === mode && shown.mode === mode;
  const stops: PlannedStop[] =
    mode === "quick" ? quick : mode === "here" ? (alone ? [alone] : []) : chapters[shown.chapter]?.stops ?? [];
  const stop: PlannedStop | undefined = stops[shown.index];
  const chapter = shown.chapter;
  const index = shown.index;
  /** Move the card to a stop, and the page with it when a full stop opens a tab. */
  const show = (next: { mode?: TourRun; chapter?: number; index: number }) => {
    const at = { mode: next.mode ?? mode, chapter: next.chapter ?? chapter, index: next.index };
    setShown(at);
    setStepped(at.mode);
    const target =
      at.mode === "quick"
        ? quick[at.index]
        : at.mode === "here"
          ? alone
          : chapters[at.chapter]?.stops[at.index];
    // A full stop opens an unlocked tab. A locked one is only named: the page behind stays where it is.
    if (at.mode !== "quick" && target && !target.locked) setTab(target.tab);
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
    if (mode !== "full") {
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
    if (!ready || mode === "here") return;
    onSwitchMode(to);
    const at = stop ? quick.findIndex((s) => s.tab === stop.tab) : -1;
    const toFullChapter = stop ? chapters.findIndex((c) => c.stops.some((s) => s.tab === stop.tab)) : -1;
    if (to === "quick") {
      setTab(returnTo.current);
      show({ mode: to, chapter: 0, index: Math.max(0, at) });
      return;
    }
    const c = Math.max(0, toFullChapter);
    const i = Math.max(0, chapters[c]!.stops.findIndex((s) => s.tab === stop?.tab));
    show({ mode: to, chapter: c, index: i });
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
   * card are, instead of wherever the last tab left the scroll (found with the demo account, 2026-12-10). A "here" run
   * leaves the page where the member had it.
   */
  useEffect(() => {
    if (!open || mode === "here") return;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [open, mode, stop?.tab]);

  /**
   * Aim the ring, and give up cleanly when the nav or a stop's page part never arrives: the card says so and the tour
   * moves on. A scroll or a resize aims again, so the ring never floats away from its entry.
   */
  useEffect(() => {
    if (!open || !stop) return;
    let live = true;
    const started = performance.now();
    const giveUpMs = stop.anchor?.settleMs ?? (stop.box ? 2500 : 1500);
    setGeo(null);
    setMissing(false);
    let frame = 0;
    let shownBox = false;
    /**
     * The entry and the page part are found once per stop. Finding the entry again re-reads the strip, and a strip that
     * scrolls back mid-read answers a different tab (founder, 2026-12-10: the highlight glitched over the wrong area).
     */
    let navEl: HTMLElement | null = null;
    let boxEl: HTMLElement | null = null;
    const look = () => {
      navEl ??= findNavTarget(stop.tab);
      if (!boxEl && stop.box) boxEl = document.getElementById(stop.box.id);
    };
    const aim = () => {
      if (!live) return;
      look();
      const nav = navEl;
      const box = boxEl;
      if (nav) {
        revealNav(nav);
        // A box stop opens its part first, then reads where it landed.
        if (stop.box && !shownBox) {
          if (stop.box.open) {
            const target = document.getElementById(stop.box.open);
            if (target instanceof HTMLDetailsElement) target.open = true;
          }
          if (box && box.getBoundingClientRect().height > 0) {
            shownBox = true;
            revealBox(box);
            frame = requestAnimationFrame(aim);
            return;
          }
        }
        if (box && shownBox) revealBox(box);
        setGeo({
          ring: rectOf(nav, RING),
          ...(box && box.getBoundingClientRect().height > 0 ? { box: rectOf(box, RING) } : {}),
          at: `${stop.tab}:${stop.box?.id ?? ""}`,
        });
        if (stop.box && !(box && box.getBoundingClientRect().height > 0)) {
          if (performance.now() - started < giveUpMs) frame = requestAnimationFrame(aim);
          else setMissing(true);
        }
        return;
      }
      if (performance.now() - started > giveUpMs) {
        // The nav entry never mounted: this stop is skipped, not stalled on.
        setMissing(true);
        if (mode !== "full") {
          if (index + 1 < stops.length) show({ index: index + 1 });
        } else {
          next();
        }
        return;
      }
      frame = requestAnimationFrame(aim);
    };
    frame = requestAnimationFrame(aim);
    const again = () => {
      if (!navEl) return;
      const nav = navEl;
      // A strip that scrolled after the ring was drawn (the tour switching tab, a snap) moves the entry: it is put back
      // into sight and the ring follows it.
      revealNav(nav);
      const box = boxEl;
      setGeo({
        ring: rectOf(nav, RING),
        ...(box && box.getBoundingClientRect().height > 0 ? { box: rectOf(box, RING) } : {}),
        at: `${stop.tab}`,
      });
    };
    window.addEventListener("resize", again);
    window.addEventListener("scroll", again, true);
    // The strip's scroll does not reach the window on every browser, so its own scrolling is watched too.
    const strip = document.querySelector<HTMLElement>('[role="tablist"]');
    strip?.addEventListener("scroll", again, { passive: true });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", again);
      window.removeEventListener("scroll", again, true);
      strip?.removeEventListener("scroll", again);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, chapter, index, stop?.tab, stop?.box?.id]);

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
  // The height the card is laid out in, which is also what its own max-height is, or the card sits over the tab strip
  // (found on a phone, 2026-12-10: a long step drew 605px over a 844px screen and covered the strip).
  const cardMax = Math.min(cardH, vh - HEADER_ROOM - 12);
  /** The lit part the card avoids: a wide page box, else the nav entry. */
  const anchorRect = geo ? place(geo, vw).target : undefined;
  // Room above the lit part, counted from under the fixed header, not from the top of the window.
  const roomAboveOf = (top: number) => top - GAP - HEADER_ROOM;
  let cardTop = HEADER_ROOM;
  let cardLeft = Math.max(12, (vw - cardW) / 2);
  if (anchorRect && geo?.box) {
    // A wide page part: the card sits under the box, or above it, never on the fields the stop names.
    const below = vh - 8 - (anchorRect.top + anchorRect.height + GAP);
    const above = roomAboveOf(anchorRect.top);
    cardTop =
      below >= Math.min(cardMax, 200) || above < Math.min(cardMax, 200)
        ? anchorRect.top + anchorRect.height + GAP
                 : Math.max(HEADER_ROOM, anchorRect.top - GAP - cardMax);
    cardLeft = Math.max(12, (vw - cardW) / 2);
  } else if (anchorRect) {
    const aTop = anchorRect.top;
    const aBottom = anchorRect.top + anchorRect.height;
    const aLeft = anchorRect.left;
    const aRight = anchorRect.left + anchorRect.width;
    const roomBelow = vh - 8 - (aBottom + GAP);
    const roomAbove = roomAboveOf(aTop);
    const roomRight = vw - 8 - (aRight + GAP);
    const roomLeft = aLeft - GAP - 8;
    if (roomBelow >= cardMax) {
      cardTop = aBottom + GAP;
      cardLeft = clamp(aLeft, 12, vw - 12 - cardW);
    } else if (roomAbove >= cardMax) {
      cardTop = aTop - GAP - cardMax;
      cardLeft = clamp(aLeft, 12, vw - 12 - cardW);
    } else if (roomRight >= cardW) {
      cardLeft = aRight + GAP;
      cardTop = clamp(aTop + anchorRect.height / 2 - cardMax / 2, HEADER_ROOM, vh - 12 - cardMax);
    } else if (roomLeft >= cardW) {
      cardLeft = aLeft - GAP - cardW;
      cardTop = clamp(aTop + anchorRect.height / 2 - cardMax / 2, HEADER_ROOM, vh - 12 - cardMax);
    } else {
      // No room on any side: the card takes the wider of the bands above and below the lit part, and never overlaps it.
      cardTop = roomBelow >= roomAbove ? aBottom + GAP : Math.max(HEADER_ROOM, aTop - GAP - cardMax);
      cardLeft = clamp(aLeft, 12, Math.max(12, vw - 12 - cardW));
    }
  }
  // Whatever the placement found, the card stays whole on the screen and under the header. It also never covers the
  // lit tab entry: a card beside the strip keeps the strip's own horizontal room.
  cardTop = clamp(cardTop, HEADER_ROOM, Math.max(HEADER_ROOM, vh - 12 - cardMax));
  cardLeft = clamp(cardLeft, 12, Math.max(12, vw - 12 - cardW));
  if (geo && !geo.box) {
    const r = geo.ring;
    const coversRing = cardLeft < r.left + r.width && cardLeft + cardW > r.left && cardTop < r.top + r.height && cardTop + cardMax > r.top;
    if (coversRing) {
      // Sit to the left of the entry when there is room, else below it.
      cardLeft = r.left - cardW - GAP >= 12 ? r.left - cardW - GAP : clamp(r.left, 12, Math.max(12, vw - 12 - cardW));
      cardTop = r.top - cardMax - GAP >= HEADER_ROOM ? r.top - cardMax - GAP : r.top + r.height + GAP;
      cardTop = clamp(cardTop, HEADER_ROOM, Math.max(HEADER_ROOM, vh - 12 - cardMax));
    }
  }

  const lastStop = !ready || index + 1 >= stops.length;
  const lastChapter = chapter + 1 >= chapters.length;

  const layer = (
    <div className="fixed inset-0 z-[70]" data-tour-box={geo?.box ? "yes" : "no"}>
      {/* The page stays as it is; only a thin dim sits over it, and the ring is drawn above that so the words in it keep
          their own colour in light and dark themes. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-black/45" />
      {/* A box stop names a part of the page: the whole part stays undimmed so its words can be read, and the rest of
          the page darkens around it. Its shadow is cut off at the card, because a shadow paints over a later sibling
          and would darken the card's own words. */}
      {geo?.box && (
        <div
          data-tour-shape="box"
          aria-hidden
          className="pointer-events-none absolute rounded-2xl"
          style={{
            top: geo.box.top,
            left: geo.box.left,
            width: geo.box.width,
            height: geo.box.height,
            // The ring, and a dim that stays inside the lit space between the box and the card, so it never darkens
            // the box or the card.
            boxShadow: "0 0 0 3px rgba(255,255,255,0.95)",
            clipPath: `inset(${Math.max(0, cardTop - geo.box.top)}px ${Math.max(0, geo.box.left + geo.box.width - cardLeft)}px ${
              Math.max(0, geo.box.top + geo.box.height - cardTop - cardMax)
            }px ${Math.max(0, cardLeft - geo.box.left)}px)`,
          }}
        />
      )}
      {geo && !geo.box && (
        <div
          data-tour-shape="ring"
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
      <div
        ref={card}
        role="dialog"
        aria-modal="false"
        aria-label={mode === "quick" ? "Quick tour" : mode === "here" ? "This part" : "Full tour"}
        className="absolute w-[min(400px,calc(100vw-24px))] overflow-y-auto rounded-2xl bg-background p-4 text-foreground shadow-2xl ring-1 ring-border"
        style={{ top: cardTop, left: cardLeft, maxHeight: cardMax }}
      >
        <p className="text-[11px] font-bold uppercase tracking-[2px] text-muted-foreground">
          {mode === "full" && `${chapters[chapter]?.title} · `}
          {stop?.counter}
        </p>
        {missing && (
          <p className="mt-2 flex items-start gap-2 rounded-lg bg-muted p-2 text-xs font-semibold">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> The tour points at this part while the full
            page is open. Save a song first, then the guided stop lands on it.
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
        {stop?.details && stop.details.length > 0 && (
          <ul className="mt-3 space-y-2 border-t border-border pt-3">
            {stop.details.map((d) => (
              <li key={d.label} className="text-sm">
                <span className="font-semibold text-foreground">{d.label}. </span>
                <span className="text-muted-foreground">{d.text}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {/* Back never sits disabled: on the first stop of a tour it stops the tour, the same as Esc. */}
          <Button variant="ghost" size="sm" onClick={back}>
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          <Button size="sm" onClick={next} disabled={!ready}>
            {ready && lastStop && (mode !== "full" || lastChapter)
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
          {mode !== "here" && (
            <button
              type="button"
              className="font-semibold text-primary underline"
              onClick={() => switchMode(mode === "quick" ? "full" : "quick")}
            >
              {mode === "quick" ? "Switch to the full tour" : "Switch to Quick tour"}
            </button>
          )}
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
