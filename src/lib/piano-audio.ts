import type { PianoNote } from "./journal";

/**
 * A shared, small grand-piano voice for the journal (founder, 2026-12-07).
 *
 * The Reference Piano, a demo's piano bed and a bounced piano loop all need the same struck-string sound, so the
 * synthesis lives here once: partials for the string, a lowpass for its brightness, a compressor and a short generated
 * room. `stream()` taps the same signal into a MediaStream, which is how a played loop becomes a stem.
 */
type Voice = { gain: GainNode; filter: BiquadFilterNode; oscillators: OscillatorNode[] };

export type PianoPlayer = {
  ctx: AudioContext;
  noteOn: (midi: number) => void;
  noteOff: (midi: number) => void;
  /** Plays a whole idea at once; returns how long it lasts, in milliseconds. */
  playIdea: (notes: PianoNote[]) => number;
  /** The player's own output as a stream, for recording it into a stem. */
  stream: () => MediaStream;
  stopAll: () => void;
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

const MAX_VOICES = 16;

function frequencyOf(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function reverbImpulse(ctx: BaseAudioContext, seconds = 1.7): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.6;
    }
  }
  return buffer;
}

/**
 * The same piano voice, rendered to a buffer instead of played live (founder, 2026-12-07). The demo's bed is a looped
 * idea, and a loop has to be an AudioBuffer to sit in the same mix as a beat and the vocal stems — for the live transport
 * and for the offline Export Full Demo render, which cannot run a setTimeout clock.
 */
export async function renderPianoIdea(
  notes: PianoNote[],
  { sampleRate = 48000, tailSec = 1.6 }: { sampleRate?: number; tailSec?: number } = {},
): Promise<AudioBuffer | null> {
  if (!notes.length || typeof OfflineAudioContext === "undefined") return null;
  const length = notes.reduce((end, note) => Math.max(end, note.at + note.dur), 0);
  if (length <= 0) return null;
  const seconds = (length + tailSec * 1000) / 1000;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);

  const master = ctx.createGain();
  master.gain.value = 0.24;
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -18;
  glue.knee.value = 22;
  glue.ratio.value = 3;
  glue.attack.value = 0.004;
  glue.release.value = 0.3;
  const reverb = ctx.createConvolver();
  reverb.buffer = reverbImpulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.2;
  master.connect(glue);
  glue.connect(ctx.destination);
  glue.connect(reverb);
  reverb.connect(wet);
  wet.connect(ctx.destination);

  for (const note of notes) {
    const at = note.at / 1000;
    const frequency = frequencyOf(note.midi);
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = Math.min(12000, 1500 + frequency * 4.5);
    filter.Q.value = 0.5;
    gain.connect(filter);
    filter.connect(master);

    for (const partial of PARTIALS) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = frequency * partial.ratio;
      osc.detune.value = partial.detune;
      const partialGain = ctx.createGain();
      partialGain.gain.value = partial.gain;
      osc.connect(partialGain);
      partialGain.connect(gain);
      osc.start(at);
      osc.stop(Math.min(seconds, at + note.dur / 1000 + 1.2));
    }

    const tail = Math.max(1.7, 5.4 - (note.midi - 21) / 26);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.5, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.16, at + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + tail);
  }

  return ctx.startRendering();
}

export function createPianoPlayer(): PianoPlayer | null {
  if (typeof window === "undefined") return null;
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!ctor) return null;

  const ctx = new ctor();
  const master = ctx.createGain();
  master.gain.value = 0.24;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 22;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.3;

  const reverb = ctx.createConvolver();
  reverb.buffer = reverbImpulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.2;

  master.connect(compressor);
  compressor.connect(ctx.destination);
  compressor.connect(reverb);
  reverb.connect(wet);
  wet.connect(ctx.destination);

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

  const noteOff = (midi: number) => {
    const voice = voices.get(midi);
    if (!voice) return;
    voices.delete(midi);
    const now = ctx.currentTime;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(voice.gain.gain.value, 0.0001), now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    } catch {
      /* closing context */
    }
    for (const osc of voice.oscillators) {
      try {
        osc.stop(now + 0.5);
      } catch {
        /* already stopped */
      }
    }
    schedule(() => {
      for (const osc of voice.oscillators) osc.disconnect();
      voice.filter.disconnect();
      voice.gain.disconnect();
    }, 600);
  };

  const noteOn = (midi: number) => {
    if (ctx.state === "suspended") void ctx.resume();
    noteOff(midi);
    if (voices.size >= MAX_VOICES) {
      const oldest = voices.keys().next().value;
      if (typeof oldest === "number") noteOff(oldest);
    }

    const now = ctx.currentTime;
    const frequency = frequencyOf(midi);
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = Math.min(12000, 1500 + frequency * 4.5);
    filter.Q.value = 0.5;
    gain.connect(filter);
    filter.connect(master);

    const oscillators: OscillatorNode[] = [];
    for (const partial of PARTIALS) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = frequency * partial.ratio;
      osc.detune.value = partial.detune;
      const partialGain = ctx.createGain();
      partialGain.gain.value = partial.gain;
      osc.connect(partialGain);
      partialGain.connect(gain);
      osc.start(now);
      osc.onended = () => {
        partialGain.disconnect();
        osc.disconnect();
      };
      oscillators.push(osc);
    }

    const tail = Math.max(1.7, 5.4 - (midi - 21) / 26);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.5, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tail);

    voices.set(midi, { gain, filter, oscillators });
  };

  const playIdea = (notes: PianoNote[]) => {
    if (!notes.length) return 0;
    for (const note of notes) {
      schedule(() => noteOn(note.midi), note.at);
      schedule(() => noteOff(note.midi), note.at + note.dur);
    }
    return notes.reduce((end, note) => Math.max(end, note.at + note.dur), 0);
  };

  const stopAll = () => {
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    for (const midi of [...voices.keys()]) noteOff(midi);
  };

  return {
    ctx,
    noteOn,
    noteOff,
    playIdea,
    stream: () => {
      const destination = ctx.createMediaStreamDestination();
      compressor.connect(destination);
      return destination.stream;
    },
    stopAll,
    close: () => {
      stopAll();
      for (const node of [master, compressor, reverb, wet]) node.disconnect();
      void ctx.close().catch(() => {});
    },
  };
}
