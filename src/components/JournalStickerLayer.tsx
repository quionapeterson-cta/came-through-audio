"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GripVertical,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { JOURNAL_STICKERS, journalSticker } from "@/lib/journal-stickers";
import { ArtImage } from "@/components/ArtImage";
import { cn } from "@/lib/utils";

/**
 * The sticker decal layer for the Songwriter's Journal (founder spec, 2026-12-07).
 *
 * A sticker is dragged, rotated and scaled on the cover or a page, and only the final placement is written: the layer
 * keeps a local copy while a finger is down and calls `onSave` once, on pointerup or a toolbar press. Positions are
 * percentages of the layer, so the same placement survives a phone and a desktop. Nothing here mutates the props array.
 */
export type StickerView = {
  id: string;
  stickerAsset: string;
  posX: number;
  posY: number;
  rotation: number;
  scale: number;
};

export type JournalStickerLayerProps = {
  stickers: StickerView[];
  onSave: (next: StickerView) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
  className?: string;
  emptyHint?: string;
  /** On a cover a tap anywhere deselects; on a lyric page the words must stay clickable, so the bar's × does it. */
  overlay?: boolean;
  /** A co-writer with view access sees the decals but gets no toolbar: they cannot place or move one. */
  readOnly?: boolean;
  /** The toolbar and drawer live outside the layer then, right under the cover colours (founder, 2026-12-07). */
  hideBar?: boolean;
  drawerOpen?: boolean;
  onDrawerOpenChange?: (open: boolean) => void;
};

const MIN_SCALE = 0.4;
const MAX_SCALE = 2.5;
const BASE_PX = 92;
const MARGIN = 3;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 100) / 100;

/** A placed sticker's live copy, kept separately so a drag never writes into the array the parent handed us. */
type Point = { x: number; y: number };

type MoveGesture = {
  kind: "move";
  id: string;
  pointerId: number;
  start: Point;
  origin: StickerView;
  rect: DOMRect;
};
type PinchGesture = {
  kind: "pinch";
  id: string;
  origin: StickerView;
  startDistance: number;
  startAngle: number;
  center: Point;
};
type HandleGesture = {
  kind: "rotate" | "scale";
  id: string;
  pointerId: number;
  origin: StickerView;
  center: Point;
  startAngle: number;
  startDistance: number;
};
type Gesture = MoveGesture | PinchGesture | HandleGesture;

