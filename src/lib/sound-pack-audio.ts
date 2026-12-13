import { DEMO_FADE_SECONDS, DEMO_SECONDS, type PackVoice, type SoundPack } from "./sound-packs";

/**
 * The Sound Pack demo engine (founder, 2026-12-13): fifteen seconds of a class-A studio sketch, made with the Web Audio
 * API and no sample files, so every pack plays its own example with nothing to download.
 *
 * Chord packs play wide electric-piano voicings — two detuned layers through a chorus, a lowpass tamed above 4 kHz, a
 * generated hall reverb and a tempo-locked delay, all glued by a bus compressor with a soft limiter on the master. Drum
 * packs play a full arrangement — a pitch-swept kick, a two-layer snare, rolling hats, syncopated bounce percussion and a
 * gliding sub 808 — shaped so the transients knock and the bus stays at the ceiling. A master fade closes every take.
 */

type Ctx = AudioContext;

export type DemoHandle = {
  /** Silences the take at once. */
  stop: () => void;
  /** How far the take has got, in seconds, for the 0:00 / 0:15 timer. */
  elapsed: () => number;
  ended: Promise<void>;
};

const MASTER_AT = 0.82;

/** One generated hall: a decaying stereo noise tail, made once per context. */
function hallImpulse(ctx: Ctx, seconds = 2.6): AudioBuffer {
  if (ctx.state !== "running") void ctx.resume();
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const decay = Math.pow(1 - i / length, 2.6);
      data[i] = (Math.random() * 2 - 1) * decay * (ch ? 0.92 : 1);
    }
  }
  return buffer;
}

function masterBus(ctx: Ctx, at: number) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(MASTER_AT, at);
  const fadeStart = at + DEMO_SECONDS - DEMO_FADE_SECONDS;
  master.gain.setValueAtTime(MASTER_AT, fadeStart);
  master.gain.linearRampToValueAtTime(0, at + DEMO_SECONDS);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 10;
  comp.ratio.value = 3;
  comp.attack.value = 0.004;
  comp.release.value = 0.18;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -3;
  limit.knee.value = 0;
  limit.ratio.value = 20;
  limit.attack.value = 0.001;
  limit.release.value = 0.08;

  const verb = ctx.createConvolver();
  verb.buffer = hallImpulse(ctx);
  const verbReturn = ctx.createGain();
  verbReturn.gain.value = 0.32;
  verb.connect(verbReturn).connect(comp);
  comp.connect(limit).connect(master).connect(ctx.destination);
  return { dry: comp, reverb: verb };
}

// The chord language: minor ninth and eleventh voicings, the way an R&B piano sits — a low root, a stacked third, and
// open upper extensions an octave up.
const MINOR_PROGRESSIONS = [
  [0, 5, 3, 10],
  [0, 8, 5, 3],
  [0, 3, 10, 8],
  [2, 10, 5, 0],
];
const MAJOR_PROGRESSIONS = [
  [0, 7, 5, 9],
  [5, 0, 7, 9],
  [0, 5, 9, 7],
  [9, 5, 7, 0],
];

function voicing(root: number, degree: number, minor: boolean): number[] {
  const base = root + degree;
  const third = minor ? 3 : 4;
  return [
    base - 12,
    base + 7,
    base + 10,
    base + 12 + third,
    base + 17,
    base + 21,
  ];
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function epNote(ctx: Ctx, out: AudioNode, freq: number, at: number, duration: number, gain: number, narrow: boolean) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(gain, at + 0.012);
  env.gain.exponentialRampToValueAtTime(gain * 0.28, at + Math.min(0.45, duration));
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration + 0.5);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = narrow ? 2400 : 4200;
  filter.Q.value = 0.6;
  const tine = ctx.createGain();
  tine.gain.value = 0.16;
  // The bell-like tine tap that makes an electric piano read as one.
  for (const [mult, level] of [[1, 0.55], [2, 0.18], [3.01, 0.08]] as const) {
    const osc = ctx.createOscillator();
    osc.type = mult === 1 ? "triangle" : "sine";
    osc.frequency.value = freq * mult;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g).connect(env);
    osc.start(at);
    osc.stop(at + duration + 0.6);
  }
  const bar = ctx.createOscillator();
  bar.type = "sine";
  bar.frequency.value = freq * 7.04;
  const barGain = ctx.createGain();
  barGain.gain.setValueAtTime(0.1, at);
  barGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
  bar.connect(barGain).connect(tine).connect(env);
  bar.start(at);
  bar.stop(at + 0.2);
  env.connect(filter).connect(out);
}

