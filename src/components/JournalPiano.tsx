import { useCallback, useEffect, useRef, useState } from "react";
import { Music2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  GENRE_VOICINGS,
  ROOT_NOTES,
  SCALE_MODES,
  buildChordPads,
  isInKey,
  pianoKeys,
  type GenreVoicing,
  type RootNote,
  type ScaleMode,
} from "@/lib/journal";

/**
 * The journal's two-octave reference piano and chord pads. Everything is synthesized in the browser with the Web Audio
 * API, so the suite works offline and no sample downloads sit between a writer and an idea.
 *
 * Two rows of QWERTY keys cover C3–B4: the home row is the lower octave (Z S X D C V G B H N J M) and the number/upper
 * row is the upper octave (Q 2 W 3 E R 5 T 6 Y 7 U). Pressing a key plays it; the keycaps show the letters.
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
const KEY_LABEL = new Map<number, string>(
  KEYS.map((key, index) => [key.midi, QWERTY_MAP[index] ?? ""]),
);
const MIDI_BY_LETTER = new Map<string, number>(
  KEYS.flatMap((key, index) => {
    const letter = QWERTY_MAP[index];
    return letter ? [[letter, key.midi] as const] : [];
  }),
);

const MAX_VOICES = 16;

type Voice = {
  gain: GainNode;
  oscillators: OscillatorNode[];
};

type Engine = {
  ctx: AudioContext;
  master: GainNode;
  voices: Map<number, Voice>;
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

export function JournalPiano({
  root,
  mode,
  genre,
  onRootChange,
  onModeChange,
  onGenreChange,
}: {
  root: RootNote;
  mode: ScaleMode;
  genre: GenreVoicing;
  onRootChange: (value: RootNote) => void;
  onModeChange: (value: ScaleMode) => void;
  onGenreChange: (value: GenreVoicing) => void;
}) {
  const engineRef = useRef<Engine | null>(null);
  const timersRef = useRef<Set<number>>(new Set());
  const [pressed, setPressed] = useState<ReadonlySet<number>>(() => new Set());
  const [activePads, setActivePads] = useState<ReadonlySet<number>>(() => new Set());
  const [audioReady, setAudioReady] = useState(false);

  const pads = buildChordPads(root, mode, genre);
  const whites = KEYS.filter((key) => !key.black);
  const blacks = KEYS.filter((key) => key.black);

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
        voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      } catch {
        /* a context that is already closing has nothing left to release */
      }
      for (const osc of voice.oscillators) {
        try {
          osc.stop(now + 0.36);
        } catch {
          /* already stopped */
        }
      }
      schedule(() => {
        for (const osc of voice.oscillators) osc.disconnect();
        voice.gain.disconnect();
      }, 420);
    },
    [schedule],
  );

  const startNote = useCallback(
    (midi: number) => {
      const Ctor = audioContextConstructor();
      if (!Ctor) return;

      let engine = engineRef.current;
      if (!engine) {
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = 0.2;
        master.connect(ctx.destination);
        engine = { ctx, master, voices: new Map() };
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
      gain.connect(engine.master);

      const oscillators: OscillatorNode[] = [];
      const addOscillator = (type: OscillatorType, freq: number, detune: number, level: number) => {
        const osc = engine!.ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const oscGain = engine!.ctx.createGain();
        oscGain.gain.value = level;
        osc.connect(oscGain);
        oscGain.connect(gain);
        oscillators.push(osc);
        osc.start(now);
        osc.onended = () => {
          oscGain.disconnect();
          osc.disconnect();
        };
      };

      // A struck-string stack: a triangle body, a sine octave for brightness, and a quiet sub for weight.
      addOscillator("triangle", frequency, 0, 0.7);
      addOscillator("sine", frequency * 2.002, 3, 0.22);
      addOscillator("triangle", frequency / 2, -2, 0.18);

      // Piano-shaped envelope: near-instant attack, a quick bloom, then a long, quiet decay.
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.95, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.24, now + 0.32);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 2.4);

      engine.voices.set(midi, { gain, oscillators });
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

  // One cleanup for the whole suite: pending chord releases, live voices, the master bus and the context itself.
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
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
        voice.gain.disconnect();
      }
      engine.voices.clear();
      engine.master.disconnect();
      void engine.ctx.close().catch(() => {});
    };
  }, []);

  const whiteWidth = 100 / Math.max(whites.length, 1);
  const whiteIndexById = new Map(whites.map((key, index) => [key.midi, index]));
  const blackWidth = whiteWidth * 0.62;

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
                ? "Two octaves · QWERTY + touch"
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

      <div className="mt-4 overflow-x-auto pb-1">
        <div
          className="relative min-w-[560px] touch-pan-x select-none"
          onContextMenu={(event) => event.preventDefault()}
          role="group"
          aria-label={`Piano in ${root} ${mode}`}
        >
          <div className="flex h-36 gap-[3px] sm:h-40">
            {whites.map((key) => {
              const inKey = isInKey(key.midi, root, mode);
              const held = pressed.has(key.midi);
              return (
                <button
                  key={key.midi}
                  type="button"
                  aria-label={`${key.name}${inKey ? ", in key" : ""}`}
                  aria-pressed={held}
                  onPointerDown={(event) => {
                    // A finger may also want to pan the two-octave keybed on a phone; a mouse only ever plays.
                    if (event.pointerType === "touch") {
                      pressKey(key.midi);
                      return;
                    }
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    pressKey(key.midi);
                  }}
                  onPointerUp={() => liftKey(key.midi)}
                  onPointerLeave={() => liftKey(key.midi)}
                  onPointerCancel={() => liftKey(key.midi)}
                  onLostPointerCapture={() => liftKey(key.midi)}
                  className={cn(
                    "relative flex-1 rounded-b-md border border-black/25 text-left transition-[transform,background-color] duration-75",
                    held
                      ? "translate-y-[2px] bg-[#4D8CFF]"
                      : inKey
                        ? "bg-[#E5E4E2] shadow-[inset_0_-6px_0_#4D8CFF]"
                        : "bg-[#E5E4E2]/45 opacity-60",
                  )}
                >
                  <span className="absolute inset-x-0 bottom-2 flex flex-col items-center gap-0.5">
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-[#0b0b0b]/50">
                      {KEY_LABEL.get(key.midi)}
                    </span>
                    <span className="text-[10px] font-bold text-[#0b0b0b]/75">{key.name}</span>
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
              const left = (before + 1) * whiteWidth - blackWidth / 2;
              return (
                <button
                  key={key.midi}
                  type="button"
                  aria-label={`${key.name}${inKey ? ", in key" : ""}`}
                  aria-pressed={held}
                  style={{
                    left: `${left}%`,
                    width: `${blackWidth}%`,
                  }}
                  onPointerDown={(event) => {
                    // A finger may also want to pan the two-octave keybed on a phone; a mouse only ever plays.
                    if (event.pointerType === "touch") {
                      pressKey(key.midi);
                      return;
                    }
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    pressKey(key.midi);
                  }}
                  onPointerUp={() => liftKey(key.midi)}
                  onPointerLeave={() => liftKey(key.midi)}
                  onPointerCancel={() => liftKey(key.midi)}
                  onLostPointerCapture={() => liftKey(key.midi)}
                  className={cn(
                    "pointer-events-auto absolute top-0 flex h-full items-end justify-center rounded-b-md border border-black/60 pb-2 text-[9px] font-semibold transition-transform duration-75",
                    held
                      ? "translate-y-[2px] bg-[#004AAD] text-white"
                      : inKey
                        ? "bg-[#0b0b0b] text-[#FFD700] shadow-[inset_0_-5px_0_#FFD700]"
                        : "bg-[#0b0b0b]/70 text-white/35",
                  )}
                >
                  <span className="flex flex-col items-center gap-0.5">
                    <span className="uppercase text-[8px] opacity-70">
                      {KEY_LABEL.get(key.midi)}
                    </span>
                    <span>{key.name}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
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
