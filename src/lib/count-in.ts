/**
 * A count-in for every recording tool (founder, 2026-12-07).
 *
 * The piano idea recorder, the voice memos and the demo's stems all capture the first note a member plays, so each one
 * offers four clicks (or two) before the take begins. The clicks are synthesized here, once, and the choice is a small
 * remembered preference (`cta.countIn`), never a new setting screen. The visual count rides on the same clock, so a
 * browser that blocks the click audio still shows the beats.
 */
export type CountInChoice = 0 | 2 | 4;

export const COUNT_IN_STORAGE_KEY = "cta.countIn";
export const COUNT_IN_BPM = 92;
/** Today's default: four clicks, which is what a writer expects before a bar of four. */
export const COUNT_IN_DEFAULT: CountInChoice = 4;
export const COUNT_IN_OPTIONS: readonly CountInChoice[] = [4, 2, 0];

type ReadableStorage = Pick<Storage, "getItem" | "setItem">;

function storageOrDefault(storage?: ReadableStorage | null): ReadableStorage | null {
  if (storage) return storage;
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function normalizeCountIn(value: unknown): CountInChoice {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return parsed === 4 ? 4 : parsed === 2 ? 2 : 0;
}

/** One tap cycles 4 → 2 → off, so the control is a single small pill. */
export function nextCountIn(current: CountInChoice): CountInChoice {
  return current === 4 ? 2 : current === 2 ? 0 : 4;
}

export function readCountIn(storage?: ReadableStorage | null): CountInChoice {
  const store = storageOrDefault(storage);
  if (!store) return COUNT_IN_DEFAULT;
  try {
    const raw = store.getItem(COUNT_IN_STORAGE_KEY);
    return raw === null ? COUNT_IN_DEFAULT : normalizeCountIn(raw);
  } catch {
    return COUNT_IN_DEFAULT;
  }
}

export function writeCountIn(choice: CountInChoice, storage?: ReadableStorage | null): void {
  const store = storageOrDefault(storage);
  if (!store) return;
  try {
    store.setItem(COUNT_IN_STORAGE_KEY, String(choice));
  } catch {
    /* a blocked storage just means the next page opens on the default */
  }
}

/** The visual beats, counted down from the last click: 4, 3, 2, 1. */
export function countInBeats(beats: CountInChoice): number[] {
  return Array.from({ length: beats }, (_, index) => beats - index);
}

export type CountInOptions = {
  /** Called with 4, 3, 2, 1 and then 0 once the last click has sounded. */
  onBeat?: (remaining: number) => void;
  bpm?: number;
  signal?: AbortSignal;
};

/**
 * Clicks the count-in and resolves true when the take should start, or false if it was cancelled or aborted.
 * The context is opened here and closed at the end, so a count-in never leaves a second audio graph behind.
 */
export async function playCountIn(
  beats: CountInChoice,
  { onBeat, bpm = COUNT_IN_BPM, signal }: CountInOptions = {},
): Promise<boolean> {
  if (beats <= 0) return true;
  if (signal?.aborted) return false;

  const beatMs = Math.round(60_000 / bpm);
  const Ctor =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);

  let ctx: AudioContext | null = null;
  try {
    if (Ctor) {
      ctx = new Ctor();
      if (ctx.state === "suspended") await ctx.resume().catch(() => {});
      const base = ctx.currentTime + 0.06;
      for (let index = 0; index < beats; index += 1) {
        const at = base + (index * beatMs) / 1000;
        const accent = index === 0;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = accent ? 1318.5 : 880;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, at + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(at);
        osc.stop(at + 0.14);
      }
    }
  } catch {
    /* the visual count still runs without a click */
  }

  const timers: number[] = [];
  for (let index = 0; index < beats; index += 1) {
    timers.push(window.setTimeout(() => onBeat?.(beats - index), index * beatMs));
  }

  const finished = await new Promise<boolean>((resolve) => {
    const done = window.setTimeout(() => resolve(true), beats * beatMs);
    if (!signal) return;
    const onAbort = () => {
      window.clearTimeout(done);
      resolve(false);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });

  for (const timer of timers) window.clearTimeout(timer);
  onBeat?.(0);
  if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
  return finished && !signal?.aborted;
}
