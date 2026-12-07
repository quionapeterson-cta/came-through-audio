import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Circle,
  Loader2,
  Music2,
  Play,
  Repeat,
  Save,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { CountInBadge } from "@/components/CountInBadge";
import { playCountIn, readCountIn, writeCountIn, type CountInChoice } from "@/lib/count-in";
import { cn } from "@/lib/utils";
import {
  GENRE_VOICINGS,
  MAX_PIANO_LOOP_MINUTES,
  MAX_PIANO_NOTES,
  PIANO_MIDDLE_C,
  ROOT_NOTES,
  SCALE_MODES,
  buildChordPads,
  isInKey,
  pianoKeys,
  type GenreVoicing,
  type PianoIdea,
  type PianoNote,
  type RootNote,
  type ScaleMode,
} from "@/lib/journal";

/**
 * The journal's 88-key reference piano (A0–C8) and chord pads (founder, 2026-12-07: a real concert range that scrolls,
 * opening on middle C). Everything is synthesized in the browser with the Web Audio API, so the suite works offline and
 * no sample downloads sit between a writer and an idea.
 *
 * The keybed scrolls sideways; the QWERTY letters stay on C3–B4 so a computer keyboard can still play, and the piano
 * records what it hears into a progression the member can name, replay and save onto the song's page.
 */
const QWERTY_MAP = [
  "z",
  "s",
  "x",
  "d",
  "c",
  "v",
  "g",
  "b",
  "h",
  "n",
  "j",
  "m",
  "q",
  "2",
  "w",
  "3",
  "e",
  "r",
  "5",
  "t",
  "6",
  "y",
  "7",
  "u",
] as const;

const KEYS = pianoKeys();
/** The two octaves the computer keyboard covers, C3–B4. */
const TYPING_FIRST_MIDI = 48;
const KEY_LABEL = new Map<number, string>(
  QWERTY_MAP.map((letter, index) => [TYPING_FIRST_MIDI + index, letter]),
);
const MIDI_BY_LETTER = new Map<string, number>(
  QWERTY_MAP.map((letter, index) => [letter, TYPING_FIRST_MIDI + index]),
);

const WHITE_PX = 26;
const BLACK_PX = 16;
const MAX_VOICES = 16;

/** The partials of a struck string, quieting as they climb, plus a soft sub for the body. */
const PARTIALS = [
  { ratio: 1, gain: 0.55, detune: 0 },
  { ratio: 2.003, gain: 0.3, detune: 2 },
  { ratio: 3.002, gain: 0.15, detune: -3 },
  { ratio: 4.01, gain: 0.085, detune: 3 },
  { ratio: 5.02, gain: 0.045, detune: -4 },
  { ratio: 6.03, gain: 0.025, detune: 4 },
  { ratio: 0.5, gain: 0.09, detune: 0 },
] as const;

type Voice = {
  gain: GainNode;
  filter: BiquadFilterNode;
  oscillators: OscillatorNode[];
};

type Engine = {
  ctx: AudioContext;
  master: GainNode;
  voices: Map<number, Voice>;
  nodes: AudioNode[];
};

function audioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return ctor ?? null;
}

function frequencyOf(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable === true
  );
}

