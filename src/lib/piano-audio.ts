import type { PianoNote } from "./journal";
import {
  DEFAULT_PIANO_TONE,
  buildToneChain,
  panForMidi,
  type PianoTone,
  type ToneChain,
} from "./piano-tone";
import { cachedSample, loadSample, preloadPianoSamples, sampleFor } from "./piano-samples";

/**
 * The journal's grand piano (founder, 2026-12-07).
 *
 * The Reference Piano, a demo's piano bed and the offline render all play the same instrument: a real sampled acoustic
 * grand (`piano-samples.ts`) through a studio tone chain (`piano-tone.ts`), with a physical-model voice underneath for
 * the moment before the samples land or when the CDN is unreachable. Notes are panned from the player's seat — bass a
 * little left, treble a little right — and released with a damper tail rather than cut off.
 *
 * The scheduler is unchanged on purpose: `playIdea` still fires a note and its release at the idea's own millisecond
 * offsets, so tempo, sequencing and every saved loop play exactly as they did.
 */

type Voice = {
  gain: GainNode;
  stop: (at: number) => void;
  disconnect: () => void;
};

export type PianoPlayer = {
  ctx: AudioContext;
  noteOn: (midi: number, velocity?: number) => void;
  noteOff: (midi: number) => void;
  /** Plays a whole idea at once; returns how long it lasts, in milliseconds. */
  playIdea: (notes: PianoNote[]) => number;
  /** The player's own output as a stream, for recording it into a stem. */
  stream: () => MediaStream;
  stopAll: () => void;
  setTone: (tone: PianoTone) => void;
  /** Resolves with the number of samples cached; never awaited before the first note. */
  loaded: Promise<number>;
  close: () => void;
};

const PARTIALS = [
  { ratio: 1, gain: 0.55, detune: 0 },
  { ratio: 2.003, gain: 0.3, detune: 2 },
  { ratio: 3.002, gain: 0.15, detune: -3 },
  { ratio: 4.01, gain: 0.085, detune: 3 },
  { ratio: 5.02, gain: 0.045, detune: -4 },
  { ratio: 6.03, gain: 0.025, detune: 4 },
  { ratio: 0.5, gain: 0.09, detune: 0 },
] as const;

const MAX_VOICES = 18;
/** A damper release: long enough to sound like a piano, short enough that the next chord is clean. */
export const DAMPER_RELEASE_SEC = 0.42;

