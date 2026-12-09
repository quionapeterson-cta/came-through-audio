import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  ArrowLeftRight,
  ChevronDown,
  Circle,
  Download,
  Headphones,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Repeat,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  Waves,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { CountInBadge } from "@/components/CountInBadge";
import { beatLicenseStatus, createJournalBeatUpload, createJournalMemoUpload } from "@/lib/journal.functions";
import { LicenseGate } from "@/components/BeatStore";
import { DrivePickButton } from "@/components/DrivePickButton";
import type { StoreRowBeat } from "@/components/BeatStore";
import {
  BEAT_FILE_ACCEPT,
  BEAT_FILE_EXTENSION,
  JOURNAL_MEMO_BUCKET,
  MAX_BEAT_BYTES,
  MAX_DEMO_STEMS,
  MAX_MEMO_BYTES,
  MAX_PIANO_LOOP_MINUTES,
  type PianoIdea,
  type SongDemo,
} from "@/lib/journal";
import { useCountIn } from "@/hooks/useCountIn";
import type { DemoView } from "@/lib/journal-types";
import { renderPianoIdea } from "@/lib/piano-audio";
import {
  BLUETOOTH_LATENCY_MS,
  BED_DEFAULT_VOLUME,
  DEFAULTS,
  ECHO_GUARD_KEY,
  FX_PRESETS,
  MAX_LATENCY_MS,
  MAX_MIC_GAIN,
  MAX_TRACK_VOLUME,
  MIC_GAIN_KEY,
  MIN_MIC_GAIN,
  STEM_DEFAULT_VOLUME,
  SYNC_OFFSET_KEY,
  VOCAL_BITRATE,
  buildStemChain,
  buildVocalChain,
  clampVolume,
  decodeAudioUrl,
  demoTakeName,
  encodeWav,
  normalizeLatencyMs,
  normalizeMicGain,
  pickVocalMimeType,
  renderMix,
  trackGain,
  waveformPeaks,
  audibleTrackIds,
  vocalConstraints,
  type StemFx,
  type MixTrack,
  type VocalChain,
} from "@/lib/demo-studio";

type Draft = {
  blob: Blob;
  url: string;
  durationSec: number;
  mimeType: string;
  extension: string;
  offsetMs: number;
};

type Fader = { volume: number; muted: boolean; solo: boolean; fx: StemFx };

const BED_ID = "bed";
/** The take sitting in the preview card, before it is saved: it mixes like any stem (founder, 2026-12-07). */
const PENDING_ID = "pending-stem";

function kindForTrack(id: string, kind?: "vocal" | "piano"): "bed" | "vocal" | "piano" {
  if (id === BED_ID) return "bed";
  return kind ?? "vocal";
}

function extensionFor(mime: string): string {
  if (mime.startsWith("audio/wav")) return "wav";
  if (mime.startsWith("audio/mp4")) return "m4a";
  if (mime.startsWith("audio/ogg")) return "ogg";
  if (mime.startsWith("audio/mpeg")) return "mp3";
  return "webm";
}

function clock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function readNumber(key: string, fallback: number, normalize: (value: unknown) => number): number {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : normalize(Number(raw));
  } catch {
    return fallback;
  }
}

function writeValue(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* a blocked storage only means the next visit opens on the default */
  }
}

/** The demo's metadata as stored in the page: the listen URLs are signed when the page is read, never saved. */
function storedDemo(demo: DemoView): SongDemo {
  return {
    bed: demo.bed,
    stems: demo.stems.map(({ url: _url, ...stem }) => stem),
  };
}

/**
 * The demo room for a song (founder, 2026-12-07): a bed (an uploaded instrumental or a looped piano idea) with up to
 * twelve vocal stems over it, mixed like a small studio desk.
 *
 * Playback and recording run through one Web Audio graph, so the bed, the stems and the take that is being recorded
 * share a clock: the transport scrubs them together, the faders and solo/mute are applied live, the latency offset
 * lines the vocal up on the beat, and Export Full Demo renders the same mix offline instead of bouncing in real time.
 */
