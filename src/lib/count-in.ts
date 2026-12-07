/**
 * A count-in for every recording tool (founder, 2026-12-07).
 *
 * The piano idea recorder, the voice memos and the demo's stems all capture the first note a member plays, so each one
 * offers four clicks (or two) before the take begins. The clicks are synthesized here, once, and the choice is a small
 * remembered preference (`cta.countIn`), never a new setting screen. The visual count rides on the same clock, so a
 * browser that blocks the click audio still shows the beats.
 *
 * `startCountIn` must be called synchronously inside the tap that starts the take: Safari and iOS only let an
 * AudioContext start from a user gesture, and a context created after an `await` (the microphone permission, say) stays
 * suspended, so the clicks are silent. The promise it returns can be awaited as late as the caller likes.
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
};

/** A running count-in: await `finished` (true = start the take), or `cancel` it. */
export type CountInRun = {
  finished: Promise<boolean>;
  cancel: () => void;
};

/**
 * Starts the count-in immediately, in the current tap. Returns at once; the caller awaits `finished` whenever it is
 * ready, so a microphone permission prompt in between never costs the clicks.
 */
export function startCountIn(
  beats: CountInChoice,
  { onBeat, bpm = COUNT_IN_BPM }: CountInOptions = {},
): CountInRun {
  if (beats <= 0) return { finished: Promise.resolve(true), cancel: () => {} };

  const beatMs = Math.round(60_000 / bpm);
  let ctx: AudioContext | null = null;
  const Ctor =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);

  try {
    if (Ctor) {
      ctx = new Ctor();
      // Called from the tap, never after an await: this is what makes the clicks audible in Safari and on iOS.
      void ctx.resume().catch(() => {});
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
    ctx = null;
  }

  const timers: number[] = [];
  let settled = false;
  let resolveFinished: (start: boolean) => void = () => {};

  const close = () => {
    for (const timer of timers) window.clearTimeout(timer);
    timers.length = 0;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
    ctx = null;
  };

  const finish = (start: boolean) => {
    if (settled) return;
    settled = true;
    close();
    onBeat?.(0);
    resolveFinished(start);
  };

  const finished = new Promise<boolean>((resolve) => {
    resolveFinished = resolve;
    for (let index = 0; index < beats; index += 1) {
      timers.push(window.setTimeout(() => onBeat?.(beats - index), index * beatMs));
    }
    timers.push(window.setTimeout(() => finish(true), beats * beatMs));
  });

  return { finished, cancel: () => finish(false) };
}

/** Convenience wrapper for a caller that can await: true when the take should start. */
export async function playCountIn(
  beats: CountInChoice,
  options: CountInOptions & { signal?: AbortSignal } = {},
): Promise<boolean> {
  if (beats <= 0) return true;
  if (options.signal?.aborted) return false;
  const run = startCountIn(beats, options);
  const onAbort = () => run.cancel();
  options.signal?.addEventListener("abort", onAbort, { once: true });
  const start = await run.finished;
  options.signal?.removeEventListener("abort", onAbort);
  return start && !options.signal?.aborted;
}
