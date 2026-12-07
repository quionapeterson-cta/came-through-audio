/**
 * The piano's studio tones (founder, 2026-12-07).
 *
 * One list drives the pill selector, the live chain, the offline render and what is saved with an idea, so a loop always
 * comes back with the tone the writer chose. The numbers are the studio's, not a taste of the moment: a preset changes
 * the EQ, the filter, the width and the reverb depth, and every preset ends in the same gentle glue compressor.
 */

export type PianoTone = "steinway" | "felt" | "dark" | "bright";

export const PIANO_TONES: readonly { id: PianoTone; label: string; hint: string }[] = [
  {
    id: "steinway",
    label: "Steinway Grand",
    hint: "Balanced 9-foot concert grand, concert-hall room",
  },
  { id: "felt", label: "Warm Felt / Soul", hint: "Soft hammers, intimate room — R&B and neo-soul" },
  { id: "dark", label: "Dark Trap / Melodic", hint: "Dark keys, sub weight, deep hall tail" },
  { id: "bright", label: "Bright Pop / Gospel", hint: "Crisp and upfront, cut above an 808" },
];

export const DEFAULT_PIANO_TONE: PianoTone = "steinway";

export type ToneSettings = {
  lowShelfHz: number;
  lowShelfGainDb: number;
  highShelfHz: number;
  highShelfGainDb: number;
  highpassHz: number;
  lowpassHz: number;
  /** The stereo chorus of the dark preset, in milliseconds; 0 leaves the signal alone. */
  chorusMs: number;
  reverbSeconds: number;
  reverbWet: number;
};

export const TONE_SETTINGS: Record<PianoTone, ToneSettings> = {
  steinway: {
    lowShelfHz: 180,
    lowShelfGainDb: 2,
    highShelfHz: 7000,
    highShelfGainDb: 0,
    highpassHz: 25,
    lowpassHz: 17000,
    chorusMs: 0,
    reverbSeconds: 1.6,
    reverbWet: 0.15,
  },
  felt: {
    lowShelfHz: 220,
    lowShelfGainDb: 3,
    highShelfHz: 3200,
    highShelfGainDb: 0,
    highpassHz: 45,
    lowpassHz: 2800,
    chorusMs: 0,
    reverbSeconds: 1.1,
    reverbWet: 0.18,
  },
  dark: {
    lowShelfHz: 140,
    lowShelfGainDb: 3.5,
    highShelfHz: 3000,
    highShelfGainDb: 0,
    highpassHz: 30,
    lowpassHz: 3500,
    chorusMs: 14,
    reverbSeconds: 2.4,
    reverbWet: 0.24,
  },
  bright: {
    lowShelfHz: 160,
    lowShelfGainDb: 0,
    highShelfHz: 4500,
    highShelfGainDb: 3,
    highpassHz: 90,
    lowpassHz: 18000,
    chorusMs: 0,
    reverbSeconds: 0.9,
    reverbWet: 0.12,
  },
};

/** The glue the founder asked for: chords sit together instead of clipping the demo. */
export const GLUE_SETTINGS = {
  threshold: -16,
  knee: 10,
  ratio: 2.5,
  attack: 0.015,
  release: 0.2,
} as const;

export function normalizePianoTone(value: unknown): PianoTone {
  return value === "felt" || value === "dark" || value === "bright" || value === "steinway"
    ? value
    : DEFAULT_PIANO_TONE;
}

export function toneLabel(tone: PianoTone): string {
  return PIANO_TONES.find((preset) => preset.id === tone)?.label ?? PIANO_TONES[0]!.label;
}

/**
 * Pianist perspective: the bass sits a little left and the treble a little right, the way the player hears a nine-foot
 * grand. The curve is gentle, so a chord still reads as one instrument rather than two.
 */
export function panForMidi(midi: number): number {
  // A0 reaches the full quarter left, the top octave the full quarter right, and middle C sits centred.
  const position = ((midi - 60) / 39) * 0.25;
  return Math.max(-0.25, Math.min(0.25, position));
}

export type ToneChain = {
  input: AudioNode;
  glue: DynamicsCompressorNode;
  /** Rebuilds the EQ, room and width in place when the writer picks another tone. */
  setTone: (tone: PianoTone) => void;
  disconnect: () => void;
};

function reverbImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      // A slightly longer, softer tail than a plain noise burst: a hall, not a room.
      data[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 3;
    }
  }
  return buffer;
}

/**
 * The tone chain every piano note passes through. The preset's nodes are rebuilt when the pill changes, which is cheap
 * and keeps one place that knows what "Warm Felt" means.
 */
export function buildToneChain(ctx: BaseAudioContext, tone: PianoTone): ToneChain {
  const input = ctx.createGain();
  input.gain.value = 1;

  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = GLUE_SETTINGS.threshold;
  glue.knee.value = GLUE_SETTINGS.knee;
  glue.ratio.value = GLUE_SETTINGS.ratio;
  glue.attack.value = GLUE_SETTINGS.attack;
  glue.release.value = GLUE_SETTINGS.release;

  let stage: AudioNode[] = [];

  const build = (next: PianoTone) => {
    try {
      input.disconnect();
    } catch {
      /* nothing connected yet */
    }
    for (const node of stage) {
      try {
        node.disconnect();
      } catch {
        /* already torn down */
      }
    }
    stage = [];
    const settings = TONE_SETTINGS[next];

    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = settings.highpassHz;

    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = settings.lowShelfHz;
    lowShelf.gain.value = settings.lowShelfGainDb;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = settings.lowpassHz;
    lowpass.Q.value = 0.6;

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = "highshelf";
    highShelf.frequency.value = settings.highShelfHz;
    highShelf.gain.value = settings.highShelfGainDb;

    highpass.connect(lowShelf);
    lowShelf.connect(lowpass);
    lowpass.connect(highShelf);

    let tail: AudioNode = highShelf;
    stage.push(highpass, lowShelf, lowpass, highShelf);

    if (settings.chorusMs > 0) {
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);
      const left = ctx.createDelay(0.1);
      const right = ctx.createDelay(0.1);
      const feedback = ctx.createGain();
      feedback.gain.value = 0.12;
      const width = ctx.createGain();
      width.gain.value = 0.5;
      left.delayTime.value = settings.chorusMs / 1000;
      right.delayTime.value = (settings.chorusMs * 1.4) / 1000;
      highShelf.connect(splitter);
      splitter.connect(left, 0);
      splitter.connect(right, 1);
      left.connect(feedback);
      feedback.connect(right);
      left.connect(merger, 0, 0);
      right.connect(merger, 0, 1);
      merger.connect(width);
      tail = width;
      stage.push(splitter, merger, left, right, feedback, width);
    }

    const room = ctx.createConvolver();
    room.buffer = reverbImpulse(ctx, settings.reverbSeconds);
    const wet = ctx.createGain();
    wet.gain.value = settings.reverbWet;

    tail.connect(glue);
    tail.connect(room);
    room.connect(wet);
    wet.connect(glue);
    input.connect(highpass);
    stage.push(room, wet);
  };

  build(tone);
  glue.connect(ctx.destination);

  return {
    input,
    glue,
    setTone: (next) => build(next),
    disconnect: () => {
      for (const node of stage) {
        try {
          node.disconnect();
        } catch {
          /* already torn down */
        }
      }
      try {
        input.disconnect();
        glue.disconnect();
      } catch {
        /* already torn down */
      }
    },
  };
}