export function JournalDemo({
  songId,
  songTitle,
  demo,
  ideas,
  canEdit,
  onPersist,
  onPickBeat,
  onPickKeyTempo,
  onLicenseStatus,
}: {
  songId: string;
  songTitle: string;
  demo: DemoView;
  ideas: PianoIdea[];
  canEdit: boolean;
  onPersist: (next: SongDemo) => Promise<void>;
  /** "Pick a Beat" (founder, 2026-12-09): opens BEAT STORE over the demo. */
  onPickBeat?: (() => void) | undefined;
  /** A store beat becomes the bed: the page's KEY and TEMPO follow it, and the writer can still edit both. */
  onPickKeyTempo?: ((key: string, bpm: number | null) => void) | undefined;
  /** The beat's license as it is read: the page records it with its own beat link (founder, 2026-12-09). */
  onLicenseStatus?: ((status: "licensed" | "unlicensed_draft") => void) | undefined;
}) {
  const startUpload = useServerFn(createJournalMemoUpload);
  const startBeatUpload = useServerFn(createJournalBeatUpload);
  const fnLicenseStatus = useServerFn(beatLicenseStatus);

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [changing, setChanging] = useState(false);
  const [loopMinutes, setLoopMinutes] = useState(2);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [length, setLength] = useState(0);
  const [level, setLevel] = useState(0);
  const [buffering, setBuffering] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState("");
  const [draftPulse, setDraftPulse] = useState(false);
  const [rackOpen, setRackOpen] = useState(false);
  /** Lane pictures, taken once each buffer arrives: the studio strips draw the take itself. */
  const [peaks, setPeaks] = useState<Record<string, number[]>>({});
  const [calibrating, setCalibrating] = useState(false);
  const [micGain, setMicGain] = useState(() =>
    readNumber(MIC_GAIN_KEY, DEFAULTS.micGain, normalizeMicGain),
  );
  const [latencyMs, setLatencyMs] = useState(() =>
    readNumber(SYNC_OFFSET_KEY, 0, normalizeLatencyMs),
  );
  const [echoGuard, setEchoGuard] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(ECHO_GUARD_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [faders, setFaders] = useState<Record<string, Fader>>({});
  const {
    beats: countIn,
    change: changeCountIn,
    countDown,
    begin: beginCountIn,
    cancel: cancelCountIn,
  } = useCountIn();
  const [ideaId, setIdeaId] = useState<string>(ideas[0]?.id ?? "");

  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const gainsRef = useRef<Map<string, GainNode>>(new Map());
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const buffersRef = useRef<Map<string, AudioBuffer>>(new Map());
  const loadRef = useRef<Map<string, Promise<AudioBuffer | null>>>(new Map());
  const startAtRef = useRef(0);
  const fromRef = useRef(0);
  const clockRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const chainRef = useRef<VocalChain | null>(null);
  const meterRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const elapsedTimerRef = useRef<number | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const seekTimerRef = useRef<number | null>(null);
  const recordingRef = useRef(false);
  const latencyRef = useRef(latencyMs);
  const micGainRef = useRef(micGain);
  const draftPulseTimerRef = useRef<number | null>(null);

  draftRef.current = draft;
  latencyRef.current = latencyMs;
  micGainRef.current = micGain;

  const bed = demo.bed;
  const bedIdea = bed?.kind === "piano" ? ideas.find((idea) => idea.id === bed.ideaId) : undefined;
  const stored = useMemo(() => storedDemo(demo), [demo]);
  const full = demo.stems.length >= MAX_DEMO_STEMS;
  const hasBed = !!bed;

  useEffect(() => {
    if (!ideaId && ideas[0]) setIdeaId(ideas[0].id);
  }, [ideaId, ideas]);

  useEffect(() => {
    writeValue(SYNC_OFFSET_KEY, String(latencyMs));
  }, [latencyMs]);
  useEffect(() => {
    writeValue(MIC_GAIN_KEY, String(micGain));
    chainRef.current?.setGain(micGain);
  }, [micGain]);
  useEffect(() => {
    writeValue(ECHO_GUARD_KEY, echoGuard ? "1" : "0");
  }, [echoGuard]);

  const faderFor = useCallback(
    (id: string, kind: "bed" | "vocal" | "piano"): Fader =>
      faders[id] ?? {
        volume: kind === "bed" ? BED_DEFAULT_VOLUME : STEM_DEFAULT_VOLUME,
        muted: false,
        solo: false,
        fx: "raw",
      },
    [faders],
  );

  const setFader = useCallback(
    (id: string, patch: Partial<Fader>, kind: "bed" | "vocal" | "piano") => {
      setFaders((current) => ({
        ...current,
        [id]: {
          ...(current[id] ?? {
            volume: kind === "bed" ? BED_DEFAULT_VOLUME : STEM_DEFAULT_VOLUME,
            muted: false,
            solo: false,
            fx: "raw" as StemFx,
          }),
          ...patch,
        },
      }));
    },
    [],
  );

  const ensureCtx = useCallback((): AudioContext => {
    if (!ctxRef.current) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = 1;
      master.connect(ctx.destination);
      ctxRef.current = ctx;
      masterRef.current = master;
    }
    return ctxRef.current;
  }, []);

  /** Every track's audio, decoded once and kept for the transport and the export. */
  const loadTrack = useCallback(
    (id: string, source: () => Promise<AudioBuffer | null>): Promise<AudioBuffer | null> => {
      const cached = buffersRef.current.get(id);
      if (cached) return Promise.resolve(cached);
      const pending = loadRef.current.get(id);
      if (pending) return pending;
      const next = source()
        .then((buffer) => {
          if (buffer) buffersRef.current.set(id, buffer);
          return buffer;
        })
        .catch(() => null)
        .finally(() => loadRef.current.delete(id));
      loadRef.current.set(id, next);
      return next;
    },
    [],
  );

  const refreshPeaks = useCallback(() => {
    setPeaks((current) => {
      const next = { ...current };
      let changed = false;
      for (const [id, buffer] of buffersRef.current) {
        if (next[id]) continue;
        next[id] = waveformPeaks(buffer);
        changed = true;
      }
      return changed ? next : current;
    });
  }, []);

  const mixLength = useCallback((): number => {
    const bedBuffer = buffersRef.current.get(BED_ID);
    const bedPass = bedBuffer ? bedBuffer.duration : 0;
    const ends = demo.stems.map((stem) => {
      const buffer = buffersRef.current.get(stem.id);
      return buffer ? buffer.duration - (stem.offsetMs ?? 0) / 1000 : 0;
    });
    // The take waiting to be saved is a track too, so Play and Export always cover the vocal.
    const pending = buffersRef.current.get(PENDING_ID);
    if (pending) ends.push(pending.duration - (draftRef.current?.offsetMs ?? 0) / 1000);
    const longest = Math.max(0, ...ends);
    return Math.max(1, longest > 0 ? longest : bedPass);
  }, [demo.stems]);

  const loadBed = useCallback(async (): Promise<AudioBuffer | null> => {
    if (!bed) return null;
    if (bed.kind === "beat") {
      if (!demo.bedUrl) return null;
      const ctx = ensureCtx();
      return decodeAudioUrl(ctx, demo.bedUrl);
    }
    if (!bedIdea) return null;
    // The bed plays in the tone the idea was written in, and a short tail keeps the loop point clean.
    return renderPianoIdea(bedIdea.notes, { tone: bedIdea.tone, tailSec: 0.15 });
  }, [bed, bedIdea, demo.bedUrl, ensureCtx]);

  const loadAll = useCallback(async () => {
    setBuffering(true);
    try {
      const tasks: { id: string; run: () => Promise<AudioBuffer | null> }[] = [];
      if (bed) tasks.push({ id: BED_ID, run: loadBed });
      if (draft) tasks.push({ id: PENDING_ID, run: () => decodeAudioUrl(ensureCtx(), draft.url) });
      for (const stem of demo.stems) {
        if (!stem.url) continue;
        tasks.push({
          id: stem.id,
          run: () => decodeAudioUrl(ensureCtx(), stem.url as string),
        });
      }
      await Promise.all(tasks.map((task) => loadTrack(task.id, task.run)));
      setLength(mixLength());
      refreshPeaks();
    } finally {
      setBuffering(false);
    }
  }, [bed, demo.stems, draft, ensureCtx, loadBed, loadTrack, mixLength, refreshPeaks]);

  const mixTracks = useCallback((): (MixTrack & { id: string })[] => {
    const tracks: (MixTrack & { id: string })[] = [];
    const bedBuffer = buffersRef.current.get(BED_ID);
    if (bed && bedBuffer) {
      const fader = faderFor(BED_ID, "bed");
      tracks.push({
        id: BED_ID,
        buffer: bedBuffer,
        volume: fader.volume,
        muted: fader.muted,
        solo: fader.solo,
        offsetMs: 0,
        loop: true,
      });
    }
    // The unsaved take plays (and exports) with the bed, so the artist hears the vocal before saving it.
    const pendingBuffer = buffersRef.current.get(PENDING_ID);
    if (draft && pendingBuffer) {
      const fader = faderFor(PENDING_ID, "vocal");
      tracks.push({
        id: PENDING_ID,
        buffer: pendingBuffer,
        volume: fader.volume,
        muted: fader.muted,
        solo: fader.solo,
        offsetMs: draft.offsetMs ?? 0,
        fx: fader.fx,
      });
    }
    for (const stem of demo.stems) {
      const buffer = buffersRef.current.get(stem.id);
      if (!buffer) continue;
      const fader = faderFor(stem.id, stem.kind);
      tracks.push({
        id: stem.id,
        buffer,
        volume: fader.volume,
        muted: fader.muted,
        solo: fader.solo,
        offsetMs: stem.offsetMs ?? 0,
        fx: stem.kind === "vocal" ? fader.fx : undefined,
      });
    }
    return tracks;
  }, [bed, demo.stems, draft, faderFor]);

  const stopSources = useCallback(() => {
    for (const source of sourcesRef.current) {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
      source.disconnect();
    }
    sourcesRef.current = [];
    gainsRef.current.clear();
    if (clockRef.current !== null) {
      window.clearInterval(clockRef.current);
      clockRef.current = null;
    }
  }, []);

  const stopTransport = useCallback(() => {
    stopSources();
    setPlaying(false);
    setPosition(0);
    fromRef.current = 0;
  }, [stopSources]);

  const playFrom = useCallback(
    async (seconds: number) => {
      const ctx = ensureCtx();
      await ctx.resume().catch(() => {});
      await loadAll();
      const tracks = mixTracks();
      if (!tracks.length) return;
      stopSources();
      setLength(mixLength());

      const audible = audibleTrackIds(
        tracks.map((track) => ({
          id: track.id,
          volume: track.volume,
          muted: track.muted,
          solo: track.solo,
        })),
      );
      const startAt = ctx.currentTime + 0.06;
      fromRef.current = seconds;
      startAtRef.current = startAt;

      for (const track of tracks) {
        const skip = (track.offsetMs ?? 0) / 1000;
        const offset = track.loop ? seconds % track.buffer.duration : seconds + skip;
        if (!track.loop && offset >= track.buffer.duration) continue;

        const source = ctx.createBufferSource();
        source.buffer = track.buffer;
        source.loop = !!track.loop;
        const gain = ctx.createGain();
        gain.gain.value = trackGain(track, audible);
        const tail = track.fx ? buildStemChain(ctx, source, track.fx) : source;
        tail.connect(gain);
        gain.connect(masterRef.current ?? ctx.destination);
        source.start(startAt, Math.min(offset, Math.max(0, track.buffer.duration - 0.01)));
        sourcesRef.current.push(source);
        gainsRef.current.set(track.id, gain);
      }

      setPlaying(true);
      setPosition(seconds);
      if (clockRef.current !== null) window.clearInterval(clockRef.current);
      clockRef.current = window.setInterval(() => {
        const at = ctx.currentTime - startAtRef.current + fromRef.current;
        const total = mixLength();
        setPosition(Math.min(total, Math.max(0, at)));
        if (at >= total) {
          stopSources();
          setPlaying(false);
        }
      }, 100);
    },
    [ensureCtx, loadAll, mixLength, mixTracks, stopSources],
  );

  /** A fader moved while the mix is playing is applied to the running graph, so it never restarts the take. */
  useEffect(() => {
    if (!sourcesRef.current.length) return;
    const ids = [BED_ID, PENDING_ID, ...demo.stems.map((stem) => stem.id)];
    const audible = audibleTrackIds(
      ids.map((id) => {
        const stem = demo.stems.find((item) => item.id === id);
        const fader = faderFor(id, kindForTrack(id, stem?.kind));
        return { id, volume: fader.volume, muted: fader.muted, solo: fader.solo };
      }),
    );
    for (const [id, gain] of gainsRef.current) {
      const stem = demo.stems.find((item) => item.id === id);
      const fader = faderFor(id, kindForTrack(id, stem?.kind));
      const ctx = ctxRef.current;
      if (!ctx) continue;
      gain.gain.setTargetAtTime(
        fader.muted || !audible.has(id) ? 0 : clampVolume(fader.volume),
        ctx.currentTime,
        0.02,
      );
    }
  }, [demo.stems, faderFor, faders]);

  /** The transport shows the real length the moment the room opens, so the scrub bar is never a 00:00 stub. */
  useEffect(() => {
    if (!hasBed) return;
    void loadAll();
  }, [hasBed, loadAll]);

  /** Adding a stem or finishing a take changes where the demo ends, so the transport's clock follows. */
  useEffect(() => {
    if (!buffersRef.current.size) return;
    setLength(mixLength());
  }, [demo.stems, draft, mixLength]);

  const seekTo = useCallback(
    (seconds: number) => {
      setPosition(seconds);
      if (!playing) return;
      // A scrub drag fires continuously; restart on the value the writer settles on, not on every pixel.
      if (seekTimerRef.current !== null) window.clearTimeout(seekTimerRef.current);
      seekTimerRef.current = window.setTimeout(() => void playFrom(seconds), 220);
    },
    [playFrom, playing],
  );

  const toggleTransport = useCallback(() => {
    if (playing) stopTransport();
    else void playFrom(position > 0 ? position : 0);
  }, [playFrom, playing, position, stopTransport]);

  const stopCapture = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        /* already stopped */
      }
    }
    recorderRef.current = null;
    if (meterRef.current !== null) {
      window.cancelAnimationFrame(meterRef.current);
      meterRef.current = null;
    }
    chainRef.current?.disconnect();
    chainRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    recordingRef.current = false;
    setRecording(false);
    setLevel(0);
  }, []);

  const watchLevel = useCallback(() => {
    const analyser = chainRef.current?.analyser;
    if (!analyser) return;
    const data = new Float32Array(analyser.fftSize);
    const tick = () => {
      if (!chainRef.current) return;
      analyser.getFloatTimeDomainData(data);
      let peak = 0;
      for (let index = 0; index < data.length; index += 1)
        peak = Math.max(peak, Math.abs(data[index] ?? 0));
      setLevel(peak);
      meterRef.current = window.requestAnimationFrame(tick);
    };
    meterRef.current = window.requestAnimationFrame(tick);
  }, []);

  /** A silent buffer played from the tap is what actually unlocks iOS Safari's output, so the bed can start later. */
  const unlockAudio = useCallback((ctx: AudioContext) => {
    try {
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silent.connect(ctx.destination);
      silent.start(0);
    } catch {
      /* already unlocked */
    }
  }, []);

  const beginRecording = useCallback(async () => {
    setError("");
    if (full) {
      setError("A demo keeps twelve stems. Delete one to record another.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setError("This browser can't record audio. Try Safari or Chrome.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser can't reach the microphone. Try Safari or Chrome.");
      return;
    }
    // Everything that must touch the gesture happens first, synchronously: iOS Safari only starts an AudioContext inside
    // the tap, and the bed has to be decoded by the time the count-in ends or the take records over silence.
    const unlocked = ensureCtx();
    void unlocked.resume().catch(() => {});
    unlockAudio(unlocked);
    void loadAll();
    // The count-in also starts inside the tap, before the permission prompt: a context built after the prompt stays
    // suspended on Safari.
    const count = beginCountIn();
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: vocalConstraints(echoGuard) });
      streamRef.current = stream;
      if (!(await count.finished)) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        return;
      }

      // The bed and every saved stem start with the take, from the top, so the vocal lands on the arrangement.
      await playFrom(0);

      const ctx = ensureCtx();
      await ctx.resume().catch(() => {});
      const chain = buildVocalChain(ctx, stream, micGainRef.current);
      chainRef.current = chain;

      const mimeType = pickVocalMimeType();
      let recorder: MediaRecorder;
      try {
        // 256 kbps: the browser's default is often 32–64 kbps, which is most of the thin, quiet sound.
        recorder = new MediaRecorder(chain.stream, {
          ...(mimeType ? { mimeType } : {}),
          audioBitsPerSecond: VOCAL_BITRATE,
        });
      } catch {
        recorder = mimeType
          ? new MediaRecorder(chain.stream, { mimeType })
          : new MediaRecorder(chain.stream);
      }
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        stopTransport();
        if (blob.size > MAX_MEMO_BYTES) {
          setError("That take is over 10 MB. Record a shorter one.");
          return;
        }
        const take: Draft = {
          blob,
          url: URL.createObjectURL(blob),
          durationSec,
          mimeType: type,
          extension: extensionFor(type),
          // The head of the file holds the latency; the mixer skips it so the take sits on the beat (founder, 2026-12-07).
          offsetMs: latencyRef.current,
        };
        setDraft(take);
        buffersRef.current.delete(PENDING_ID);
        // Decode the unsaved take at once, so Play and Export hear it without waiting on a fetch.
        void decodeAudioUrl(ensureCtx(), take.url)
          .then((buffer) => {
            if (!buffer) return;
            buffersRef.current.set(PENDING_ID, buffer);
            setLength(mixLength());
            refreshPeaks();
          })
          .catch(() => {});
        // A soft pulse on Save stem: the take is not in the stem list until the artist saves it.
        setDraftPulse(true);
        if (draftPulseTimerRef.current !== null) window.clearTimeout(draftPulseTimerRef.current);
        draftPulseTimerRef.current = window.setTimeout(() => setDraftPulse(false), 7000);
        setLabel(`Stem ${demo.stems.length + 1}`);
        setElapsed(durationSec);
      };

      startedAtRef.current = Date.now();
      recorder.start(250);
      recordingRef.current = true;
      setRecording(true);
      setElapsed(0);
      watchLevel();
      elapsedTimerRef.current = window.setInterval(() => {
        setElapsed((Date.now() - startedAtRef.current) / 1000);
      }, 200);
      toast.success("Recording a stem over your bed…");
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      count.cancel();
      stopCapture();
      const name = err instanceof DOMException ? err.name : "";
      setError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "Microphone access is blocked. Allow it in your browser settings, then try again."
          : name === "OverconstrainedError"
            ? "This microphone refused the studio settings. Try Speaker mode, or another microphone."
            : "The microphone couldn't start. Check that no other app is using it.",
      );
    }
  }, [
    beginCountIn,
    demo.stems.length,
    echoGuard,
    ensureCtx,
    full,
    loadAll,
    mixLength,
    playFrom,
    refreshPeaks,
    unlockAudio,
    stopCapture,
    stopTransport,
    watchLevel,
  ]);

  const stopRecording = useCallback(() => {
    if (!recordingRef.current) return;
    stopTransport();
    stopCapture();
  }, [stopCapture, stopTransport]);

  const discardDraft = useCallback(() => {
    if (playing || sourcesRef.current.length) stopTransport();
    buffersRef.current.delete(PENDING_ID);
    if (draftRef.current) URL.revokeObjectURL(draftRef.current.url);
    setDraft(null);
    setElapsed(0);
    setDraftPulse(false);
    if (draftPulseTimerRef.current !== null) window.clearTimeout(draftPulseTimerRef.current);
  }, [playing, stopTransport]);

  useEffect(() => {
    return () => {
      stopCapture();
      stopSources();
      if (seekTimerRef.current !== null) window.clearTimeout(seekTimerRef.current);
      if (draftPulseTimerRef.current !== null) window.clearTimeout(draftPulseTimerRef.current);
      if (draftRef.current) URL.revokeObjectURL(draftRef.current.url);
      void ctxRef.current?.close().catch(() => {});
      ctxRef.current = null;
    };
    // The teardown runs once; the callbacks read refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveStem = async () => {
    const current = draft;
    if (!current) return;
    const clean = label.trim();
    if (!clean) {
      setError("Name the stem so you know which take it is.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      setStage("Uploading the stem…");
      const target = await startUpload({
        data: {
          songId,
          name: `stem-${Date.now()}.${current.extension}`,
          size: current.blob.size,
          type: current.mimeType,
        },
      });
      const { error: uploadError } = await supabase.storage
        .from(JOURNAL_MEMO_BUCKET)
        .uploadToSignedUrl(target.path, target.token, current.blob, {
          contentType: current.mimeType,
        });
      if (uploadError) throw new Error("The upload didn't finish. Try again.");
      setStage("Saving the stem…");
      const stem = {
        id: `stem-${crypto.randomUUID()}`,
        label: clean.slice(0, 60),
        kind: "vocal" as const,
        key: target.path,
        durationSec: current.durationSec,
        createdAt: new Date().toISOString(),
        offsetMs: current.offsetMs || undefined,
      };
      await onPersist({ ...stored, stems: [...stored.stems, stem] });
      // Keep the take decoded, so the new stem plays with the rest without a second fetch.
      const decoded = await decodeAudioUrl(ensureCtx(), current.url).catch(() => null);
      if (decoded) buffersRef.current.set(stem.id, decoded);
      refreshPeaks();
      buffersRef.current.delete(PENDING_ID);
      URL.revokeObjectURL(current.url);
      setDraft(null);
      setElapsed(0);
      setDraftPulse(false);
      if (draftPulseTimerRef.current !== null) window.clearTimeout(draftPulseTimerRef.current);
      toast.success("Stem saved to the demo.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that stem. Try again.");
    } finally {
      setBusy(false);
      setStage("");
    }
  };

  const uploadBeat = async (file: File) => {
    setError("");
    const looksAudio = /^audio\//i.test(file.type) || BEAT_FILE_EXTENSION.test(file.name);
    if (!looksAudio) {
      setError(`“${file.name}” isn't audio we can store. Add an MP3, WAV, M4A, FLAC or OGG.`);
      return;
    }
    if (file.size > MAX_BEAT_BYTES) {
      setError(
        `“${file.name}” is ${(file.size / 1024 / 1024).toFixed(1)} MB. A beat can be up to 50 MB — bounce a shorter cut.`,
      );
      return;
    }
    setBusy(true);
    try {
      setStage("Uploading the beat…");
      const target = await startBeatUpload({
        data: {
          songId,
          name: `beat-${Date.now()}-${file.name}`,
          size: file.size,
          type: file.type || "audio/mpeg",
        },
      });
      const { error: uploadError } = await supabase.storage
        .from(JOURNAL_MEMO_BUCKET)
        .uploadToSignedUrl(target.path, target.token, file, {
          contentType: file.type || "audio/mpeg",
        });
      if (uploadError) throw new Error("The beat didn't finish uploading. Try again.");
      await onPersist({
        ...stored,
        bed: { kind: "beat", label: file.name.slice(0, 120), key: target.path },
      });
      buffersRef.current.delete(BED_ID);
      setChanging(false);
      toast.success(bed ? "Beat swapped in for this demo." : "Beat added to this entry.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that beat. Try again.");
    } finally {
      setBusy(false);
      setStage("");
    }
  };

  const applyPianoBed = async () => {
    const idea = ideas.find((item) => item.id === ideaId) ?? ideas[0];
    if (!idea) {
      setError("Play and save a piano idea first — the demo needs a loop to sit on.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onPersist({
        ...stored,
        bed: {
          kind: "piano",
          label: `${idea.name} loop`,
          ideaId: idea.id,
          loopMinutes: Math.min(MAX_PIANO_LOOP_MINUTES, Math.max(1, loopMinutes)),
        },
      });
      buffersRef.current.delete(BED_ID);
      setChanging(false);
      toast.success(
        bed ? "Piano loop swapped in for this demo." : "Piano loop set as the demo bed.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't set that loop. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const removeBed = async () => {
    if (!bed) return;
    setBusy(true);
    stopTransport();
    try {
      await onPersist({ ...stored, bed: null });
      buffersRef.current.delete(BED_ID);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove the bed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const removeStem = async (id: string) => {
    setBusy(true);
    try {
      stopTransport();
      buffersRef.current.delete(id);
      await onPersist({ ...stored, stems: stored.stems.filter((stem) => stem.id !== id) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove that stem. Try again.");
    } finally {
      setBusy(false);
    }
  };

  /** Reads the delay this device reports for its own output; an acoustic beep test cannot be trusted in a browser tab. */
  const calibrate = useCallback(async () => {
    setCalibrating(true);
    setError("");
    try {
      const ctx = ensureCtx();
      await ctx.resume().catch(() => {});
      const reported = ((ctx.outputLatency || 0) + (ctx.baseLatency || 0)) * 1000;
      const next = normalizeLatencyMs(Math.round(reported / 5) * 5);
      setLatencyMs(next);
      // A short confirmation tone, so the writer hears the path they just measured.
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
      toast.success(
        next > 0
          ? `This device reports ${next} ms. Nudge it up if the take still sits late.`
          : "This device reports no delay. On Bluetooth, use the 140 ms preset.",
      );
    } catch {
      setError("Couldn't read the device's audio delay. Set the offset by ear.");
    } finally {
      setCalibrating(false);
    }
  }, [ensureCtx]);

  /**
   * The license gate (founder, 2026-12-09): a demo on a store beat exports only once that beat's license is cleared. An
   * unlicensed one opens the License drawer for the beat and offers "Save and buy later", which keeps the vocal take and
   * the beat link and exports nothing.
   */
  const [licenseGate, setLicenseGate] = useState<StoreRowBeat | null>(null);
  const [licenseStatus, setLicenseStatus] = useState<string>("unlicensed_draft");
  // The page's license record is read each time the beat is: the page is saved after it, so a stale record would write
  // the draft back over a cleared license (founder, 2026-12-09).
  const reportedLicense = useRef<string | null>(null);
  useEffect(() => {
    if (bed?.kind !== "beat" || !bed.beatId) return;
    let live = true;
    reportedLicense.current = null;
    void fnLicenseStatus({ data: { beatId: bed.beatId } })
      .then((r) => {
        if (!live) return;
        setLicenseStatus(r.status);
        // Reported once per read, and only when the page does not say it yet.
        if (demo.songLicenseStatus !== r.status && reportedLicense.current !== r.status) {
          reportedLicense.current = r.status;
          onLicenseStatus?.(r.status);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [bed, fnLicenseStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Export Full Demo: the bed and every audible stem rendered offline, then written as a 16-bit 48 kHz WAV. */
  const exportDemo = useCallback(async () => {
    setError("");
    setExportNote("");
    // A store beat that is not licensed yet stops here, before anything renders.
    if (bed?.kind === "beat" && bed.beatId && licenseStatus !== "licensed") {
      setLicenseGate({
        id: bed.beatId,
        slug: "",
        title: bed.label,
        producerName: "",
        musicalKey: bed.musicalKey ?? "",
        bpm: bed.bpm ?? null,
        genre: "",
        coverUrl: null,
        nonExclusiveCents: 0,
        trackoutCents: 0,
        exclusiveCents: 0,
        storeOwnerType: bed.storeOwnerType ?? "independent",
      });
      return;
    }
    setExporting(true);
    try {
      await loadAll();
      const tracks = mixTracks();
      if (!tracks.length)
        throw new Error("Add a beat or a piano loop first — there's nothing to export.");
      stopTransport();
      const seconds = mixLength();
      const rendered = await renderMix(tracks, seconds, 48000);
      const blob = encodeWav(rendered);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${demoTakeName(songTitle)}.wav`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setExportNote(`Rendered ${clock(seconds)} of the demo as a 16-bit 48 kHz WAV.`);
      toast.success("Full demo exported.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't export the demo. Try again.");
    } finally {
      setExporting(false);
    }
  }, [bed, licenseStatus, loadAll, mixLength, mixTracks, songTitle, stopTransport]);

  const levelPercent = Math.min(100, Math.round(level * 140));
  const gate = licenseGate ? (
    <LicenseGate
      beat={licenseGate}
      onClose={() => setLicenseGate(null)}
      onBuyLater={() => {
        // The take and the beat link stay on the page; only the export waits for the license.
        setLicenseGate(null);
        toast.success("Saved. Your take and the beat stay on this page until you license it.");
      }}
    />
  ) : null;

  /** The playhead, as a percentage of the one clock the bed and every lane share. */
  const laneProgress = length > 0 ? Math.max(0, Math.min(100, (position / length) * 100)) : 0;
  const laneLive = playing || recording;

  return (
    <>
    {gate}
    <section
      className="relative overflow-hidden rounded-[26px] border p-4 sm:p-5"
      style={{
        backgroundColor: "rgba(15, 17, 22, 0.78)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderColor: "rgba(229, 228, 226, 0.14)",
        boxShadow: "0 8px 32px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
      }}
    >
      {/* Backlit studio glow, sitting behind the glass and never in the way of a control. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(212,175,55,0.18), transparent 70%)" }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(77,140,255,0.14), transparent 70%)" }}
      />

      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-[#E5E4E2]/15 bg-white/5 text-[#D4AF37] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <Waves className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.3em] text-[#E5E4E2]/50">
              Pocket Studio Session
            </p>
            <h3 className="text-base font-semibold tracking-wide text-white">Demo</h3>
            {!hasBed ? (
              <p className="text-[10px] uppercase tracking-[0.18em] text-white/40">
                Start with a beat or a piano loop
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          {recording ? (
            <span
              className="inline-flex animate-pulse items-center gap-2 rounded-full border border-[#ef4444]/60 bg-[#ef4444]/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#fecaca]"
              style={{ boxShadow: "0 0 20px rgba(239, 68, 68, 0.55)" }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#ef4444] shadow-[0_0_10px_#ef4444]" />
              On air · Recording
            </span>
          ) : countDown > 0 ? (
            <span
              className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2E3A1]"
              style={{ boxShadow: "0 0 20px rgba(212, 175, 55, 0.4)" }}
            >
              <span className="animate-pulse font-mono text-sm font-black tabular-nums text-[#FFD700] [text-shadow:0_0_12px_rgba(255,215,0,0.8)]">
                {countDown}
              </span>
              Count-in · Get ready
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#E7D8A0]"
              style={{ boxShadow: "0 0 14px rgba(212, 175, 55, 0.18)" }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] shadow-[0_0_8px_rgba(212,175,55,0.9)]" />
              Standby · Ready to track
            </span>
          )}

          <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1 font-mono text-[11px] tabular-nums text-white/85 sm:w-auto sm:gap-2.5">
            <span className="whitespace-nowrap">
              {clock(hasBed ? position : 0)} / {clock(length)}
            </span>
            <span className="hidden h-3 w-px bg-white/15 sm:block" />
            <span className="whitespace-nowrap text-white/55">
              {demo.stems.length} OF {MAX_DEMO_STEMS} TRACKS
            </span>
            {draft ? <span className="whitespace-nowrap text-[#D4AF37]">· TAKE READY</span> : null}
          </div>
          {/* A backlit segment meter under the ON AIR badge, its tip glowing as the voice climbs. */}
          {recording ? (
            <div
              className="flex w-full items-center gap-[3px] sm:w-44"
              aria-label="Vocal input level"
            >
              {Array.from({ length: 22 }, (_, index) => {
                const count = Math.round((levelPercent / 100) * 22);
                const lit = index < count;
                return (
                  <span
                    key={index}
                    className={`h-2 flex-1 rounded-sm ${lit ? "bg-[#ef4444]" : "bg-white/10"}`}
                    style={
                      lit && index === count - 1
                        ? {
                            backgroundColor: "#fca5a5",
                            boxShadow: "0 0 10px rgba(239, 68, 68, 0.9)",
                          }
                        : undefined
                    }
                  />
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      {hasBed ? (
        <div className="relative mt-3 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={toggleTransport}
            disabled={buffering}
            className="h-9 rounded-full border border-[#004AAD]/40 bg-white/95 px-3.5 font-semibold text-[#004AAD] shadow-[0_0_14px_rgba(77,140,255,0.35)] hover:bg-white"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? "Stop" : "Play the idea"}
          </Button>
          {canEdit ? (
            <Button
              size="sm"
              onClick={() => void beginRecording()}
              disabled={!hasBed || busy || !!draft || recording || countDown > 0 || full}
              className="h-9 rounded-full border border-[#004AAD]/40 bg-white/95 px-3.5 font-semibold text-[#004AAD] shadow-[0_0_14px_rgba(77,140,255,0.35)] hover:bg-white disabled:bg-white/15 disabled:text-white/40 disabled:opacity-100 disabled:shadow-none"
            >
              <Mic className="h-4 w-4" /> Record a stem
            </Button>
          ) : null}
          {recording ? (
            <Button
              size="sm"
              variant="destructive"
              onClick={stopRecording}
              className="h-9 rounded-full shadow-[0_0_18px_rgba(239,68,68,0.45)]"
            >
              <Square className="h-4 w-4" /> Stop · {clock(elapsed)}
            </Button>
          ) : countDown > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={cancelCountIn}
              className="h-9 rounded-full border-[#D4AF37]/50 text-[#E7D8A0] hover:bg-[#D4AF37]/10"
            >
              Count-in · {countDown} · cancel
            </Button>
          ) : null}
          {canEdit ? (
            <Button
              size="sm"
              onClick={() => void exportDemo()}
              disabled={exporting || buffering || !hasBed}
              className="h-9 rounded-full border border-[#4D8CFF]/60 bg-white/5 px-3.5 font-semibold text-white shadow-[0_0_14px_rgba(77,140,255,0.25)] hover:bg-white/10"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {exporting ? "Rendering…" : "Export Full Demo"}
            </Button>
          ) : null}
          <span
            className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/5 px-2 py-0.5 text-[10px] font-semibold text-[#E7D8A0]"
            title="Headphones keep the bed out of the microphone, so the take sits clean on the beat."
          >
            <Headphones className="h-3 w-3" /> Headphones
          </span>
          <CountInBadge
            value={countIn}
            onChange={changeCountIn}
            disabled={busy || !!draft || recording || countDown > 0}
            className="h-7 gap-1 border-white/20 bg-white/10 px-2 text-white/70"
          />
        </div>
      ) : null}

      {/* The one clock for the bed and every stem: scrub it and they all move together. */}
      {hasBed ? (
        <div className="relative mt-3 flex items-center gap-2">
          <span className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-white/60">
            {clock(position)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(1, length)}
            step={0.1}
            value={Math.min(position, Math.max(1, length))}
            onChange={(event) => seekTo(Number(event.target.value))}
            aria-label="Demo position"
            className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#D4AF37]"
          />
          <span className="w-10 shrink-0 font-mono text-[11px] tabular-nums text-white/60">
            {clock(length)}
          </span>
        </div>
      ) : null}

      {/* The bed: a beat the member added, or one of their saved piano ideas looping. */}
      {bed ? (
        <div
          className="relative mt-3 overflow-hidden rounded-2xl border px-3 py-2.5"
          style={{
            backgroundColor: "rgba(255, 255, 255, 0.04)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            borderColor: "rgba(212, 175, 55, 0.28)",
            boxShadow: "0 0 18px rgba(212, 175, 55, 0.14), inset 0 1px 0 rgba(255,255,255,0.06)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Music className="h-4 w-4 shrink-0 text-[#D4AF37]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{bed.label}</p>
              <p className="text-[11px] text-white/50">
                {bed.kind === "beat"
                  ? "Bed · the demo sits on this instrumental"
                  : `Piano bed · loops for ${bed.loopMinutes} min`}
              </p>
            </div>
            {bed.kind === "beat" && demo.bedUrl ? (
              <a
                href={demo.bedUrl}
                download={bed.label || "beat"}
                className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-2.5 text-sm hover:bg-muted/40"
              >
                <Download className="h-4 w-4" /> Beat
              </a>
            ) : null}
            {canEdit ? (
              <button
                type="button"
                onClick={() => void removeBed()}
                disabled={busy}
                aria-label="Remove the bed"
                title="Remove the bed"
                className="grid h-6 w-6 place-items-center rounded-full border border-white/10 bg-white/5 text-white/50 transition hover:text-white disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
          <LaneWave peaks={peaks[BED_ID]} tone="gold" live={laneLive} progress={laneProgress} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">
              Bed
            </span>
            <input
              type="range"
              min={0}
              max={MAX_TRACK_VOLUME}
              step={0.01}
              value={faderFor(BED_ID, "bed").volume}
              onChange={(event) => setFader(BED_ID, { volume: Number(event.target.value) }, "bed")}
              aria-label="Bed volume"
              className="h-1.5 w-24 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#D4AF37] sm:w-32"
            />
            <span className="w-9 font-mono text-[10px] tabular-nums text-white/55">
              {Math.round(faderFor(BED_ID, "bed").volume * 100)}%
            </span>
            <MixerButtons
              fader={faderFor(BED_ID, "bed")}
              label="Bed"
              onMute={() => setFader(BED_ID, { muted: !faderFor(BED_ID, "bed").muted }, "bed")}
              onSolo={() => setFader(BED_ID, { solo: !faderFor(BED_ID, "bed").solo }, "bed")}
            />
          </div>
        </div>
      ) : null}

      {/* An editor swaps the bed in place — a beat for a piano loop, or the other way round — and the stems stay put. */}
      {bed && canEdit ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            aria-expanded={changing}
            onClick={() => setChanging(!changing)}
            className="h-8 rounded-full border-white/12 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <ArrowLeftRight className="h-4 w-4" /> {changing ? "Keep this bed" : "Change the bed"}
          </Button>
          {changing ? (
            <span className="text-[11px] text-muted-foreground">
              Switching keeps your {demo.stems.length} stem{demo.stems.length === 1 ? "" : "s"}.
            </span>
          ) : null}
        </div>
      ) : null}

      {canEdit && (!bed || changing) ? (
        <div
          className="mt-3 grid gap-2 rounded-2xl border border-dashed p-3 sm:grid-cols-2"
          style={{
            borderColor: "rgba(229, 228, 226, 0.16)",
            backgroundColor: "rgba(11, 11, 11, 0.35)",
          }}
        >
          <label className="flex cursor-pointer flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-sm text-white/80 hover:border-[#D4AF37]/60">
            <span className="flex items-center gap-1.5 font-semibold">
              <Upload className="h-3.5 w-3.5" /> Add a beat
            </span>
            <span className="text-[11px] text-muted-foreground">
              An instrumental file, up to 50 MB. It downloads any time.
            </span>
            <input
              type="file"
              accept={BEAT_FILE_ACCEPT}
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                // The File is read after an upload starts, never after clearing the input: Safari drops a blob whose
                // input was reset in the same tick (founder, 2026-12-07: "won't upload from the picker").
                window.setTimeout(() => {
                  event.target.value = "";
                }, 0);
                void uploadBeat(file);
              }}
            />
          </label>
          {/* A beat that already lives in Drive (founder, 2026-12-09): picked there, then added like a chosen file. */}
          <div className="sm:col-span-1">
            <DrivePickButton
              label="Add a beat from Google Drive"
              disabled={busy}
              onFiles={(picked) => {
                const picked0 = picked[0];
                if (picked0) void uploadBeat(picked0);
              }}
            />
          </div>
          {/* Pick a Beat (founder, 2026-12-09): the same Beat Hub catalog, with a genre search, over the demo. */}
          {onPickBeat ? (
            <button
              type="button"
              onClick={onPickBeat}
              disabled={busy}
              className="flex flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-left text-sm text-white/80 hover:border-[#4D8CFF]/45 sm:col-span-2"
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <Music className="h-3.5 w-3.5" /> Pick a Beat
              </span>
              <span className="text-[11px] text-muted-foreground">
                Choose a beat from BEAT STORE. It locks as the reference lane, so your voice records on its own lane.
              </span>
            </button>
          ) : null}
          <div className="flex flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <Repeat className="h-3.5 w-3.5" /> Use a piano loop
            </span>
            {ideas.length ? (
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Select value={ideaId || ideas[0]?.id || ""} onValueChange={setIdeaId}>
                  <SelectTrigger
                    className="h-8 min-w-0 flex-1 text-xs"
                    aria-label="Piano idea for the demo"
                  >
                    <SelectValue placeholder="Pick an idea" />
                  </SelectTrigger>
                  <SelectContent>
                    {ideas.map((idea) => (
                      <SelectItem key={idea.id} value={idea.id}>
                        {idea.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  min={1}
                  max={MAX_PIANO_LOOP_MINUTES}
                  value={loopMinutes}
                  aria-label="Loop minutes"
                  onChange={(event) =>
                    setLoopMinutes(
                      Math.min(
                        MAX_PIANO_LOOP_MINUTES,
                        Math.max(1, Number(event.target.value) || 1),
                      ),
                    )
                  }
                  className="h-8 w-16 text-xs"
                />
                <Button
                  size="sm"
                  className="h-8 rounded-full bg-white/95 font-semibold text-[#004AAD] hover:bg-white"
                  onClick={() => void applyPianoBed()}
                  disabled={busy}
                >
                  Use
                </Button>
              </div>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                Save a piano idea above first — a demo starts from a loop or an instrumental.
              </span>
            )}
            <span className="mt-1 text-[10px] text-muted-foreground">
              1–{MAX_PIANO_LOOP_MINUTES} minutes. The loop becomes the floor of the demo.
            </span>
          </div>
        </div>
      ) : null}

      {!bed && !canEdit ? (
        <p className="mt-3 rounded-xl border border-dashed border-white/15 bg-black/20 p-3 text-sm text-white/50">
          The writer hasn't started the demo yet. Once they set a beat or a piano loop, their stems
          appear here.
        </p>
      ) : null}

      {/* Record a stem: the bed and every saved stem play from 00:00 while the vocal is captured. */}
      {canEdit ? (
        <div
          className="relative mt-3 overflow-hidden rounded-2xl border"
          style={{
            backgroundColor: "rgba(11, 11, 11, 0.65)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            borderColor: "rgba(229, 228, 226, 0.12)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.06)",
          }}
        >
          {/* Metallic corner accents, so the drawer reads as a rack unit and not a card. */}
          <span
            aria-hidden
            className="pointer-events-none absolute left-1.5 top-1.5 h-2.5 w-2.5 rounded-tl border-l border-t border-[#E5E4E2]/40"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-tr border-r border-t border-[#E5E4E2]/40"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-1.5 left-1.5 h-2.5 w-2.5 rounded-bl border-b border-l border-[#E5E4E2]/40"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-1.5 right-1.5 h-2.5 w-2.5 rounded-br border-b border-r border-[#E5E4E2]/40"
          />

          <button
            type="button"
            onClick={() => setRackOpen(!rackOpen)}
            aria-expanded={rackOpen}
            className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left"
          >
            <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/60">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#E5E4E2]/70" /> Booth &amp; Mic Rack
            </span>
            <span className="flex items-center gap-2 font-mono text-[10px] tabular-nums text-white/55">
              <span>{micGain.toFixed(1)}×</span>
              <span className="h-3 w-px bg-white/15" />
              <span>{latencyMs} MS</span>
              <span className="h-3 w-px bg-white/15" />
              <span>{echoGuard ? "SPK" : "STUDIO"}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${rackOpen ? "rotate-180" : ""}`}
              />
            </span>
          </button>

          {!hasBed && canEdit ? (
            <p className="border-t border-[#E5E4E2]/10 px-3 py-2 text-[11px] text-white/45">
              A demo starts with an instrumental or a recorded piano loop. Set one first.
            </p>
          ) : null}

          <div className="space-y-2 border-t border-[#E5E4E2]/10 px-3 py-2.5" hidden={!rackOpen}>
            {/* The meter reads the processed signal, so the artist sees what the take will actually hold. */}
            {recording ? (
              <div className="flex items-center gap-2" aria-label="Vocal input level">
                <span className="w-8 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  Mic
                </span>
                <div className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full transition-[width] duration-75 ${
                      levelPercent > 92
                        ? "bg-destructive"
                        : levelPercent > 70
                          ? "bg-[#FFD700]"
                          : "bg-[#4D8CFF]"
                    }`}
                    style={{ width: `${levelPercent}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-[10px] tabular-nums text-[#E5E4E2]/70">
                  {levelPercent}%
                </span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[#E5E4E2]/10 bg-white/[0.03] px-2.5 py-2">
              <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-white/50">
                Mic gain
                <input
                  type="range"
                  min={MIN_MIC_GAIN}
                  max={MAX_MIC_GAIN}
                  step={0.1}
                  value={micGain}
                  onChange={(event) => setMicGain(Number(event.target.value))}
                  aria-label="Mic gain"
                  className="h-1.5 w-20 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#E5E4E2]"
                />
                <span className="w-10 font-mono tabular-nums text-[#E5E4E2] [text-shadow:0_0_8px_rgba(229,228,226,0.35)]">
                  {micGain.toFixed(1)}×
                </span>
              </label>

              <Button
                size="sm"
                variant="outline"
                aria-pressed={echoGuard}
                onClick={() => setEchoGuard(!echoGuard)}
                className={`h-7 rounded-full px-2.5 text-[11px] ${
                  echoGuard
                    ? "border-[#4D8CFF]/60 bg-white/95 font-semibold text-[#004AAD] shadow-[0_0_14px_rgba(77,140,255,0.35)]"
                    : "border-white/12 bg-white/5 text-white/65 hover:text-white"
                }`}
                title="Speaker mode turns on echo cancellation, so the beat playing through your speakers stays out of the take."
              >
                <Circle className="h-3 w-3" /> Speaker mode · echo guard
              </Button>

              <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-white/50">
                Sync
                <input
                  type="range"
                  min={0}
                  max={MAX_LATENCY_MS}
                  step={5}
                  value={latencyMs}
                  onChange={(event) => setLatencyMs(normalizeLatencyMs(event.target.value))}
                  aria-label="Sync latency offset in milliseconds"
                  className="h-1.5 w-20 cursor-pointer appearance-none rounded-full bg-muted accent-[#FFD700]"
                />
                <span className="w-14 font-mono tabular-nums text-[#E5E4E2] [text-shadow:0_0_8px_rgba(229,228,226,0.35)]">
                  {latencyMs} MS
                </span>
              </label>
              <Button
                size="sm"
                variant="outline"
                className="h-7 rounded-full border-white/12 bg-white/5 px-2 text-[11px] text-white/65 hover:bg-white/10 hover:text-white"
                onClick={() => setLatencyMs(BLUETOOTH_LATENCY_MS)}
              >
                Bluetooth
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 rounded-full px-2 text-[11px] text-white/55 hover:bg-white/5 hover:text-white"
                onClick={() => void calibrate()}
                disabled={calibrating}
              >
                {calibrating ? <Loader2 className="h-3 w-3 animate-spin" /> : null} Auto-calibrate
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {exportNote ? <p className="mt-2 font-mono text-[11px] text-white/45">{exportNote}</p> : null}

      {draft ? (
        <div
          className="relative mt-3 overflow-hidden rounded-2xl border px-3 py-2.5"
          style={{
            backgroundColor: "rgba(255, 255, 255, 0.04)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            borderColor: "rgba(229, 228, 226, 0.18)",
            boxShadow: "0 0 18px rgba(77, 140, 255, 0.12), inset 0 1px 0 rgba(255,255,255,0.06)",
          }}
        >
          <div className="flex items-center gap-2">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/90 text-[#004AAD]">
              <Mic className="h-3 w-3" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">New take · not saved yet</p>
              <p className="truncate whitespace-nowrap font-mono text-[10px] tabular-nums text-white/45">
                {clock(draft.durationSec)}
                {draft.offsetMs ? ` · ${draft.offsetMs} MS` : " · no sync"}
              </p>
            </div>
          </div>
          <LaneWave
            peaks={peaks[PENDING_ID]}
            tone="white"
            live={laneLive}
            progress={laneProgress}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={toggleTransport}
              disabled={buffering}
              className="h-8 rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {playing ? "Stop" : "Play take over the bed"}
            </Button>
            <span className="text-[10px] text-white/35">Hear it with the bed before saving.</span>
          </div>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <Label htmlFor={`stem-label-${songId}`} className="text-xs">
                What is this stem?
              </Label>
              <Input
                id={`stem-label-${songId}`}
                value={label}
                onChange={(event) => setLabel(event.target.value.slice(0, 60))}
                placeholder="Lead vocal"
                disabled={busy}
                className="h-8 text-xs"
              />
            </div>
            <Button
              size="sm"
              onClick={() => void saveStem()}
              disabled={busy || !label.trim()}
              className={
                draftPulse
                  ? "h-8 animate-pulse rounded-full border border-[#4D8CFF]/50 bg-white/95 font-semibold text-[#004AAD] ring-2 ring-[#D4AF37]/70 shadow-[0_0_16px_rgba(212,175,55,0.45)]"
                  : "h-8 rounded-full bg-white/95 font-semibold text-[#004AAD] hover:bg-white"
              }
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {busy ? stage || "Saving…" : "Save stem"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={discardDraft}
              disabled={busy}
              className="h-8 rounded-full text-white/55 hover:bg-white/5 hover:text-white"
            >
              Discard
            </Button>
          </div>
        </div>
      ) : null}

      {demo.stems.length ? (
        <ul className="mt-3 space-y-1.5">
          {demo.stems.map((stem) => {
            const fader = faderFor(stem.id, stem.kind);
            return (
              <li
                key={stem.id}
                className="relative overflow-hidden rounded-2xl border px-3 py-2.5"
                style={{
                  backgroundColor: "rgba(255, 255, 255, 0.04)",
                  backdropFilter: "blur(10px)",
                  WebkitBackdropFilter: "blur(10px)",
                  borderColor: "rgba(229, 228, 226, 0.12)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)",
                }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-white/90 text-[#004AAD]">
                    {stem.kind === "piano" ? (
                      <Music className="h-3 w-3" />
                    ) : (
                      <Mic className="h-3 w-3" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{stem.label}</p>
                    <p className="truncate whitespace-nowrap font-mono text-[10px] tabular-nums text-white/45">
                      {stem.kind === "piano" ? "Piano" : "Vocal"} · {clock(stem.durationSec)}
                      {stem.offsetMs ? ` · ${stem.offsetMs} ms sync` : ""}
                    </p>
                  </div>
                  {stem.url ? (
                    <a
                      href={stem.url}
                      download={`${stem.label}.${stem.key.split(".").pop() || "webm"}`}
                      aria-label={`Download ${stem.label}`}
                      className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                  ) : null}
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => void removeStem(stem.id)}
                      disabled={busy}
                      aria-label={`Delete ${stem.label}`}
                      className="grid h-7 w-7 place-items-center rounded-full text-white/45 hover:bg-white/5 hover:text-[#fca5a5]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
                <LaneWave
                  peaks={peaks[stem.id]}
                  tone="white"
                  live={laneLive}
                  progress={laneProgress}
                />
                <div className="mt-2 flex flex-wrap items-center gap-2 pl-8">
                  <input
                    type="range"
                    min={0}
                    max={MAX_TRACK_VOLUME}
                    step={0.01}
                    value={fader.volume}
                    onChange={(event) =>
                      setFader(stem.id, { volume: Number(event.target.value) }, stem.kind)
                    }
                    aria-label={`${stem.label} volume`}
                    className="h-1.5 w-24 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#E5E4E2] sm:w-32"
                  />
                  <span className="w-9 font-mono text-[10px] tabular-nums text-white/55">
                    {Math.round(fader.volume * 100)}%
                  </span>
                  <MixerButtons
                    fader={fader}
                    label={stem.label}
                    onMute={() => setFader(stem.id, { muted: !fader.muted }, stem.kind)}
                    onSolo={() => setFader(stem.id, { solo: !fader.solo }, stem.kind)}
                  />
                  {stem.kind === "vocal" ? (
                    <Select
                      value={fader.fx}
                      onValueChange={(value) =>
                        setFader(stem.id, { fx: value as StemFx }, stem.kind)
                      }
                    >
                      <SelectTrigger
                        className={`h-6 w-[134px] gap-1 rounded-full border px-2 text-[10px] font-semibold transition ${
                          fader.fx !== "raw"
                            ? "border-[#4D8CFF]/60 bg-white/95 text-[#004AAD] shadow-[0_0_14px_rgba(77,140,255,0.35)]"
                            : "border-white/10 bg-white/5 text-white/60 hover:text-white"
                        }`}
                        aria-label={`${stem.label} vocal FX`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FX_PRESETS.map((preset) => (
                          <SelectItem key={preset.id} value={preset.id} className="text-xs">
                            {preset.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-white/40">
          Stems you record here stay private to the song: every accepted co-writer, and the producer
          you invite, hears them with the words.
        </p>
      )}

      {error ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-2 text-sm text-[#fca5a5]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      ) : null}
    </section>
    </>
  );
}

function MixerButtons({
  fader,
  label,
  onMute,
  onSolo,
}: {
  fader: Fader;
  label: string;
  onMute: () => void;
  onSolo: () => void;
}) {
  return (
    <span className="flex items-center gap-1">
      <button
        type="button"
        onClick={onMute}
        aria-pressed={fader.muted}
        aria-label={`Mute ${label}`}
        title={`Mute ${label}`}
        className={`grid h-6 w-6 place-items-center rounded-md border text-[10px] font-black transition ${
          fader.muted
            ? "border-[#ef4444]/70 bg-[#ef4444]/20 text-[#fca5a5] shadow-[0_0_12px_rgba(239,68,68,0.4)]"
            : "border-white/10 bg-white/5 text-white/50 hover:text-white"
        }`}
      >
        M
      </button>
      <button
        type="button"
        onClick={onSolo}
        aria-pressed={fader.solo}
        aria-label={`Solo ${label}`}
        title={`Solo ${label}`}
        className={`grid h-6 w-6 place-items-center rounded-md border text-[10px] font-black transition ${
          fader.solo
            ? "border-[#D4AF37]/80 bg-[#D4AF37]/20 text-[#F2E3A1] shadow-[0_0_12px_rgba(212,175,55,0.45)]"
            : "border-white/10 bg-white/5 text-white/50 hover:text-white"
        }`}
      >
        S
      </button>
    </span>
  );
}

/** A flat fallback picture while a lane's buffer is still being decoded. */
const DEFAULT_WAVE = Array.from({ length: 64 }, (_, index) => {
  const value = 0.34 + 0.2 * Math.sin(index / 2.7) + 0.12 * Math.cos(index / 5.3);
  return Math.max(0.12, Math.min(1, value));
});

/**
 * A studio lane's waveform strip, with the one playhead laser every lane shares. It is a picture of the decoded
 * buffer, never a second audio path: playback, recording and the export stay exactly as they were.
 */
function LaneWave({
  peaks,
  tone,
  live,
  progress,
}: {
  peaks?: number[] | undefined;
  tone: "gold" | "white";
  live: boolean;
  progress: number;
}) {
  const bars = peaks && peaks.length > 2 ? peaks : DEFAULT_WAVE;
  const gradientId = `wave-${useId().replace(/[:]/g, "")}`;
  return (
    <div className="relative mt-2 h-9 overflow-hidden rounded-lg border border-white/5 bg-black/45">
      <svg
        aria-hidden
        className="absolute inset-0 h-full w-full"
        viewBox={`0 0 ${bars.length * 2} 100`}
        preserveAspectRatio="none"
        style={{
          filter:
            tone === "gold"
              ? "drop-shadow(0 0 2px rgba(212, 175, 55, 0.5))"
              : "drop-shadow(0 0 2px rgba(255, 255, 255, 0.4))",
        }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            {tone === "gold" ? (
              <>
                <stop offset="0%" stopColor="#E5E4E2" />
                <stop offset="100%" stopColor="#D4AF37" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.45)" />
              </>
            )}
          </linearGradient>
        </defs>
        {bars.map((value, index) => {
          const height = Math.round(Math.max(0.1, Math.min(1, value)) * 88);
          return (
            <rect
              key={index}
              x={index * 2 + 0.35}
              y={(100 - height) / 2}
              width={1.3}
              height={height}
              rx={0.45}
              fill={`url(#${gradientId})`}
              opacity={live ? 0.95 : 0.72}
            />
          );
        })}
      </svg>
      {live ? (
        <span
          aria-hidden
          className="absolute inset-y-0 w-px bg-white"
          style={{
            left: `${Math.max(0, Math.min(99.6, progress))}%`,
            boxShadow: "0 0 10px #FFFFFF",
          }}
        />
      ) : null}
    </div>
  );
}