const angleBetween = (center: Point, point: Point) =>
  (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI;
const distanceBetween = (center: Point, point: Point) =>
  Math.hypot(point.x - center.x, point.y - center.y);

function centerOf(element: HTMLElement): Point {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Crowns lead the drawer; a catalog without one falls back to the first six so the section is never empty. */
const CROWNS = JOURNAL_STICKERS.filter((s) => /crown/i.test(s.slug)).slice(0, 12);

export function JournalStickerLayer({
  stickers,
  onSave,
  onDelete,
  className,
  emptyHint = "Open the sticker drawer to place a crown or a milestone decal.",
  readOnly = false,
  hideBar = false,
  drawerOpen: drawerOpenProp,
  onDrawerOpenChange,
  overlay = true,
}: JournalStickerLayerProps) {
  const [live, setLive] = useState<Record<string, StickerView>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpenState, setDrawerOpenState] = useState(false);
  const drawerOpen = drawerOpenProp ?? drawerOpenState;
  const setDrawerOpen = onDrawerOpenChange ?? setDrawerOpenState;
  const [search, setSearch] = useState("");
  const [pendingDelete, setPendingDelete] = useState<StickerView | null>(null);
  const [saving, setSaving] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [bar, setBar] = useState<Point | null>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const barDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origin: Point;
    rect: DOMRect;
  } | null>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const pointersRef = useRef<Map<number, Point>>(new Map());

  // A row the parent removed (or a fresh id after a re-read) drops its local override.
  useEffect(() => {
    setLive((current) => {
      const ids = new Set(stickers.map((s) => s.id));
      const next: Record<string, StickerView> = {};
      let changed = false;
      for (const [id, value] of Object.entries(current)) {
        if (ids.has(id)) next[id] = value;
        else changed = true;
      }
      return changed ? next : current;
    });
    setSelectedId((id) => (id && stickers.some((s) => s.id === id) ? id : null));
  }, [stickers]);

  const placed = useMemo(
    () => stickers.map((sticker) => live[sticker.id] ?? sticker),
    [stickers, live],
  );
  const selected = placed.find((s) => s.id === selectedId) ?? null;

  const show = useCallback((next: StickerView) => {
    setLive((current) => ({ ...current, [next.id]: next }));
  }, []);

  const save = useCallback(
    (next: StickerView) => {
      const rounded: StickerView = {
        ...next,
        posX: round(clamp(next.posX, MARGIN, 100 - MARGIN)),
        posY: round(clamp(next.posY, MARGIN, 100 - MARGIN)),
        rotation: round(((next.rotation % 360) + 360) % 360),
        scale: round(clamp(next.scale, MIN_SCALE, MAX_SCALE)),
      };
      show(rounded);
      void Promise.resolve(onSave(rounded)).catch(() => {
        // A refused save leaves the parent's row as the truth; the next render restores it.
        setLive((current) => {
          const nextLive = { ...current };
          delete nextLive[rounded.id];
          return nextLive;
        });
      });
    },
    [onSave, show],
  );

  const nudge = useCallback(
    (sticker: StickerView, patch: Partial<StickerView>) => {
      save({ ...sticker, ...patch });
    },
    [save],
  );

  const beginMove = (event: React.PointerEvent<HTMLDivElement>, sticker: StickerView) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-sticker-handle]")) return;
    event.stopPropagation();
    setSelectedId(sticker.id);
    const layer = layerRef.current;
    if (!layer) return;
    // Capture on the sticker itself, not the layer: a captured pointer is retargeted to the capture element, so the
    // sticker's own move/up handlers would never see it if the layer held it.
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      gestureRef.current = {
        kind: "pinch",
        id: sticker.id,
        origin: sticker,
        startDistance: Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y)),
        startAngle: angleBetween({ x: a!.x, y: a!.y }, b!),
        center: centerOf(layer),
      };
      return;
    }
    gestureRef.current = {
      kind: "move",
      id: sticker.id,
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      origin: sticker,
      rect: layer.getBoundingClientRect(),
    };
  };

  const movePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.kind === "move" && gesture.pointerId === event.pointerId) {
      const dx = ((event.clientX - gesture.start.x) / Math.max(1, gesture.rect.width)) * 100;
      const dy = ((event.clientY - gesture.start.y) / Math.max(1, gesture.rect.height)) * 100;
      show({
        ...gesture.origin,
        posX: clamp(gesture.origin.posX + dx, MARGIN, 100 - MARGIN),
        posY: clamp(gesture.origin.posY + dy, MARGIN, 100 - MARGIN),
      });
      return;
    }

    if (gesture.kind === "pinch" && pointersRef.current.size >= 2) {
      const [a, b] = [...pointersRef.current.values()];
      const distance = Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y));
      const angle = angleBetween({ x: a!.x, y: a!.y }, b!);
      show({
        ...gesture.origin,
        scale: clamp(
          gesture.origin.scale * (distance / gesture.startDistance),
          MIN_SCALE,
          MAX_SCALE,
        ),
        rotation: clamp(gesture.origin.rotation + (angle - gesture.startAngle), -360, 360),
      });
      return;
    }

    if (gesture.kind === "rotate" || gesture.kind === "scale") {
      if (gesture.pointerId !== event.pointerId) return;
      const point = { x: event.clientX, y: event.clientY };
      const angle = angleBetween(gesture.center, point);
      if (gesture.kind === "rotate") {
        show({
          ...gesture.origin,
          rotation: gesture.origin.rotation + (angle - gesture.startAngle),
        });
      } else {
        const distance = distanceBetween(gesture.center, point);
        show({
          ...gesture.origin,
          scale: clamp(
            gesture.origin.scale * (distance / gesture.startDistance),
            MIN_SCALE,
            MAX_SCALE,
          ),
        });
      }
    }
  };

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    const gesture = gestureRef.current;
    if (!gesture) return;
    const finished =
      gesture.kind === "pinch"
        ? pointersRef.current.size < 2
        : gesture.pointerId === event.pointerId;
    if (!finished) return;
    gestureRef.current = null;
    const next = live[gesture.id];
    if (next) save(next);
  };

  const beginHandle = (
    event: React.PointerEvent<HTMLElement>,
    sticker: StickerView,
    kind: "rotate" | "scale",
  ) => {
    event.stopPropagation();
    const layer = layerRef.current;
    const handle = event.currentTarget;
    if (!layer) return;
    setSelectedId(sticker.id);
    handle.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const center = centerOf(handle.closest("[data-sticker]") as HTMLElement);
    const point = { x: event.clientX, y: event.clientY };
    gestureRef.current = {
      kind,
      id: sticker.id,
      pointerId: event.pointerId,
      origin: sticker,
      center,
      startAngle: angleBetween(center, point),
      startDistance: Math.max(12, distanceBetween(center, point)),
    };
  };

  const addSticker = (slug: string) => {
    const id = crypto.randomUUID();
    save({ id, stickerAsset: slug, posX: 50, posY: 50, rotation: 0, scale: 1 });
    setSelectedId(id);
    setDrawerOpen(false);
    setSearch("");
  };

  const confirmDelete = () => {
    const target = pendingDelete;
    setPendingDelete(null);
    if (!target) return;
    setLive((current) => {
      const next = { ...current };
      delete next[target.id];
      return next;
    });
    setSelectedId(null);
    void Promise.resolve(onDelete(target.id)).catch(() => {
      // The parent still holds the row, so the sticker returns on its next render.
    });
  };

  const keyDown = (event: React.KeyboardEvent<HTMLDivElement>, sticker: StickerView) => {
    const step = event.shiftKey ? 5 : 1;
    const handled = (() => {
      switch (event.key) {
        case "Enter":
        case " ":
          setSelectedId(sticker.id);
          return true;
        case "ArrowLeft":
          nudge(sticker, { posX: sticker.posX - step });
          return true;
        case "ArrowRight":
          nudge(sticker, { posX: sticker.posX + step });
          return true;
        case "ArrowUp":
          nudge(sticker, { posY: sticker.posY - step });
          return true;
        case "ArrowDown":
          nudge(sticker, { posY: sticker.posY + step });
          return true;
        case "+":
        case "=":
          nudge(sticker, { scale: sticker.scale + 0.1 });
          return true;
        case "-":
          nudge(sticker, { scale: sticker.scale - 0.1 });
          return true;
        case "[":
          nudge(sticker, { rotation: sticker.rotation - 15 });
          return true;
        case "]":
          nudge(sticker, { rotation: sticker.rotation + 15 });
          return true;
        default:
          return false;
      }
    })();
    if (handled) event.preventDefault();
  };

  // A fresh drawer starts at the top of the catalog: a query left over from last time used to open the drawer showing
  // its search box and no stickers (founder, 2026-12-07).
  useEffect(() => {
    if (drawerOpen) setSearch("");
  }, [drawerOpen]);

  // The bar remembers it was folded away, so it never sits over the same lyric twice.
  useEffect(() => {
    try {
      setMinimized(window.localStorage.getItem("cta.stickerBar") === "min");
    } catch {
      /* storage can be off in a private window */
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("cta.stickerBar", minimized ? "min" : "open");
    } catch {
      /* storage can be off in a private window */
    }
  }, [minimized]);

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  const beginBarDrag = (event: React.PointerEvent<HTMLElement>) => {
    const layer = layerRef.current;
    const el = barRef.current;
    if (!layer || !el) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = layer.getBoundingClientRect();
    const barRect = el.getBoundingClientRect();
    const origin = bar ?? { x: barRect.left - rect.left, y: barRect.top - rect.top };
    barDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin,
      rect,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setBar(origin);
  };

  const moveBar = (event: React.PointerEvent<HTMLElement>) => {
    const drag = barDragRef.current;
    const el = barRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !el) return;
    const maxX = Math.max(0, drag.rect.width - el.offsetWidth);
    const maxY = Math.max(0, drag.rect.height - el.offsetHeight);
    setBar({
      x: clamp(drag.origin.x + event.clientX - drag.startX, 0, maxX),
      y: clamp(drag.origin.y + event.clientY - drag.startY, 0, maxY),
    });
  };

  const endBarDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (barDragRef.current?.pointerId === event.pointerId) barDragRef.current = null;
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return JOURNAL_STICKERS;
    return JOURNAL_STICKERS.filter(
      (s) => s.title.toLowerCase().includes(query) || s.slug.toLowerCase().includes(query),
    );
  }, [search]);
  const crowns = CROWNS.length ? CROWNS : JOURNAL_STICKERS.slice(0, 6);
  const crownIds = new Set(crowns.map((s) => s.slug));
  const rest = filtered.filter((s) => !crownIds.has(s.slug));

  return (
    <div
      ref={layerRef}
      /* Always painted above the cover or page, and never swallowing taps: only the stickers and the toolbar take input,
         so a sticker can be picked up wherever it sits and the journal's own buttons still work underneath. */
      className={cn("pointer-events-none absolute inset-0 z-20", className)}
      aria-label="Journal stickers"
    >
      {selected && overlay ? (
        <button
          type="button"
          aria-label="Deselect sticker"
          className="pointer-events-auto absolute inset-0 cursor-default bg-transparent"
          onPointerDown={() => setSelectedId(null)}
        />
      ) : null}

      {!readOnly && !hideBar && placed.length === 0 && emptyHint ? (
        <div className="pointer-events-none absolute inset-x-6 bottom-20 mx-auto max-w-xs rounded-lg bg-black/60 px-3 py-2 text-center text-[11px] leading-snug text-white/85 backdrop-blur-sm">
          {emptyHint}
        </div>
      ) : null}

      {placed.map((sticker) => {
        const art = journalSticker(sticker.stickerAsset);
        if (!art) return null;
        const isSelected = sticker.id === selectedId;
        return (
          <div
            key={sticker.id}
            data-sticker
            role="button"
            tabIndex={0}
            aria-label={`${art.title} sticker`}
            aria-pressed={isSelected}
            className={cn(
              "pointer-events-auto absolute cursor-grab touch-none select-none outline-none transition-shadow",
              isSelected ? "z-30" : "z-10",
            )}
            style={{
              left: `${sticker.posX}%`,
              top: `${sticker.posY}%`,
              width: `${BASE_PX * sticker.scale}px`,
              height: `${BASE_PX * sticker.scale}px`,
              transform: "translate(-50%, -50%)",
            }}
            onPointerDown={(event) => beginMove(event, sticker)}
            onPointerMove={movePointer}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
            onKeyDown={(event) => keyDown(event, sticker)}
            onFocus={() => setSelectedId(sticker.id)}
          >
            <ArtImage
              src={art.art}
              alt={art.title}
              draggable={false}
              loading="lazy"
              className={cn(
                "pointer-events-none h-full w-full object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.55)]",
                isSelected &&
                  "ring-2 ring-[#FFD700] ring-offset-2 ring-offset-transparent rounded-full",
              )}
              style={{ transform: `rotate(${sticker.rotation}deg)` }}
            />
            {isSelected ? (
              <>
                <span
                  data-sticker-handle
                  role="button"
                  tabIndex={-1}
                  aria-label="Rotate sticker"
                  className="absolute -right-3 -top-3 flex h-8 w-8 cursor-grab touch-none items-center justify-center rounded-full border border-[#FFD700]/70 bg-[#0b0b0b] text-[#FFD700] shadow-lg"
                  onPointerDown={(event) => beginHandle(event, sticker, "rotate")}
                  onPointerMove={movePointer}
                  onPointerUp={endPointer}
                  onPointerCancel={endPointer}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </span>
                <span
                  data-sticker-handle
                  role="button"
                  tabIndex={-1}
                  aria-label="Resize sticker"
                  className="absolute -bottom-3 -right-3 flex h-8 w-8 cursor-nwse-resize touch-none items-center justify-center rounded-full border border-[#FFD700]/70 bg-[#0b0b0b] text-[#FFD700] shadow-lg"
                  onPointerDown={(event) => beginHandle(event, sticker, "scale")}
                  onPointerMove={movePointer}
                  onPointerUp={endPointer}
                  onPointerCancel={endPointer}
                >
                  <Plus className="h-3.5 w-3.5" />
                </span>
              </>
            ) : null}
          </div>
        );
      })}

      {!readOnly && !hideBar ? (
        <div
          ref={barRef}
          className={cn(
            "pointer-events-auto absolute z-40 flex items-center gap-1 rounded-full border border-white/15 bg-[#0b0b0b]/90 px-1.5 py-1.5 shadow-xl backdrop-blur",
            bar ? "" : "bottom-2 right-2",
          )}
          style={bar ? { left: bar.x, top: bar.y } : undefined}
        >
          <span
            role="button"
            tabIndex={0}
            aria-label="Move sticker bar"
            title="Drag to move"
            className="grid h-6 w-5 cursor-grab touch-none place-items-center rounded-full text-white/40 hover:text-white"
            onPointerDown={beginBarDrag}
            onPointerMove={moveBar}
            onPointerUp={endBarDrag}
            onPointerCancel={endBarDrag}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
          {minimized ? (
            <button
              type="button"
              aria-label="Expand sticker bar"
              onClick={() => setMinimized(false)}
              className="flex items-center gap-1 rounded-full bg-[#FFD700] px-2 py-0.5 text-[11px] font-bold text-[#0b0b0b]"
            >
              <Sparkles className="h-3 w-3" /> {placed.length ? `${placed.length}` : "Stickers"}
            </button>
          ) : null}
          {!minimized && selected ? (
            <>
              <span className="max-w-[7.5rem] truncate px-1 text-[11px] font-semibold text-white/80">
                {journalSticker(selected.stickerAsset)?.title ?? "Sticker"}
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-white/80 hover:text-white"
                aria-label="Make sticker smaller"
                onClick={() => nudge(selected, { scale: selected.scale - 0.1 })}
              >
                <Minus className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-white/80 hover:text-white"
                aria-label="Make sticker larger"
                onClick={() => nudge(selected, { scale: selected.scale + 0.1 })}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-white/80 hover:text-white"
                aria-label="Rotate sticker left"
                onClick={() => nudge(selected, { rotation: selected.rotation - 15 })}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-white/80 hover:text-white"
                aria-label="Rotate sticker right"
                onClick={() => nudge(selected, { rotation: selected.rotation + 15 })}
              >
                <RotateCw className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-red-300 hover:text-red-200"
                aria-label="Delete sticker"
                onClick={() => setPendingDelete(selected)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-white/70 hover:text-white"
                aria-label="Deselect sticker"
                onClick={() => setSelectedId(null)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </>
          ) : null}
          {!minimized ? (
            <>
              <Button
                type="button"
                size="sm"
                className="h-7 gap-1 rounded-full bg-[#FFD700] px-2.5 text-[11px] font-bold text-[#0b0b0b] hover:bg-[#FFD700]/90"
                onClick={() => setDrawerOpen(true)}
              >
                <Sparkles className="h-3.5 w-3.5" /> Stickers
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-white/60 hover:text-white"
                aria-label="Minimize sticker bar"
                onClick={() => setMinimized(true)}
              >
                <Minus className="h-3.5 w-3.5" />
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      {/* With the bar hidden (the cover's drawer, and the page's now under the lyrics) a picked sticker still needs a
          way to go: one small pill with delete and deselect (founder, 2026-12-10). */}
      {!readOnly && hideBar && selected ? (
        <div className="pointer-events-auto absolute left-1/2 top-2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-[#0b0b0b]/90 px-1.5 py-1.5 shadow-xl backdrop-blur">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-red-300 hover:text-red-200"
            aria-label="Delete sticker"
            onClick={() => setPendingDelete(selected)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-white/70 hover:text-white"
            aria-label="Deselect sticker"
            onClick={() => setSelectedId(null)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : null}

      <Dialog open={!readOnly && drawerOpen} onOpenChange={setDrawerOpen}>
        {/* Full screen on a phone (founder, 2026-12-07): the drawer is the picker, so it gets the whole screen and one
            scrolling grid instead of a card inside a page that also scrolls. A desktop gets a large panel. */}
        <DialogContent className="border-white/15 bg-[#0b0b0b] text-white max-md:h-[100dvh] max-md:max-h-[100dvh] max-md:w-screen max-md:max-w-none max-md:rounded-none max-md:border-0 max-md:p-4 max-md:overflow-hidden h-[100dvh] w-screen max-w-none rounded-none border-0 p-4 sm:h-[90vh] sm:max-h-[90vh] sm:w-full sm:max-w-4xl sm:rounded-xl sm:border sm:p-6 sm:overflow-hidden">
          <div className="flex h-full min-h-0 flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">Sticker drawer</DialogTitle>
              <DialogDescription className="text-white/65">
                Crowns and milestone decals. Pick one, then drag it where it belongs.
              </DialogDescription>
            </DialogHeader>
            <label className="relative block shrink-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search stickers"
                className="h-10 w-full rounded-md border border-white/15 bg-white/5 pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
              />
            </label>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pr-1">
              {(!search.trim() || crowns.some((s) => filtered.includes(s))) && (
                <section aria-label="Crowns">
                  <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFD700]">
                    <Sparkles className="h-3 w-3" /> Crowns
                  </h3>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {crowns
                      .filter((s) => filtered.includes(s))
                      .map((sticker) => (
                        <StickerChoice
                          key={sticker.slug}
                          slug={sticker.slug}
                          title={sticker.title}
                          art={sticker.art}
                          onPick={addSticker}
                          eager
                        />
                      ))}
                  </div>
                </section>
              )}
              <section aria-label="All stickers">
                <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/45">
                  All stickers
                </h3>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {rest.map((sticker, index) => (
                    <StickerChoice
                      key={sticker.slug}
                      slug={sticker.slug}
                      title={sticker.title}
                      art={sticker.art}
                      onPick={addSticker}
                      // The first rows are on screen when the drawer opens, so their art is requested at once; the rest
                      // stays lazy so a phone is not asked for a hundred and thirty pictures to open a drawer.
                      eager={index < 12}
                    />
                  ))}
                </div>
                {filtered.length === 0 ? (
                  <p className="py-6 text-center text-sm text-white/55">
                    No sticker matches “{search.trim()}”.
                  </p>
                ) : null}
              </section>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <DialogContent className="max-w-sm border-white/15 bg-[#0b0b0b] text-white">
          <DialogHeader>
            <DialogTitle>Remove this sticker?</DialogTitle>
            <DialogDescription className="text-white/65">
              It comes off the page. You can place it again from the drawer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              Keep it
            </Button>
            <Button
              className="bg-red-500 text-white hover:bg-red-500/90"
              disabled={saving}
              onClick={() => {
                setSaving(true);
                confirmDelete();
                setSaving(false);
              }}
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StickerChoice({
  slug,
  title,
  art,
  onPick,
  eager = false,
}: {
  slug: string;
  title: string;
  art: string;
  onPick: (slug: string) => void;
  eager?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(slug)}
      className="group flex flex-col items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] p-2 text-center transition-colors hover:border-[#FFD700]/60 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
    >
      <ArtImage
        src={art}
        alt={title}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding="async"
        draggable={false}
        className="h-16 w-16 object-contain transition-transform group-hover:scale-105"
      />
      <span className="line-clamp-2 text-[10px] leading-tight text-white/70">{title}</span>
    </button>
  );
}