function frequencyOf(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** How long a physically-modelled note rings: bass strings sing far longer than the top octave. */
function modelTail(midi: number): number {
  return Math.max(1.6, 6.4 - (midi - 21) / 22);
}

/** Lower keys are struck harder and settle slower; the top octave is lighter, which is how a grand behaves. */
export function velocityFor(midi: number, given?: number): number {
  if (typeof given === "number" && Number.isFinite(given))
    return Math.min(1, Math.max(0.05, given));
  return Math.min(0.95, Math.max(0.55, 0.92 - (midi - 21) / 260));
}

type VoiceOptions = {
  at: number;
  /** A fixed length, for an offline render; live voices are released by `noteOff`. */
  dur?: number;
  velocity: number;
  destination: AudioNode;
};

/** The physical-model voice: layered harmonics plus a short hammer thump, used when no sample is ready. */
function modelVoice(
  ctx: BaseAudioContext,
  midi: number,
  { at, dur, velocity, destination }: VoiceOptions,
): Voice {
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = Math.min(12000, 1500 + frequencyOf(midi) * 4.5);
  filter.Q.value = 0.5;
  const pan = ctx.createStereoPanner();
  pan.pan.value = panForMidi(midi);
  gain.connect(filter);
  filter.connect(pan);
  pan.connect(destination);

  const frequency = frequencyOf(midi);
  const oscillators: OscillatorNode[] = [];
  for (const partial of PARTIALS) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = frequency * partial.ratio;
    osc.detune.value = partial.detune;
    const partialGain = ctx.createGain();
    partialGain.gain.value = partial.gain * (0.6 + velocity * 0.6);
    osc.connect(partialGain);
    partialGain.connect(gain);
    osc.start(at);
    oscillators.push(osc);
  }

  // The hammer: a very short filtered noise burst, so the note has an attack instead of fading in.
  const noiseLength = Math.max(1, Math.floor(ctx.sampleRate * 0.02));
  const noise = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
  const channel = noise.getChannelData(0);
  for (let index = 0; index < noiseLength; index += 1) {
    channel[index] = (Math.random() * 2 - 1) * (1 - index / noiseLength) ** 3;
  }
  const thump = ctx.createBufferSource();
  thump.buffer = noise;
  const thumpBand = ctx.createBiquadFilter();
  thumpBand.type = "bandpass";
  thumpBand.frequency.value = Math.min(4200, 900 + frequency * 1.4);
  thumpBand.Q.value = 0.9;
  const thumpGain = ctx.createGain();
  thumpGain.gain.value = 0.16 * velocity;
  thump.connect(thumpBand);
  thumpBand.connect(thumpGain);
  thumpGain.connect(gain);
  thump.start(at);
  thump.stop(at + 0.06);

  const tail = modelTail(midi);
  const peak = 0.42 * velocity;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(peak * 0.3, at + 0.55);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + tail);

  const release = (when: number) => {
    try {
      gain.gain.cancelScheduledValues(when);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), when);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + DAMPER_RELEASE_SEC);
    } catch {
      /* closing context */
    }
    for (const osc of oscillators) {
      try {
        osc.stop(when + DAMPER_RELEASE_SEC + 0.05);
      } catch {
        /* already stopped */
      }
    }
    try {
      thump.stop(when + DAMPER_RELEASE_SEC + 0.05);
    } catch {
      /* already stopped */
    }
  };

  if (dur !== undefined) release(at + dur);

  return {
    gain,
    stop: release,
    disconnect: () => {
      for (const osc of oscillators) osc.disconnect();
      thump.disconnect();
      thumpBand.disconnect();
      thumpGain.disconnect();
      filter.disconnect();
      pan.disconnect();
      gain.disconnect();
    },
  };
}

/** The sampled voice: the nearest real piano note, pitched to the key, released with the damper. */
function sampledVoice(
  ctx: BaseAudioContext,
  midi: number,
  buffer: AudioBuffer,
  { at, dur, velocity, destination }: VoiceOptions,
): Voice {
  const { rate } = sampleFor(midi);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;

  const gain = ctx.createGain();
  const pan = ctx.createStereoPanner();
  pan.pan.value = panForMidi(midi);

  // A sampled piano already decays; the envelope only shapes the attack and keeps velocity expressive.
  const peak = Math.min(1.2, 0.35 + velocity * 0.75);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.008);

  source.connect(gain);
  gain.connect(pan);
  pan.connect(destination);

  const naturalEnd = at + buffer.duration / rate;
  source.start(at);

  const release = (when: number) => {
    try {
      gain.gain.cancelScheduledValues(when);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), when);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + DAMPER_RELEASE_SEC);
    } catch {
      /* closing context */
    }
    try {
      source.stop(Math.min(naturalEnd, when + DAMPER_RELEASE_SEC + 0.05));
    } catch {
      /* already stopped */
    }
  };

  if (dur !== undefined) release(at + dur);

  return {
    gain,
    stop: release,
    disconnect: () => {
      source.disconnect();
      gain.disconnect();
      pan.disconnect();
    },
  };
}

function voiceFor(ctx: BaseAudioContext, midi: number, options: VoiceOptions): Voice {
  const buffer = cachedSample(midi);
  return buffer ? sampledVoice(ctx, midi, buffer, options) : modelVoice(ctx, midi, options);
}