function rhodesDemo(ctx: Ctx, pack: SoundPack, demoIndex: number, at: number): DemoHandle {
  const demo = pack.demos[demoIndex] ?? pack.demos[0]!;
  const { dry, reverb } = masterBus(ctx, at);
  const beat = 60 / demo.bpm;
  const bar = beat * 4;

  // The chorus-and-verb bus: two short modulated delays widen the piano, and a tempo-locked echo trails it.
  const wide = ctx.createGain();
  wide.gain.value = 0.5;
  const delayL = ctx.createDelay(0.1);
  delayL.delayTime.value = 0.013;
  const delayR = ctx.createDelay(0.1);
  delayR.delayTime.value = 0.019;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.23;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.0025;
  lfo.connect(lfoGain);
  const panL = ctx.createStereoPanner();
  panL.pan.value = -0.72;
  const panR = ctx.createStereoPanner();
  panR.pan.value = 0.72;
  lfoGain.connect(delayL.delayTime);
  lfoGain.connect(delayR.delayTime);
  wide.connect(delayL).connect(panL).connect(dry);
  wide.connect(delayR).connect(panR).connect(dry);
  lfo.start(at);
  lfo.stop(at + DEMO_SECONDS + 1);

  const echo = ctx.createDelay(1.5);
  echo.delayTime.value = beat * 0.75;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.28;
  const echoOut = ctx.createGain();
  echoOut.gain.value = 0.35;
  wide.connect(echo);
  echo.connect(feedback).connect(echo);
  echo.connect(echoOut).connect(dry);
  wide.connect(reverb);

  const progression = demo.mode === "minor" ? MINOR_PROGRESSIONS : MAJOR_PROGRESSIONS;
  const chords = progression[demoIndex % progression.length]!;
  const bassRoot = demo.root;
  let index = 0;
  for (let i = 0; ; i++) {
    const start = at + i * bar;
    if (start >= at + DEMO_SECONDS - 0.1) break;
    const degree = chords[i % chords.length]!;
    const notes = voicing(demo.root, degree, demo.mode === "minor");
    // The first chord is struck on the bar, then on the "and" of 2, like a late-night R&B sketch.
    const hits = [0, beat * 2.5];
    hits.forEach((offset, h) => {
      notes.forEach((midi, n) => {
        epNote(ctx, wide, hz(midi), start + offset + n * 0.008, bar * 0.9, h === 0 ? 0.1 : 0.07, n > 3);
      });
    });
    // A melodic top line above the progression.
    const melodic = notes[notes.length - 1]! + [12, 14, 17, 15][index++ % 4]!;
    epNote(ctx, wide, hz(melodic), start + beat * 1.5, beat * 0.9, 0.08, true);
    // The bass note: the chord's root two octaves under, held for the bar.
    const bass = hz(bassRoot + degree - 24);
    const b = ctx.createOscillator();
    b.type = "triangle";
    b.frequency.value = bass;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, start);
    bg.gain.linearRampToValueAtTime(0.16, start + 0.03);
    bg.gain.exponentialRampToValueAtTime(0.0001, start + bar * 0.95);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 420;
    b.connect(lp).connect(bg).connect(dry);
    b.start(start);
    b.stop(start + bar);
    // A soft kick and brushed snare keep the time under the keys.
    for (const hit of [0, beat * 2]) {
      kick(ctx, dry, start + hit, 0.32, 120, 52, 0.07);
    }
  }
  return handle(ctx, at);
}

function noiseBuffer(ctx: Ctx): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function noiseHit(ctx: Ctx, out: AudioNode, src: AudioBuffer, at: number, gain: number, type: BiquadFilterType, freq: number, q = 0.8, decay = 0.18) {
  const s = ctx.createBufferSource();
  s.buffer = src;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  s.connect(f).connect(g).connect(out);
  s.start(at);
  s.stop(at + decay + 0.05);
}

function kick(ctx: Ctx, out: AudioNode, at: number, gain: number, from: number, to: number, len = 0.35) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + len * 0.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  // A short click on the front so the kick reads even on a phone speaker.
  const click = ctx.createOscillator();
  click.type = "triangle";
  click.frequency.value = 1800;
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(gain * 0.35, at);
  cg.gain.exponentialRampToValueAtTime(0.0001, at + 0.012);
  osc.connect(g).connect(out);
  click.connect(cg).connect(out);
  osc.start(at);
  osc.stop(at + len + 0.05);
  click.start(at);
  click.stop(at + 0.03);
}

function sub808(ctx: Ctx, out: AudioNode, at: number, midi: number, duration: number, glideTo?: number) {
  const freq = hz(midi);
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq * 1.0, at);
  if (glideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(hz(glideTo), at + duration * 0.5);
  else osc.frequency.exponentialRampToValueAtTime(freq * 0.94, at + duration);
  const drive = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) {
    const x = (i / 1023) * 2 - 1;
    curve[i] = Math.tanh(x * 2.2) * 0.75;
  }
  drive.curve = curve;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(0.5, at + 0.006);
  g.gain.setValueAtTime(0.5, at + Math.max(0.05, duration - 0.08));
  g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(drive).connect(g).connect(out);
  osc.start(at);
  osc.stop(at + duration + 0.05);
}

