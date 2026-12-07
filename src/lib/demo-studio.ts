/**
 * The demo room's studio chain (founder, 2026-12-07).
 *
 * A vocal take recorded with a browser's defaults arrives quiet and filtered, because `getUserMedia({ audio: true })`
 * turns on the call-processing chain (echo cancellation, noise suppression, automatic gain) meant for a video call.
 * This module builds the dry capture, the studio vocal chain, the per-stem mixer and the offline mixdown the Export
 * Full Demo button renders, so the browser, the live mix and the exported WAV use one set of numbers.
 *
 * The pure rules (clamps, solo/mute, latency) are tested in demo-studio.test.ts; nothing here reads React state.
 */

export type StemFx = "raw" | "clean" | "warm" | "wide";

export const FX_PRESETS: readonly { id: StemFx; label: string; hint: string }[] = [
  { id: "raw", label: "Raw", hint: "The take as it was sung" },
  { id: "clean", label: "Clean Studio", hint: "Tight low end, crisp presence" },
  { id: "warm", label: "Warm Rap/Vocal", hint: "Weighty body, softer top" },
  { id: "wide", label: "Wide Chorus", hint: "Stereo slapback and a little room" },
];

export const BED_DEFAULT_VOLUME = 0.8;
export const STEM_DEFAULT_VOLUME = 1;
export const MAX_TRACK_VOLUME = 1.25;
export const MAX_LATENCY_MS = 300;
export const BLUETOOTH_LATENCY_MS = 140;
export const DEFAULT_MIC_GAIN = 1.8;
export const MIN_MIC_GAIN = 1;
export const MAX_MIC_GAIN = 4;
/** 256 kbps is the take's bitrate; the browser's default is often 32–64 kbps, which is the thin sound. */
export const VOCAL_BITRATE = 256_000;

/** The defaults the UI and the recorder share. */
export const DEFAULTS = { micGain: DEFAULT_MIC_GAIN, latencyMs: 0, echoGuard: false } as const;

export const MIC_GAIN_KEY = "cta.micGain";
export const SYNC_OFFSET_KEY = "cta.syncOffset";
export const ECHO_GUARD_KEY = "cta.echoGuard";

/** A track's fader: 0–125%, 125% because a quiet take sometimes needs a lift rather than a re-record. */
export function clampVolume(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return STEM_DEFAULT_VOLUME;
  return Math.min(MAX_TRACK_VOLUME, Math.max(0, Math.round(number * 100) / 100));
}

export function normalizeLatencyMs(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(MAX_LATENCY_MS, Math.max(0, Math.round(number)));
}

export function normalizeMicGain(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return DEFAULT_MIC_GAIN;
  return Math.min(MAX_MIC_GAIN, Math.max(MIN_MIC_GAIN, Math.round(number * 10) / 10));
}

export type MixableTrack = { id: string; volume: number; muted: boolean; solo: boolean };

/**
 * Solo wins over everything: once one track is soloed, only soloed tracks sound, and a soloed track that is also
 * muted stays silent. With no solo, every unmuted track sounds.
 */
export function audibleTrackIds(tracks: readonly MixableTrack[]): Set<string> {
  // A soloed track that is muted silences the whole mix, as it does on a desk: the solo is still the active choice.
  if (tracks.some((track) => track.solo)) {
    return new Set(tracks.filter((track) => track.solo && !track.muted).map((track) => track.id));
  }
  return new Set(tracks.filter((track) => !track.muted).map((track) => track.id));
}

/** The gain a track's fader applies, 0 when it is silenced by a mute or by another track's solo. */
export function trackGain(track: MixableTrack, audible: ReadonlySet<string>): number {
  return audible.has(track.id) ? clampVolume(track.volume) : 0;
}

/**
 * The microphone constraints for a vocal take: the call-processing chain off, one channel, and 48 kHz asked for as an
 * ideal rather than a hard requirement, because a device that cannot do 48 kHz would otherwise refuse the whole
 * request with an OverconstrainedError and leave the artist with no microphone at all.
 */
export function vocalConstraints(echoGuard: boolean): MediaTrackConstraints {
  return {
    echoCancellation: echoGuard,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: 1,
    sampleRate: { ideal: 48000 },
    sampleSize: { ideal: 24 },
  };
}

const VOCAL_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const;

export function pickVocalMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const mime of VOCAL_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