export function createPianoPlayer(tone: PianoTone = DEFAULT_PIANO_TONE): PianoPlayer | null {
  if (typeof window === "undefined") return null;
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!ctor) return null;

  const ctx = new ctor();
  const chain: ToneChain = buildToneChain(ctx, tone);
  // The chain's glue is the player's output, so the same signal feeds the speakers and a recorded stream.
  const master = ctx.createGain();
  master.gain.value = 0.9;
  chain.glue.disconnect();
  chain.glue.connect(master);
  master.connect(ctx.destination);

  const voices = new Map<number, Voice>();
  const timers = new Set<number>();

  const schedule = (run: () => void, delay: number) => {
    const id = window.setTimeout(
      () => {
        timers.delete(id);
        run();
      },
      Math.max(0, delay),
    );
    timers.add(id);
    return id;
  };

  const silence = (midi: number) => {
    const voice = voices.get(midi);
    if (!voice) return;
    voices.delete(midi);
    voice.stop(ctx.currentTime);
    const dying = voice;
    schedule(() => dying.disconnect(), 900);
  };

  const noteOn = (midi: number, velocity?: number) => {
    if (ctx.state === "suspended") void ctx.resume();
    silence(midi);
    if (voices.size >= MAX_VOICES) {
      const oldest = voices.keys().next().value;
      if (typeof oldest === "number") silence(oldest);
    }
    const voice = voiceFor(ctx, midi, {
      at: ctx.currentTime,
      velocity: velocityFor(midi, velocity),
      destination: chain.input,
    });
    voices.set(midi, voice);
    // Load this note's sample in the background: the first press may use the model voice, the next is sampled.
    void loadSample(ctx, midi);
  };

  const stopAll = () => {
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    for (const midi of [...voices.keys()]) silence(midi);
  };

  const loaded = preloadPianoSamples(ctx).catch(() => 0);

  return {
    ctx,
    noteOn,
    noteOff: silence,
    playIdea: (notes: PianoNote[]) => {
      if (!notes.length) return 0;
      for (const note of notes) {
        schedule(() => noteOn(note.midi), note.at);
        schedule(() => silence(note.midi), note.at + note.dur);
      }
      return notes.reduce((end, note) => Math.max(end, note.at + note.dur), 0);
    },
    stream: () => {
      const destination = ctx.createMediaStreamDestination();
      master.connect(destination);
      return destination.stream;
    },
    stopAll,
    setTone: (next) => chain.setTone(next),
    loaded,
    close: () => {
      stopAll();
      chain.disconnect();
      master.disconnect();
      void ctx.close().catch(() => {});
    },
  };
}

/**
 * The same instrument, rendered offline for the demo's bed and its export. Samples already in the cache are used; if the
 * CDN never answered, the model voice renders instead, so a bed always has audio.
 */
export async function renderPianoIdea(
  notes: PianoNote[],
  {
    tone = DEFAULT_PIANO_TONE,
    sampleRate = 48000,
    tailSec = 1.6,
  }: { tone?: PianoTone | undefined; sampleRate?: number; tailSec?: number } = {},
): Promise<AudioBuffer | null> {
  if (!notes.length || typeof OfflineAudioContext === "undefined") return null;
  const length = notes.reduce((end, note) => Math.max(end, note.at + note.dur), 0);
  if (length <= 0) return null;
  const seconds = (length + tailSec * 1000) / 1000;
  // Give the samples the notes need a moment to arrive, so a bed rendered right after the page opens still uses them.
  await withTimeout(loadNotesSamples(notes), 2500);
  const audio = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const offlineChain = buildToneChain(audio, tone);
  offlineChain.glue.disconnect();
  const offlineMaster = audio.createGain();
  offlineMaster.gain.value = 0.9;
  offlineChain.glue.connect(offlineMaster);
  offlineMaster.connect(audio.destination);

  for (const note of notes) {
    voiceFor(audio, note.midi, {
      at: note.at / 1000,
      dur: note.dur / 1000,
      velocity: velocityFor(note.midi),
      destination: offlineChain.input,
    });
  }
  return audio.startRendering();
}

/** Fetches only the samples the notes need, through a scratch context, before the offline render is built. */
async function loadNotesSamples(notes: PianoNote[]): Promise<number> {
  if (typeof window === "undefined") return 0;
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!ctor) return 0;
  const ctx = new ctor();
  try {
    let loaded = 0;
    for (const midi of new Set(notes.map((note) => sampleFor(note.midi).midi))) {
      if (await loadSample(ctx, midi)) loaded += 1;
    }
    return loaded;
  } finally {
    void ctx.close().catch(() => {});
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

export { DEFAULT_PIANO_TONE };