/** A short room behind the piano, so a held chord rings instead of clicking on and off. */
function reverbImpulse(ctx: AudioContext, seconds = 1.7): AudioBuffer {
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

function clock(ms: number): string {
  const seconds = Math.max(0, ms / 1000);
  return `${Math.floor(seconds)}.${String(Math.floor((seconds % 1) * 10))}s`;
}

export function JournalPiano({
  root,
  mode,
  genre,
  ideas,
  canEdit,
  onRootChange,
  onModeChange,
  onGenreChange,
  onSaveIdea,
  onDeleteIdea,
}: {
  root: RootNote;
  mode: ScaleMode;
  genre: GenreVoicing;
  ideas: PianoIdea[];
  /** A co-writer with view access listens and loops, but never records or saves an idea. */
  canEdit: boolean;
  onRootChange: (value: RootNote) => void;
  onModeChange: (value: ScaleMode) => void;
  onGenreChange: (value: GenreVoicing) => void;
  onSaveIdea: (idea: PianoIdea) => Promise<void> | void;
  onDeleteIdea: (id: string) => Promise<void> | void;
}) {
  const engineRef = useRef<Engine | null>(null);
  const timersRef = useRef<Set<number>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pressed, setPressed] = useState<ReadonlySet<number>>(() => new Set());
  const [activePads, setActivePads] = useState<ReadonlySet<number>>(() => new Set());
  const [audioReady, setAudioReady] = useState(false);

  const [recording, setRecording] = useState(false);
  const [recordMs, setRecordMs] = useState(0);
  const [draft, setDraft] = useState<PianoNote[] | null>(null);
  const [countIn, setCountIn] = useState<CountInChoice>(() => readCountIn());
  const [countDown, setCountDown] = useState(0);
  const countAbortRef = useRef<AbortController | null>(null);

  const changeCountIn = useCallback((next: CountInChoice) => {
    setCountIn(next);
    writeCountIn(next);
  }, []);

  useEffect(() => () => countAbortRef.current?.abort(), []);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loopingId, setLoopingId] = useState<string | null>(null);
  const [loopMinutes, setLoopMinutes] = useState(2);
  const loopTimerRef = useRef<number | null>(null);
  const loopEndsAtRef = useRef(0);

  const recordingRef = useRef(false);
  const startAtRef = useRef(0);
  const heldRef = useRef<Map<number, number>>(new Map());
  const draftRef = useRef<PianoNote[]>([]);
  const timerRef = useRef<number | null>(null);

  const pads = buildChordPads(root, mode, genre);
  const whites = useMemo(() => KEYS.filter((key) => !key.black), []);
  const blacks = useMemo(() => KEYS.filter((key) => key.black), []);
  const whiteIndexById = useMemo(
    () => new Map(whites.map((key, index) => [key.midi, index])),
    [whites],
  );

  const schedule = useCallback((run: () => void, delay: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      run();
    }, delay);
    timersRef.current.add(id);
  }, []);

  const releaseNote = useCallback(
    (midi: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      const voice = engine.voices.get(midi);
      if (!voice) return;
      engine.voices.delete(midi);
      const now = engine.ctx.currentTime;
      try {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(Math.max(voice.gain.gain.value, 0.0001), now);
        voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      } catch {
        /* a context that is already closing has nothing left to release */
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

      if (recordingRef.current) {
        const startedAt = heldRef.current.get(midi);
        if (startedAt !== undefined) {
          heldRef.current.delete(midi);
          const at = Math.max(0, startedAt);
          const dur = Math.max(60, Date.now() - startAtRef.current - at);
          if (draftRef.current.length < MAX_PIANO_NOTES) {
            draftRef.current.push({ midi, at: Math.round(at), dur: Math.round(dur) });
          }
        }
      }
    },
    [schedule],
  );

  const startNote = useCallback(
    (midi: number, capture = true) => {
      const Ctor = audioContextConstructor();
      if (!Ctor) return;

      let engine = engineRef.current;
      if (!engine) {
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = 0.22;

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

        engine = { ctx, master, voices: new Map(), nodes: [master, compressor, reverb, wet] };
        engineRef.current = engine;
        setAudioReady(true);
      }
      if (engine.ctx.state === "suspended") void engine.ctx.resume();

      // Re-pressing a held key retriggers it rather than stacking a second voice.
      releaseNote(midi);

      // Oldest-first drop keeps a fast run or a heavy chord from piling up oscillators.
      if (engine.voices.size >= MAX_VOICES) {
        const oldest = engine.voices.keys().next().value;
        if (typeof oldest === "number") releaseNote(oldest);
      }

      const now = engine.ctx.currentTime;
      const frequency = frequencyOf(midi);
      const gain = engine.ctx.createGain();
      const filter = engine.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = Math.min(12000, 1500 + frequency * 4.5);
      filter.Q.value = 0.5;
      gain.connect(filter);
      filter.connect(engine.master);

      const oscillators: OscillatorNode[] = [];
      for (const partial of PARTIALS) {
        const osc = engine.ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = frequency * partial.ratio;
        osc.detune.value = partial.detune;
        const partialGain = engine.ctx.createGain();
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

      // A grand's envelope: a hammer's quick strike, the bloom, then a long tail that shortens up the keyboard.
      const tail = Math.max(1.7, 5.4 - (midi - 21) / 26);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.5, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.55);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tail);

      engine.voices.set(midi, { gain, filter, oscillators });

      if (capture && recordingRef.current) {
        const at = Date.now() - startAtRef.current;
        if (!heldRef.current.has(midi)) heldRef.current.set(midi, at);
      }
    },
    [releaseNote],
  );

  const pressKey = useCallback(
    (midi: number) => {
      startNote(midi);
      setPressed((current) => new Set(current).add(midi));
    },
    [startNote],
  );

  const liftKey = useCallback(
    (midi: number) => {
      releaseNote(midi);
      setPressed((current) => {
        if (!current.has(midi)) return current;
        const next = new Set(current);
        next.delete(midi);
        return next;
      });
    },
    [releaseNote],
  );

  const playPad = useCallback(
    (pad: { degree: number; notes: number[] }) => {
      setActivePads((current) => new Set(current).add(pad.degree));
      schedule(() => {
        setActivePads((current) => {
          if (!current.has(pad.degree)) return current;
          const next = new Set(current);
          next.delete(pad.degree);
          return next;
        });
      }, 750);

      // Root in the bass plus the pad's own voicing, spread just enough to sound played rather than triggered.
      const notes = [pad.notes[0]! - 12, ...pad.notes];
      notes.forEach((note, index) => {
        schedule(() => {
          startNote(note);
          schedule(() => releaseNote(note), 1050);
        }, index * 45);
      });
    },
    [releaseNote, schedule, startNote],
  );

  const stopRecording = useCallback(() => {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const now = Date.now();
    for (const [midi, at] of heldRef.current) {
      const dur = Math.max(60, now - startAtRef.current - at);
      if (draftRef.current.length < MAX_PIANO_NOTES) {
        draftRef.current.push({ midi, at: Math.round(at), dur: Math.round(dur) });
      }
    }
    heldRef.current.clear();
    setRecording(false);
    const notes = draftRef.current.slice().sort((a, b) => a.at - b.at);
    draftRef.current = [];
    setDraft(notes.length ? notes : null);
    setName((current) => current || `Idea ${ideas.length + 1}`);
    toast.success(
      notes.length
        ? `Caught ${notes.length} note${notes.length === 1 ? "" : "s"}. Name it and save.`
        : "Nothing was played while recording.",
    );
  }, [ideas.length]);

  const beginCapture = useCallback(() => {
    setDraft(null);
    draftRef.current = [];
    heldRef.current.clear();
    startAtRef.current = Date.now();
    recordingRef.current = true;
    setRecording(true);
    setRecordMs(0);
    timerRef.current = window.setInterval(() => {
      setRecordMs(Date.now() - startAtRef.current);
    }, 100);
  }, []);

  /** Count-in first (founder, 2026-12-07): the clicks go out, then the take catches whatever follows the one. */
  const startRecording = useCallback(async () => {
    if (recordingRef.current || countDown > 0) return;
    if (countIn > 0) {
      const controller = new AbortController();
      countAbortRef.current = controller;
      const finished = await playCountIn(countIn, {
        onBeat: setCountDown,
        signal: controller.signal,
      });
      countAbortRef.current = null;
      setCountDown(0);
      if (!finished) return;
    }
    beginCapture();
  }, [beginCapture, countDown, countIn]);

  const cancelCountIn = useCallback(() => {
    countAbortRef.current?.abort();
    countAbortRef.current = null;
    setCountDown(0);
  }, []);

  const playIdea = useCallback(
    (idea: PianoIdea) => {
      if (!idea.notes.length) return;
      setPlayingId(idea.id);
      const last = idea.notes.reduce((end, note) => Math.max(end, note.at + note.dur), 0);
      for (const note of idea.notes) {
        schedule(() => startNote(note.midi, false), note.at);
        schedule(() => releaseNote(note.midi), note.at + note.dur);
      }
      schedule(() => {
        setPlayingId(null);
      }, last + 400);
    },
    [releaseNote, schedule, startNote],
  );

  const stopLoop = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    loopEndsAtRef.current = 0;
    setLoopingId(null);
  }, []);

  // "Loop the piano" (founder, 2026-12-07): the chosen idea repeats until its minutes run out, fifteen at most.
  const startLoop = useCallback(
    (idea: PianoIdea) => {
      stopLoop();
      const minutes = Math.min(MAX_PIANO_LOOP_MINUTES, Math.max(1, loopMinutes));
      loopEndsAtRef.current = Date.now() + minutes * 60_000;
      setLoopingId(idea.id);
      const tick = () => {
        if (!loopEndsAtRef.current || Date.now() >= loopEndsAtRef.current) {
          stopLoop();
          return;
        }
        const last = idea.notes.reduce((end, note) => Math.max(end, note.at + note.dur), 0);
        playIdea(idea);
        loopTimerRef.current = window.setTimeout(tick, Math.max(600, last + 300));
      };
      tick();
      toast.success(`Looping “${idea.name}” for ${minutes} min.`);
    },
    [loopMinutes, playIdea, stopLoop],
  );

  const saveIdea = async () => {
    const notes = draft;
    if (!notes?.length) return;
    setSaving(true);
    try {
      await onSaveIdea({
        id: `idea-${crypto.randomUUID()}`,
        name: name.trim().slice(0, 60) || `Idea ${ideas.length + 1}`,
        notes,
        createdAt: new Date().toISOString(),
      });
      setDraft(null);
      setName("");
      toast.success("Piano idea saved on this page.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save that idea.");
    } finally {
      setSaving(false);
    }
  };

  // Keyboard play is desktop-only by nature, and never steals typing from a form.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const midi = MIDI_BY_LETTER.get(event.key.toLowerCase());
      if (midi === undefined) return;
      event.preventDefault();
      pressKey(midi);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const midi = MIDI_BY_LETTER.get(event.key.toLowerCase());
      if (midi === undefined) return;
      liftKey(midi);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [liftKey, pressKey]);

  // Open on middle C, so the first hand-sized window is the one a writer reaches for.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const center = whiteIndexById.get(PIANO_MIDDLE_C);
    if (center === undefined) return;
    scroller.scrollLeft = Math.max(0, center * WHITE_PX - (scroller.clientWidth - WHITE_PX) / 2);
  }, [whiteIndexById]);

  // One cleanup for the whole suite: pending chord releases, live voices, the master bus and the context itself.
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (loopTimerRef.current !== null) window.clearTimeout(loopTimerRef.current);
      const engine = engineRef.current;
      engineRef.current = null;
      if (!engine) return;
      for (const voice of engine.voices.values()) {
        for (const osc of voice.oscillators) {
          try {
            osc.stop();
          } catch {
            /* already stopped */
          }
          osc.disconnect();
        }
        voice.filter.disconnect();
        voice.gain.disconnect();
      }
      engine.voices.clear();
      for (const node of engine.nodes) node.disconnect();
      void engine.ctx.close().catch(() => {});
    };
  }, []);

  const shiftOctave = (direction: 1 | -1) => {
    scrollRef.current?.scrollBy({ left: direction * WHITE_PX * 12, behavior: "smooth" });
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-lg sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#004AAD]/20 text-[#4D8CFF]">
            <Music2 className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold tracking-wide">Reference Piano</h3>
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              {audioReady
                ? "88 keys · A0–C8 · scroll for octaves"
                : "Tap a key or a chord to wake the audio"}
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[#FFD700]/40 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#FFD700]">
          {root} {mode}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <label className="space-y-1">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Root
          </span>
          <Select value={root} onValueChange={(value) => onRootChange(value as RootNote)}>
            <SelectTrigger className="h-8 bg-background/60 text-xs" aria-label="Root note">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROOT_NOTES.map((note) => (
                <SelectItem key={note} value={note}>
                  {note}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="space-y-1">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Scale / Mode
          </span>
          <Select value={mode} onValueChange={(value) => onModeChange(value as ScaleMode)}>
            <SelectTrigger className="h-8 bg-background/60 text-xs" aria-label="Scale or mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCALE_MODES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="space-y-1">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Genre Voicing
          </span>
          <Select value={genre} onValueChange={(value) => onGenreChange(value as GenreVoicing)}>
            <SelectTrigger className="h-8 bg-background/60 text-xs" aria-label="Genre voicing">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GENRE_VOICINGS.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>

      <div className="mt-4 flex items-center gap-1">
        <button
          type="button"
          aria-label="Scroll down an octave"
          onClick={() => shiftOctave(-1)}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div
          ref={scrollRef}
          className="min-w-0 flex-1 touch-pan-x overflow-x-auto overscroll-x-contain pb-1"
        >
          <div
            className="relative select-none"
            style={{ width: whites.length * WHITE_PX }}
            onContextMenu={(event) => event.preventDefault()}
            role="group"
            aria-label={`Piano in ${root} ${mode}, A0 to C8`}
          >
            <div className="flex h-28 gap-0 sm:h-32">
              {whites.map((key) => {
                const inKey = isInKey(key.midi, root, mode);
                const held = pressed.has(key.midi);
                const label = KEY_LABEL.get(key.midi);
                return (
                  <button
                    key={key.midi}
                    type="button"
                    data-midi={key.midi}
                    aria-label={`${key.name}${inKey ? ", in key" : ""}`}
                    aria-pressed={held}
                    style={{ width: WHITE_PX }}
                    onPointerDown={(event) => {
                      if (event.pointerType !== "touch") event.preventDefault();
                      event.currentTarget.setPointerCapture?.(event.pointerId);
                      pressKey(key.midi);
                    }}
                    onPointerUp={() => liftKey(key.midi)}
                    onPointerLeave={() => liftKey(key.midi)}
                    onPointerCancel={() => liftKey(key.midi)}
                    onLostPointerCapture={() => liftKey(key.midi)}
                    className={cn(
                      "relative shrink-0 rounded-b-md border border-black/25 transition-[transform,background-color] duration-75",
                      held
                        ? "translate-y-[2px] bg-[#4D8CFF]"
                        : inKey
                          ? "bg-[#E5E4E2] shadow-[inset_0_-5px_0_#4D8CFF]"
                          : "bg-[#E5E4E2]/45 opacity-60",
                    )}
                  >
                    <span className="absolute inset-x-0 bottom-2 flex flex-col items-center gap-0.5">
                      {label ? (
                        <span className="text-[8px] font-semibold uppercase tracking-wide text-[#0b0b0b]/50">
                          {label}
                        </span>
                      ) : null}
                      {key.name.startsWith("C") ? (
                        <span className="text-[9px] font-bold text-[#0b0b0b]/70">{key.name}</span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pointer-events-none absolute inset-x-0 top-0 h-24">
              {blacks.map((key) => {
                const inKey = isInKey(key.midi, root, mode);
                const held = pressed.has(key.midi);
                const before = whiteIndexById.get(key.midi - 1) ?? 0;
                const left = before * WHITE_PX + WHITE_PX - BLACK_PX / 2;
                return (
                  <button
                    key={key.midi}
                    type="button"
                    aria-label={`${key.name}${inKey ? ", in key" : ""}`}
                    aria-pressed={held}
                    style={{ left, width: BLACK_PX }}
                    onPointerDown={(event) => {
                      if (event.pointerType !== "touch") event.preventDefault();
                      event.currentTarget.setPointerCapture?.(event.pointerId);
                      pressKey(key.midi);
                    }}
                    onPointerUp={() => liftKey(key.midi)}
                    onPointerLeave={() => liftKey(key.midi)}
                    onPointerCancel={() => liftKey(key.midi)}
                    onLostPointerCapture={() => liftKey(key.midi)}
                    className={cn(
                      "pointer-events-auto absolute top-0 flex h-full items-end justify-center rounded-b-md border border-black/60 pb-2 text-[8px] font-semibold transition-transform duration-75",
                      held
                        ? "translate-y-[2px] bg-[#004AAD] text-white"
                        : inKey
                          ? "bg-[#0b0b0b] text-[#FFD700] shadow-[inset_0_-5px_0_#FFD700]"
                          : "bg-[#0b0b0b]/70 text-white/35",
                    )}
                  >
                    <span>{KEY_LABEL.get(key.midi) ?? ""}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <button
          type="button"
          aria-label="Scroll up an octave"
          onClick={() => shiftOctave(1)}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border text-muted-foreground hover:text-foreground"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Ideas: the piano listens, the member names what they played, and the page keeps it with the lyrics. */}
      <div className="mt-3 rounded-xl border border-border bg-background/40 p-2">
        <div className="flex flex-wrap items-center gap-2">
          {!canEdit ? (
            <span className="text-[11px] text-muted-foreground">
              Listen and loop the saved ideas. Only a writer with edit access can add one.
            </span>
          ) : recording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="flex items-center gap-1.5 rounded-full border border-red-500 bg-red-500/15 px-2.5 py-1.5 text-[11px] font-bold text-red-400"
            >
              <Square className="h-3 w-3 fill-current" /> Stop · {clock(recordMs)}
            </button>
          ) : countDown > 0 ? (
            <button
              type="button"
              onClick={cancelCountIn}
              className="flex items-center gap-1.5 rounded-full border border-[#FFD700] bg-[#FFD700]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#FFD700]"
            >
              <span className="grid h-4 w-4 place-items-center rounded-full bg-[#FFD700] text-[10px] font-black tabular-nums text-black">
                {countDown}
              </span>
              Count-in · tap to cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="flex items-center gap-1.5 rounded-full border border-[#FFD700]/60 bg-[#FFD700]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#FFD700] hover:bg-[#FFD700]/20"
            >
              <Circle className="h-3 w-3 fill-current" /> Record idea
            </button>
          )}
          {canEdit && !recording && countDown === 0 ? (
            <CountInBadge value={countIn} onChange={changeCountIn} />
          ) : null}
          <span className="text-[10px] text-muted-foreground">
            {recording
              ? "Play a progression — it is being caught"
              : countDown > 0
                ? "Come in on 1"
                : `${ideas.length} saved on this page`}
          </span>
          <span className="ml-auto flex items-center gap-1 text-[10px] text-muted-foreground">
            <Repeat className="h-3 w-3" /> Loop
            <input
              type="number"
              min={1}
              max={MAX_PIANO_LOOP_MINUTES}
              value={loopMinutes}
              aria-label="Loop minutes"
              onChange={(event) =>
                setLoopMinutes(
                  Math.min(MAX_PIANO_LOOP_MINUTES, Math.max(1, Number(event.target.value) || 1)),
                )
              }
              className="h-6 w-11 rounded border border-border bg-background px-1 text-[11px]"
            />
            min
          </span>
        </div>

        {draft ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value.slice(0, 60))}
              placeholder="Name this idea"
              aria-label="Piano idea name"
              className="h-8 min-w-0 flex-1 text-xs"
            />
            <span className="text-[10px] text-muted-foreground">{draft.length} notes</span>
            <button
              type="button"
              onClick={() => playIdea({ id: "draft", name, notes: draft, createdAt: "" })}
              className="flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-muted/40"
            >
              <Play className="h-3 w-3" /> Play
            </button>
            <button
              type="button"
              onClick={() => void saveIdea()}
              disabled={saving || !canEdit}
              className="flex items-center gap-1 rounded-full bg-[#004AAD] px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
              Save idea
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              aria-label="Discard this take"
              className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {ideas.length ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {ideas.map((idea) => (
              <li
                key={idea.id}
                className="flex items-center gap-1 rounded-full border border-border bg-muted/30 py-0.5 pl-1 pr-1.5"
              >
                <button
                  type="button"
                  onClick={() => playIdea(idea)}
                  aria-label={`Play ${idea.name}`}
                  className="grid h-5 w-5 place-items-center rounded-full text-[#4D8CFF] hover:bg-[#004AAD]/20"
                >
                  {playingId === idea.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                </button>
                <span className="max-w-[9rem] truncate text-[11px]">{idea.name}</span>
                <span className="text-[9px] text-muted-foreground">{idea.notes.length}n</span>
                <button
                  type="button"
                  onClick={() => (loopingId === idea.id ? stopLoop() : startLoop(idea))}
                  aria-label={
                    loopingId === idea.id ? `Stop looping ${idea.name}` : `Loop ${idea.name}`
                  }
                  className={`grid h-5 w-5 place-items-center rounded-full hover:bg-[#004AAD]/20 ${
                    loopingId === idea.id ? "text-[#FFD700]" : "text-muted-foreground"
                  }`}
                >
                  {loopingId === idea.id ? (
                    <Square className="h-2.5 w-2.5 fill-current" />
                  ) : (
                    <Repeat className="h-3 w-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void Promise.resolve(onDeleteIdea(idea.id)).catch((error: unknown) =>
                      toast.error(
                        error instanceof Error ? error.message : "Couldn't delete that idea.",
                      ),
                    );
                  }}
                  aria-label={`Delete ${idea.name}`}
                  disabled={!canEdit}
                  className="grid h-5 w-5 place-items-center rounded-full text-muted-foreground hover:text-red-400 disabled:opacity-30"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between">
          <h4 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Diatonic chord pads
          </h4>
          <span className="text-[10px] text-muted-foreground">{genre}</span>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
          {pads.map((pad) => {
            const active = activePads.has(pad.degree);
            return (
              <button
                key={pad.degree}
                type="button"
                onClick={() => playPad(pad)}
                aria-label={`Play ${pad.name} chord`}
                className={cn(
                  "group rounded-lg border px-1 py-2 text-center transition-colors",
                  active
                    ? "border-[#FFD700] bg-[#004AAD]/35 ring-1 ring-[#FFD700]/60"
                    : "border-border bg-background/40 hover:border-[#4D8CFF]/60 hover:bg-[#004AAD]/15",
                )}
              >
                <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#FFD700]/80">
                  {pad.roman}
                </span>
                <span className="block text-sm font-bold leading-tight">{pad.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