/** A small room for the FX presets, generated rather than loaded so nothing extra is fetched. */
export function reverbImpulse(ctx: BaseAudioContext, seconds = 1.5): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 2.6;
    }
  }
  return buffer;
}

function compressor(
  ctx: BaseAudioContext,
  settings: { threshold: number; knee: number; ratio: number; attack: number; release: number },
): DynamicsCompressorNode {
  const node = ctx.createDynamicsCompressor();
  node.threshold.value = settings.threshold;
  node.knee.value = settings.knee;
  node.ratio.value = settings.ratio;
  node.attack.value = settings.attack;
  node.release.value = settings.release;
  return node;
}

export type VocalChain = {
  input: GainNode;
  analyser: AnalyserNode;
  /** The processed signal as a stream, which is what the recorder captures. */
  stream: MediaStream;
  setGain: (value: number) => void;
  disconnect: () => void;
};

/**
 * The vocal chain: input gain → 85 Hz high-pass → presence at 3.5 kHz → compressor → the recorder and the meter.
 * The numbers are the ones on the studio strip, so a take leaves the browser sounding like the demo it sits in.
 */
export function buildVocalChain(
  ctx: AudioContext,
  stream: MediaStream,
  gainValue: number = DEFAULT_MIC_GAIN,
): VocalChain {
  const source = ctx.createMediaStreamSource(stream);

  const input = ctx.createGain();
  input.gain.value = normalizeMicGain(gainValue);

  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 85;
  highpass.Q.value = 0.7;

  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 3500;
  presence.Q.value = 1.2;
  presence.gain.value = 2.5;

  const vocalComp = compressor(ctx, {
    threshold: -18,
    knee: 12,
    ratio: 4,
    attack: 0.003,
    release: 0.15,
  });

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.6;

  const destination = ctx.createMediaStreamDestination();

  source.connect(input);
  input.connect(highpass);
  highpass.connect(presence);
  presence.connect(vocalComp);
  vocalComp.connect(analyser);
  analyser.connect(destination);

  return {
    input,
    analyser,
    stream: destination.stream,
    setGain: (value: number) => {
      const next = normalizeMicGain(value);
      // A 20 ms ramp, so dragging the slider never clicks into a recorded take.
      input.gain.setTargetAtTime(next, ctx.currentTime, 0.02);
    },
    disconnect: () => {
      try {
        source.disconnect();
        input.disconnect();
        highpass.disconnect();
        presence.disconnect();
        vocalComp.disconnect();
        analyser.disconnect();
      } catch {
        /* already torn down */
      }
    },
  };
}

/**
 * The playback colour for a vocal stem. `raw` is the capture itself; each preset is a short chain that ends at one
 * node, so a stem and the offline render can share it.
 */
export function buildStemChain(ctx: BaseAudioContext, input: AudioNode, fx: StemFx): AudioNode {
  if (fx === "raw") return input;

  if (fx === "clean") {
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 90;
    highpass.Q.value = 0.7;
    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 3200;
    presence.Q.value = 1;
    presence.gain.value = 1.8;
    const glue = compressor(ctx, {
      threshold: -20,
      knee: 14,
      ratio: 2.5,
      attack: 0.004,
      release: 0.2,
    });
    input.connect(highpass);
    highpass.connect(presence);
    presence.connect(glue);
    return glue;
  }

  if (fx === "warm") {
    const low = ctx.createBiquadFilter();
    low.type = "lowshelf";
    low.frequency.value = 180;
    low.gain.value = 2.5;
    const top = ctx.createBiquadFilter();
    top.type = "highshelf";
    top.frequency.value = 6200;
    top.gain.value = -1.8;
    const glue = compressor(ctx, {
      threshold: -22,
      knee: 16,
      ratio: 3,
      attack: 0.005,
      release: 0.25,
    });
    input.connect(low);
    low.connect(top);
    top.connect(glue);
    return glue;
  }

  // wide: a slapback on each side plus a short room, quietly. The dry signal stays in the middle so the vocal does
  // not step back when the preset is on.
  const splitter = ctx.createChannelSplitter(2);
  const merger = ctx.createChannelMerger(2);
  input.connect(splitter);

  const taps = [0.028, 0.043];
  taps.forEach((seconds, channel) => {
    const delay = ctx.createDelay(0.2);
    delay.delayTime.value = seconds;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.16;
    const level = ctx.createGain();
    level.gain.value = 0.35;
    splitter.connect(delay, Math.min(channel, 1));
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(level);
    level.connect(merger, 0, channel);
  });

  const room = ctx.createConvolver();
  room.buffer = reverbImpulse(ctx, 1.4);
  const wet = ctx.createGain();
  wet.gain.value = 0.16;
  input.connect(room);
  room.connect(wet);
  wet.connect(merger, 0, 0);
  wet.connect(merger, 0, 1);

  const dry = ctx.createGain();
  dry.gain.value = 1;
  input.connect(dry);
  dry.connect(merger, 0, 0);
  dry.connect(merger, 0, 1);
  return merger;
}

