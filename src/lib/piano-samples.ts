/**
 * The sampled grand (founder, 2026-12-07).
 *
 * One real piano is sampled rather than one oscillator per note: FluidR3's acoustic grand, served from jsDelivr as
 * small per-note MP3s (~25 KB each). Every third semitone is downloaded, decoded and cached, so a note between two
 * samples is the nearer one played a little faster or slower — a normal sampler, not a synthetic stand-in. The load runs
 * in the background and never blocks the first note: until a sample is ready (or if the CDN cannot be reached at all)
 * `piano-audio` plays its physical-model voice, so the piano always sounds.
 */
const CDN_BASE =
  "https://cdn.jsdelivr.net/gh/gleitz/midi-js-soundfonts@gh-pages/FluidR3_GM/acoustic_grand_piano-mp3";

/** One sample every three semitones across the 88 keys, which keeps the download around 900 KB. */
export const SAMPLE_STEP = 3;
export const SAMPLE_FIRST_MIDI = 21;
export const SAMPLE_LAST_MIDI = 108;

// The soundfont files name a black key by its flat ("Db1", "Gb4"), not its sharp — asking for "Cs4" is a 404.
const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

export function noteName(midi: number): string {
  const name = NAMES[((midi % 12) + 12) % 12]!;
  return `${name}${Math.floor(midi / 12) - 1}`;
}

/** The sampled note a key is played from, and how fast its sample has to run to reach the key. */
export function sampleFor(midi: number): { midi: number; rate: number } {
  const first = SAMPLE_FIRST_MIDI;
  const steps = Math.max(0, Math.round((midi - first) / SAMPLE_STEP));
  const sampleMidi = first + steps * SAMPLE_STEP;
  return { midi: sampleMidi, rate: 2 ** ((midi - sampleMidi) / 12) };
}

export function sampleUrls(): string[] {
  const urls: string[] = [];
  for (let midi = SAMPLE_FIRST_MIDI; midi <= SAMPLE_LAST_MIDI; midi += SAMPLE_STEP) {
    urls.push(`${CDN_BASE}/${noteName(midi)}.mp3`);
  }
  return urls;
}

const cache = new Map<number, AudioBuffer>();
const inFlight = new Map<number, Promise<AudioBuffer | null>>();

export function hasSample(midi: number): boolean {
  return cache.has(sampleFor(midi).midi);
}

export function sampleCount(): number {
  return cache.size;
}

/** The decoded buffer for the sample nearest a key, or undefined while it is still on its way. */
export function cachedSample(midi: number): AudioBuffer | undefined {
  return cache.get(sampleFor(midi).midi);
}

/** Decodes one sample; a failure is remembered as "no sample", never retried in a tight loop. */
export function loadSample(ctx: BaseAudioContext, midi: number): Promise<AudioBuffer | null> {
  const { midi: sampled } = sampleFor(midi);
  const ready = cache.get(sampled);
  if (ready) return Promise.resolve(ready);
  const pending = inFlight.get(sampled);
  if (pending) return pending;

  const next = fetch(`${CDN_BASE}/${noteName(sampled)}.mp3`, { mode: "cors" })
    .then((response) => {
      if (!response.ok) throw new Error("sample missing");
      return response.arrayBuffer();
    })
    .then((bytes) => ctx.decodeAudioData(bytes))
    .then((buffer) => {
      cache.set(sampled, buffer);
      return buffer;
    })
    .catch(() => null)
    .finally(() => inFlight.delete(sampled));
  inFlight.set(sampled, next);
  return next;
}

/**
 * Warms the cache quietly: every third semitone, a few at a time, stopping when the page goes away or the player closes.
 * Returns a promise that resolves when the whole set is done or abandoned — callers never wait on it to play a note.
 */
export function preloadPianoSamples(
  ctx: BaseAudioContext,
  { onReady, signal }: { onReady?: (loaded: number) => void; signal?: AbortSignal } = {},
): Promise<number> {
  const targets: number[] = [];
  for (let midi = SAMPLE_FIRST_MIDI; midi <= SAMPLE_LAST_MIDI; midi += SAMPLE_STEP)
    targets.push(midi);

  let cursor = 0;
  let loaded = 0;
  const worker = async () => {
    while (cursor < targets.length) {
      if (signal?.aborted) return;
      const midi = targets[cursor]!;
      cursor += 1;
      if (cache.has(sampleFor(midi).midi)) {
        loaded += 1;
        continue;
      }
      const buffer = await loadSample(ctx, midi);
      if (buffer) loaded += 1;
    }
  };

  return Promise.all([worker(), worker(), worker(), worker()]).then(() => {
    onReady?.(loaded);
    return loaded;
  });
}