function drumsDemo(ctx: Ctx, pack: SoundPack, demoIndex: number, at: number): DemoHandle {
  const demo = pack.demos[demoIndex] ?? pack.demos[0]!;
  const { dry, reverb } = masterBus(ctx, at);
  const noise = noiseBuffer(ctx);
  const eighth = 60 / demo.bpm / 2;
  const bar = eighth * 8;
  const root = demo.mode === "minor" ? demo.root + 12 + 3 : demo.root + 7;

  // Kick on 1 and the "and" of 3, with a bounce pickup; snare on 2 and 4 layered with a clap; hats every eighth with
  // sixteenth rolls at the end of each bar.
  const bars = Math.ceil((DEMO_SECONDS - 0.1) / bar);
  for (let b = 0; b < bars; b++) {
    const start = at + b * bar;
    [0, 3, 6, 10].forEach((step, i) => {
      const t = start + step * eighth;
      if (t < at + DEMO_SECONDS) kick(ctx, dry, t, 0.95, 150, i === 0 ? 46 : 52, 0.38);
    });
    [4, 12].forEach((step) => {
      const t = start + step * eighth;
      if (t < at + DEMO_SECONDS) {
        noiseHit(ctx, dry, noise, t, 0.42, "highpass", 1400, 0.7, 0.16);
        noiseHit(ctx, dry, noise, t + 0.006, 0.22, "bandpass", 2600, 1.2, 0.1);
      }
    });
    for (let step = 0; step < 16; step++) {
      const t = start + step * eighth * 0.5;
      if (t >= at + DEMO_SECONDS) break;
      const open = step % 4 === 2;
      noiseHit(ctx, dry, noise, t, open ? 0.15 : 0.1, "highpass", 7200, 0.9, open ? 0.11 : 0.045);
    }
    // Sixteenth-note hat roll on the last beat.
    for (let r = 0; r < 4; r++) {
      noiseHit(ctx, dry, noise, start + bar - eighth * 0.5 + r * eighth * 0.125, 0.07 + r * 0.02, "highpass", 9000, 1, 0.04);
    }
    // Syncopated bounce percussion: a rimshot on the off-beats and a shaker on the up.
    [2, 9, 13].forEach((step) => noiseHit(ctx, dry, noise, start + step * eighth, 0.14, "bandpass", 3400, 3, 0.09));
    // The 808 follows the kick, gliding down between notes.
    const notes = [root, root, root + 5, root + 3];
    [0, 3, 6, 10].forEach((step, i) => {
      const t = start + step * eighth;
      if (t >= at + DEMO_SECONDS) return;
      const next = notes[(i + 1) % notes.length]!;
      const len = Math.min(i === 3 ? eighth * 5 : eighth * 3, at + DEMO_SECONDS - t);
      sub808(ctx, dry, t, notes[i]!, len, i === 3 ? next - 2 : undefined);
    });
    // A shimmer of chords through the reverb so it is a record and not a loop.
    [0, 6].forEach((step) => {
      const t = start + step * eighth;
      if (t >= at + DEMO_SECONDS) return;
      [0, 3, 7, 10].forEach((d) => epNote(ctx, reverb, hz(root + d), t, eighth * 4, 0.05, true));
    });
  }
  return handle(ctx, at);
}

function handle(ctx: Ctx, at: number): DemoHandle {
  let stopped = false;
  let endedResolve: () => void = () => {};
  const ended = new Promise<void>((resolve) => {
    endedResolve = resolve;
  });
  // The take stops itself at 0:15, and the same timer resolves the handle, so a caller's timer and the engine agree.
  const stopTimer = window.setTimeout(() => {
    endedResolve();
    void ctx.close().catch(() => {});
  }, Math.max(0, (at + DEMO_SECONDS - ctx.currentTime) * 1000) + 60);
  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(stopTimer);
      endedResolve();
      void ctx.close().catch(() => {});
    },
    elapsed: () => Math.min(DEMO_SECONDS, Math.max(0, ctx.currentTime - at)),
    ended,
  };
}

/**
 * Plays one demo. The context is made inside the click, which is the only moment a browser lets audio start, and it is
 * closed when the take ends, so a card never keeps a silent engine running.
 */
export function playPackDemo(pack: SoundPack, demoIndex: number): DemoHandle {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctor();
  void ctx.resume();
  const at = ctx.currentTime + 0.06;
  const voice: PackVoice = pack.voice;
  return voice === "drums" ? drumsDemo(ctx, pack, demoIndex, at) : rhodesDemo(ctx, pack, demoIndex, at);
}