export type MixTrack = {
  /** The buffer, already decoded (or rendered, for a piano bed). */
  buffer: AudioBuffer;
  volume: number;
  muted: boolean;
  solo: boolean;
  /** Milliseconds of latency at the head of the file, skipped so the take lands on the beat. */
  offsetMs: number;
  fx?: StemFx | undefined;
  loop?: boolean;
};

/**
 * Renders the whole demo offline — never in real time — so Export Full Demo lands in a second or two. The faders,
 * mutes, solos, latency offsets and FX are the same functions the live mix uses.
 */
export async function renderMix(
  tracks: readonly MixTrack[],
  seconds: number,
  sampleRate = 48000,
): Promise<AudioBuffer> {
  const length = Math.max(1, Math.ceil(seconds * sampleRate));
  const ctx = new OfflineAudioContext(2, length, sampleRate);
  const master = ctx.createGain();
  master.gain.value = 1;
  master.connect(ctx.destination);

  const mixables = tracks.map((track, index) => ({
    id: String(index),
    volume: track.volume,
    muted: track.muted,
    solo: track.solo,
  }));
  const audible = audibleTrackIds(mixables);

  tracks.forEach((track, index) => {
    if (!audible.has(String(index))) return;
    const start = Math.max(0, track.offsetMs) / 1000;
    if (start >= track.buffer.duration) return;

    const source = ctx.createBufferSource();
    source.buffer = track.buffer;
    source.loop = !!track.loop;

    const gain = ctx.createGain();
    gain.gain.value = clampVolume(track.volume);

    const tail = track.fx ? buildStemChain(ctx, source, track.fx) : source;
    tail.connect(gain);
    gain.connect(master);
    source.start(0, start);
  });

  return ctx.startRendering();
}

/**
 * A lane's waveform picture: the loudness of each slice of the take, normalised so the strip fills its lane.
 * It draws the Studio lane previews only — no audio path reads it, and a buffer that is not there yet draws flat.
 */
export function waveformPeaks(
  buffer: Pick<AudioBuffer, "length" | "getChannelData">,
  buckets = 72,
): number[] {
  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / buckets));
  const raw: number[] = [];
  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const start = bucket * step;
    const end = Math.min(data.length, start + step);
    let sum = 0;
    for (let index = start; index < end; index += 1) {
      const sample = data[index] ?? 0;
      sum += sample * sample;
    }
    raw.push(end > start ? Math.sqrt(sum / (end - start)) : 0);
  }
  const loudest = Math.max(...raw, 0);
  return raw.map((value) => (loudest > 0 ? Math.max(0.08, Math.min(1, value / loudest)) : 0.08));
}

/** A 16-bit PCM WAV at the buffer's own sample rate, which for a render is 48 kHz stereo. */
export function encodeWav(buffer: AudioBuffer): Blob {
  return new Blob([wavBytes(buffer)], { type: "audio/wav" });
}

/** The file's bytes, split out so the header can be checked without a browser Blob (tests run in jsdom). */
export function wavBytes(buffer: AudioBuffer): ArrayBuffer {
  const channels = Math.min(2, buffer.numberOfChannels);
  const frames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const view = new DataView(new ArrayBuffer(44 + dataSize));

  const ascii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1)
      view.setUint8(offset + index, text.charCodeAt(index));
  };

  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, dataSize, true);

  const data = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, data[channel]![frame] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return view.buffer;
}

/** A file name that reads like the song, for the exported demo. */
export function demoTakeName(title: string): string {
  const clean = title
    .trim()
    .replace(/[^a-zA-Z0-9 &'_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${clean || "Demo"} (full demo)`;
}

export async function decodeAudioUrl(ctx: BaseAudioContext, url: string): Promise<AudioBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("That audio didn't load. Check the connection and try again.");
  return ctx.decodeAudioData(await response.arrayBuffer());
}
