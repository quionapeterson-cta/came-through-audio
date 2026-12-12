import { BadgeCheck, Star } from "lucide-react";
import type { ReactNode } from "react";

/**
 * The CTA store design tokens (founder, 2026-12-09).
 *
 * Every pressable pill and card on the public store, Beat Hub and the label store reads from here, so one change moves
 * the whole catalog. The hard contrast rule: cobalt #004AAD is never painted directly on #0B0B0B or #000000. Cobalt is
 * only ever text on a white fill, or part of a border beside white text on the canvas.
 */
export const CTA = {
  canvas: "#0B0B0B",
  cobalt: "#004AAD",
  cobaltLight: "#4D8CFF",
  gold: "#FFD700",
  white: "#FFFFFF",
  /** The head of the sticky player and the license drawer, with a 16px backdrop blur behind it. */
  glass: "rgba(11, 11, 11, 0.84)",
} as const;

/** The subtle host a compact beat row and its neighbours live on. */
const CONTAINER = "rounded-xl";

/**
 * The state glow of one compact beat row (founder, 2026-12-09). A row is one of four states and nothing else: resting, the
 * pointer or a genre filter is on it, it is the row playing, or it is sold exclusively and locked.
 */
export type BeatRowState = "resting" | "hover" | "playing" | "locked";

export function beatRowClass(state: BeatRowState): string {
  const base = `${CONTAINER} transition-[background,border-color,box-shadow] duration-200`;
  if (state === "locked")
    return `${base} bg-white/[0.06] border border-[#FFD700]/45 shadow-[0_0_16px_rgba(255,215,0,0.16)]`;
  if (state === "playing")
    return `${base} bg-white/[0.09] border border-[#4D8CFF]/70 shadow-[0_0_22px_rgba(77,140,255,0.24)]`;
  if (state === "hover")
    return `${base} bg-white/[0.07] border border-[#4D8CFF]/35 shadow-[0_0_14px_rgba(77,140,255,0.14)]`;
  return `${base} bg-white/[0.04] border border-white/10`;
}

/** The class that gives a resting row its hover glow without any React state. */
export const ROW_HOVER =
  "hover:bg-white/[0.07] hover:border-[#4D8CFF]/35 hover:shadow-[0_0_14px_rgba(77,140,255,0.14)]";

/**
 * One pill, one size (founder, 2026-12-10): every pill on the store, Beat Hub and CTA Studio has the same padding and
 * never wraps its label, so a row of them lines up instead of stepping up and down. On a phone it is 44px tall, because
 * the thumb-target rule already makes every `<button>` 44px and a link beside it stayed 36px; on a wider screen it is 36.
 * A pill that is a link and a pill that is a button now measure the same.
 */
const PILL_BASE = `inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap ${CONTAINER} h-11 px-3.5 sm:h-9`;

/** "License", "Pick a Beat", "Save page", "+ List a beat" and an active pill: a white fill with cobalt text. */
export const PILL = `${PILL_BASE} bg-white text-[#004AAD] text-sm font-bold shadow-[0_0_12px_rgba(77,140,255,0.18)] hover:bg-white/90 disabled:opacity-50 disabled:shadow-none`;

/** "Record": white text inside a cobalt hairline, never a cobalt fill. */
export const RECORD = `${PILL_BASE} bg-transparent text-sm font-bold text-white border border-[#4D8CFF]/45 hover:bg-white/5 disabled:opacity-50`;

/** An unselected filter pill: white text on a faint white wash, at the same size as the active pill beside it. */
export const PILL_IDLE = `${PILL_BASE} text-sm font-semibold text-white/75 border border-white/10 bg-white/[0.04] hover:bg-white/[0.07] hover:border-[#4D8CFF]/35`;

/** The sticky player bar and the license drawer: smoked glass with a cobalt top edge. */
export const GLASS =
  "border border-white/[0.14] shadow-[inset_0_1px_0_rgba(77,140,255,0.22)] backdrop-blur-[16px]";
export const GLASS_STYLE = { backgroundColor: CTA.glass } as const;

/** The "CTA Official" pill: a white fill with cobalt text, as the brief specifies. */
export function OfficialPill({ label = "CTA Official" }: { label?: ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-black uppercase tracking-[0.1em] text-[#004AAD]">
      {label}
    </span>
  );
}

/**
 * The signed-producer badge on a beat row (founder, 2026-12-12): a 9px uppercase mini-pill in gold on a dark wash, with a
 * gold hairline and a star-and-seal mark. It sits on the metadata line beside "Prod. by", so a title never shortens for it.
 */
export function CtaOfficialBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-[#FFD700]/45 bg-[#FFD700]/10 px-1 py-px text-[9px] font-bold uppercase leading-[14px] tracking-[0.08em] text-[#FFD700] align-middle">
      <Star className="h-2.5 w-2.5 fill-[#FFD700] stroke-[#FFD700]" aria-hidden />
      CTA Official
      <BadgeCheck className="h-2.5 w-2.5" aria-hidden />
    </span>
  );
}

/** The compact file pill: MP3, WAV or Stems, drawn only when the beat actually has that file. */
export function FilePill({ label, have }: { label: string; have: boolean }) {
  return (
    <span
      aria-label={`${label} ${have ? "included" : "not included"}`}
      className={`rounded border px-1 py-px text-[9px] font-bold uppercase tracking-[0.08em] ${
        have ? "border-white/40 text-white" : "border-white/15 text-white/30 line-through"
      }`}
    >
      {label}
    </span>
  );
}
