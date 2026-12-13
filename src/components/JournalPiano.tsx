import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Loader2,
  Menu,
  Music2,
  Play,
  Repeat,
  RotateCcw,
  Save,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useCountIn } from "@/hooks/useCountIn";
import { createPianoPlayer, type PianoPlayer } from "@/lib/piano-audio";
import {
  DEFAULT_PIANO_TONE,
  PIANO_TONES,
  normalizePianoTone,
  type PianoTone,
} from "@/lib/piano-tone";
import { cn } from "@/lib/utils";
import {
  GENRE_VOICINGS,
  MAX_PIANO_LOOP_MINUTES,
  MAX_PIANO_NOTES,
  PIANO_FIRST_MIDI,
  PIANO_MIDDLE_C,
  ROOT_NOTES,
  SCALE_MODES,
  buildChordPads,
  isInKey,
  keyNoteNames,
  keySignature,
  pianoKeys,
  rootPitchClass,
  transposeChordPads,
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
 * The keybed scrolls sideways and is played with a pointer (founder, 2026-12-07: the QWERTY letters on the keys were
 * confusing, so they and the hidden computer-keyboard shortcuts are gone). Notes inside the chosen key are darkened on
 * the white keys and gold-edged on the black ones, and the piano records what it hears into a progression the member can
 * name, replay and save onto the song's page.
 */
const WHITE_PX = 46;
const BLACK_PX = 28;
// Phones get wider keys so the 7px names on a 16px black key can grow with them (founder, 2026-12-07: the
// root and note labels were unreadable at 390px). From 640px up the keybed is byte-for-byte the desktop one.
const PHONE_WHITE_PX = 46;
const PHONE_BLACK_PX = 28;

function useCompactKeybed(): boolean {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia?.("(max-width: 639px)");
    if (!mql) return;
    const sync = () => setCompact(mql.matches);
    sync();
    mql.addEventListener("change", sync);
    return () => mql.removeEventListener("change", sync);
  }, []);

  return compact;
}

const KEYS = pianoKeys();

/** The beat a take snaps to, and how many of them fit in one beat of the tempo. */
const QUANTIZE_BEATS = [
  ["off", "Off"],
  ["1/4", "1/4"],
  ["1/8", "1/8"],
  ["1/16", "1/16"],
] as const;
type QuantizeBeat = (typeof QUANTIZE_BEATS)[number][0];
const QUANTIZE_DIVISION: Record<Exclude<QuantizeBeat, "off">, number> = { "1/4": 1, "1/8": 2, "1/16": 4 };

/** Snap every note's start and length onto the grid, so a played idea lands on the beat it was written to. */
function quantizedNotes(notes: PianoNote[], beat: QuantizeBeat, bpm: number): PianoNote[] {
  if (beat === "off") return notes;
  const step = 60_000 / Math.min(220, Math.max(40, bpm)) / QUANTIZE_DIVISION[beat];
  return notes.map((note) => ({
    ...note,
    at: Math.round(Math.round(note.at / step) * step),
    dur: Math.max(Math.round(step), Math.round(Math.round(note.dur / step) * step)),
  }));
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
  bpm,
  onBpmChange,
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
  /** The page's tempo, in BPM (founder, 2026-12-13): one number, so the piano and the song header never disagree. */
  bpm?: string | undefined;
  onBpmChange?: ((value: string) => void) | undefined;
}) {
  const playerRef = useRef<PianoPlayer | null>(null);
  const [tone, setToneState] = useState<PianoTone>(DEFAULT_PIANO_TONE);
  const toneRef = useRef<PianoTone>(DEFAULT_PIANO_TONE);
  const timersRef = useRef<Set<number>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pressed, setPressed] = useState<ReadonlySet<number>>(() => new Set());
  const [activePads, setActivePads] = useState<ReadonlySet<number>>(() => new Set());
  const [activeNotes, setActiveNotes] = useState<ReadonlySet<number>>(() => new Set());
  const activeNotesRef = useRef<Set<number>>(new Set());
  const ideaTimersRef = useRef<Set<number>>(new Set());
  const [labelMode, setLabelMode] = useState<"root" | "names">("root");
  const [audioReady, setAudioReady] = useState(false);

  const [recording, setRecording] = useState(false);
  const [recordMs, setRecordMs] = useState(0);
  const [draft, setDraft] = useState<PianoNote[] | null>(null);
  const {
    beats: countIn,
    change: changeCountIn,
    countDown,
    begin: beginCountIn,
    cancel: cancelCountIn,
  } = useCountIn();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loopingId, setLoopingId] = useState<string | null>(null);
  const [loopMinutes, setLoopMinutes] = useState(2);
  // Quantize (founder, 2026-12-10): the take snaps to the chosen beat at the chosen tempo before it plays or saves.
  const [quantize, setQuantize] = useState<QuantizeBeat>("off");
  const [quantizeBpm, setQuantizeBpm] = useState(90);
  // The page's tempo is the piano's tempo (founder, 2026-12-13): a number typed in the header lands here, and a number
  // typed here writes the header's TEMPO. A small parse, so `Number("")` never turns an empty tempo into 0.
  const parseBpm = (value: string | undefined): number | null => {
    const n = Number((value ?? "").trim());
    return Number.isFinite(n) && n >= 40 && n <= 220 ? n : null;
  };
  const pageBpm = parseBpm(bpm);
  useEffect(() => {
    if (pageBpm !== null) setQuantizeBpm(pageBpm);
  }, [pageBpm]);
  const loopTimerRef = useRef<number | null>(null);
  const loopEndsAtRef = useRef(0);

  const recordingRef = useRef(false);
  const startAtRef = useRef(0);
  const heldRef = useRef<Map<number, number>>(new Map());
  const draftRef = useRef<PianoNote[]>([]);
  const timerRef = useRef<number | null>(null);

  // The pads follow the octave the keybed is showing, so a progression can be played anywhere on the 88 keys.
  const [viewOctave, setViewOctave] = useState(4);
  const pads = useMemo(
    () => transposeChordPads(buildChordPads(root, mode, genre), viewOctave),
    [root, mode, genre, viewOctave],
  );
  const signature = useMemo(() => keySignature(root, mode), [root, mode]);
  const rootPc = rootPitchClass(root);
  const noteNames = useMemo(() => keyNoteNames(root, mode), [root, mode]);
  const whites = useMemo(() => KEYS.filter((key) => !key.black), []);
  const blacks = useMemo(() => KEYS.filter((key) => key.black), []);
  const compactKeybed = useCompactKeybed();
  const whitePx = compactKeybed ? PHONE_WHITE_PX : WHITE_PX;
  const blackPx = compactKeybed ? PHONE_BLACK_PX : BLACK_PX;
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
    return id;
  }, []);

  const releaseNote = useCallback((midi: number) => {
    playerRef.current?.noteOff(midi);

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
  }, []);

  /** The one shared grand: sampled piano, studio tone chain and pianist perspective (see `piano-audio.ts`). */
  const ensurePlayer = useCallback((): PianoPlayer | null => {
    if (!playerRef.current) {
      const created = createPianoPlayer(toneRef.current);
      if (!created) return null;
      playerRef.current = created;
      setAudioReady(true);
    }
    if (playerRef.current.ctx.state === "suspended") void playerRef.current.ctx.resume();
    return playerRef.current;
  }, []);

  const chooseTone = useCallback((next: PianoTone) => {
    const clean = normalizePianoTone(next);
    toneRef.current = clean;
    setToneState(clean);
    playerRef.current?.setTone(clean);
  }, []);

  const startNote = useCallback(
    (midi: number, capture = true) => {
      const player = ensurePlayer();
      if (!player) return;
      player.noteOn(midi);

      if (capture && recordingRef.current) {
        const at = Date.now() - startAtRef.current;
        if (!heldRef.current.has(midi)) heldRef.current.set(midi, at);
      }
    },
    [ensurePlayer],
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

  // Progression playback lights the keys it sounds, so the player sees the chord move under their hands.
  const holdNote = useCallback((midi: number) => {
    if (activeNotesRef.current.has(midi)) return;
    activeNotesRef.current.add(midi);
    setActiveNotes(new Set(activeNotesRef.current));
  }, []);

  const dropNote = useCallback((midi: number) => {
    if (!activeNotesRef.current.delete(midi)) return;
    setActiveNotes(new Set(activeNotesRef.current));
  }, []);

  const clearActiveNotes = useCallback(() => {
    if (!activeNotesRef.current.size) return;
    activeNotesRef.current.clear();
    setActiveNotes(new Set());
  }, []);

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
      const bassNote = pad.notes[0]! - 12;
      const notes = [
        ...new Set(bassNote >= PIANO_FIRST_MIDI ? [bassNote, ...pad.notes] : pad.notes),
      ];
      notes.forEach((note, index) => {
        schedule(() => {
          startNote(note);
          holdNote(note);
          schedule(() => {
            releaseNote(note);
            dropNote(note);
          }, 1050);
        }, index * 45);
      });
    },
    [dropNote, holdNote, releaseNote, schedule, startNote],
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
    const count = beginCountIn();
    if (!(await count.finished)) return;
    beginCapture();
  }, [beginCapture, beginCountIn, countDown]);

  const playIdea = useCallback(
    (idea: PianoIdea) => {
      if (!idea.notes.length) return;
      // The idea carries its tone: a loop saved as Warm Felt comes back as Warm Felt (founder, 2026-12-07).
      chooseTone(idea.tone ?? DEFAULT_PIANO_TONE);
      setPlayingId(idea.id);
      const last = idea.notes.reduce((end, note) => Math.max(end, note.at + note.dur), 0);
      for (const note of idea.notes) {
        const onId = schedule(() => {
          ideaTimersRef.current.delete(onId);
          startNote(note.midi, false);
          holdNote(note.midi);
        }, note.at);
        const offId = schedule(() => {
          ideaTimersRef.current.delete(offId);
          releaseNote(note.midi);
          dropNote(note.midi);
        }, note.at + note.dur);
        ideaTimersRef.current.add(onId);
        ideaTimersRef.current.add(offId);
      }
      const endId = schedule(() => {
        ideaTimersRef.current.delete(endId);
        setPlayingId(null);
      }, last + 400);
      ideaTimersRef.current.add(endId);
    },
    [chooseTone, dropNote, holdNote, releaseNote, schedule, startNote],
  );

  /** Stop is a real stop: no next pass, no pending note starts, no held voices. */
  const stopLoop = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    loopEndsAtRef.current = 0;
    for (const id of ideaTimersRef.current) {
      window.clearTimeout(id);
      timersRef.current.delete(id);
    }
    ideaTimersRef.current.clear();
    playerRef.current?.stopAll();
    clearActiveNotes();
    setPlayingId(null);
    setLoopingId(null);
  }, [clearActiveNotes]);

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
    const notes = draft ? quantizedNotes(draft, quantize, quantizeBpm) : null;
    if (!notes?.length) return;
    setSaving(true);
    try {
      await onSaveIdea({
        id: `idea-${crypto.randomUUID()}`,
        name: name.trim().slice(0, 60) || `Idea ${ideas.length + 1}`,
        notes,
        createdAt: new Date().toISOString(),
        tone,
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

  // Open on middle C, so the first hand-sized window is the one a writer reaches for.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const center = whiteIndexById.get(PIANO_MIDDLE_C);
    if (center === undefined) return;
    scroller.scrollLeft = Math.max(0, center * whitePx - (scroller.clientWidth - whitePx) / 2);
  }, [whiteIndexById, whitePx]);

  // One cleanup for the whole suite: pending chord releases and the shared piano itself.
  useEffect(() => {
    const timers = timersRef.current;
    const ideaTimers = ideaTimersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      for (const id of ideaTimers) window.clearTimeout(id);
      ideaTimers.clear();
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (loopTimerRef.current !== null) window.clearTimeout(loopTimerRef.current);
      const player = playerRef.current;
      playerRef.current = null;
      player?.close();
    };
  }, []);

  const stripDrag = useRef<{ x: number; left: number } | null>(null);
  /** The strip's fill follows the keybed as it scrolls, so the strip always shows where the hands are. */
  const [scrollLeft, setScrollLeft] = useState(0);

  const shiftOctave = (direction: 1 | -1) => {
    scrollRef.current?.scrollBy({ left: direction * whitePx * 7, behavior: "smooth" });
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

      {/* LANDSCAPE HINT (founder, 2026-12-13): on a phone the keys are 46px wide, so the row says how to reach the rest
          of them. It is a hint only, and it sits above the keys on the small screen. */}
      <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-dashed border-border px-2 py-1 text-[10px] leading-snug text-muted-foreground sm:hidden">
        <RotateCcw className="h-3 w-3 shrink-0" />
        Rotate phone sideways for full-width keys ↔ or swipe the strip to scroll octaves.
      </p>

      {/* OCTAVE STRIP (founder, 2026-12-13): drag it to move across the 88 keys without pressing a note. The keys
          themselves keep the scroll, so a finger on the strip never sounds a key. */}
      <div className="mt-3 flex items-center gap-2">
        <span className="shrink-0 text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Octave
        </span>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Scroll across octaves"
          aria-valuemin={0}
          aria-valuemax={whites.length - 1}
          aria-valuenow={Math.max(0, Math.min(whites.length - 1, Math.round((scrollLeft / Math.max(1, whitePx * whites.length)) * (whites.length - 1))))}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") shiftOctave(-1);
            if (event.key === "ArrowRight") shiftOctave(1);
          }}
          onPointerDown={(event) => {
            const el = event.currentTarget;
            el.setPointerCapture?.(event.pointerId);
            stripDrag.current = { x: event.clientX, left: scrollRef.current?.scrollLeft ?? 0 };
          }}
          onPointerMove={(event) => {
            const drag = stripDrag.current;
            const scroller = scrollRef.current;
            if (!drag || !scroller) return;
            // A full strip width is the whole keybed, so a short drag moves a few octaves at most.
            const travel = scroller.scrollWidth - scroller.clientWidth;
            const dx = event.clientX - drag.x;
            scroller.scrollLeft = Math.max(
              0,
              Math.min(travel, drag.left + (dx / Math.max(1, event.currentTarget.clientWidth)) * travel),
            );
          }}
          onPointerUp={() => {
            stripDrag.current = null;
          }}
          onPointerCancel={() => {
            stripDrag.current = null;
          }}
          className="relative h-6 min-w-0 flex-1 cursor-grab touch-pan-x select-none overflow-hidden rounded-full border border-border bg-background/50 active:cursor-grabbing"
        >
          <span
            aria-hidden
            className="absolute top-0 h-full rounded-full bg-[#004AAD]/45"
            style={{
              left: `${(scrollLeft / Math.max(1, whitePx * whites.length)) * 100}%`,
              width: `${Math.max(8, (scrollRef.current?.clientWidth ? scrollRef.current.clientWidth / (whitePx * whites.length) : 0.08) * 100)}%`,
            }}
          />
        </div>
      </div>

      <div className="mt-2 flex items-center gap-1">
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
          onScroll={() => {
            const el = scrollRef.current;
            if (!el) return;
            setScrollLeft((current) => (current === el.scrollLeft ? current : el.scrollLeft));
            // The octave in the middle of the keybed is the one the pads play in.
            const index = Math.floor((el.scrollLeft + el.clientWidth / 2) / whitePx);
            const key = whites[Math.max(0, Math.min(whites.length - 1, index))]!;
            const octave = Math.floor(key.midi / 12) - 1;
            setViewOctave((current) => (current === octave ? current : octave));
          }}
          className="min-w-0 flex-1 touch-pan-x overflow-x-auto overscroll-x-contain pb-1"
        >
          <div
            className="relative select-none"
            style={{ width: whites.length * whitePx }}
            onContextMenu={(event) => event.preventDefault()}
            role="group"
            aria-label={`Piano in ${root} ${mode}, A0 to C8`}
          >
            {/* The keybed is a fixed 140px tall (founder, 2026-12-13), and the black keys are 86px of that, so a finger
                presses one note, never two. */}
            <div className="relative h-[140px]">
              {whites.map((key) => {
                const inKey = isInKey(key.midi, root, mode);
                const held = pressed.has(key.midi);
                const active = activeNotes.has(key.midi);
                const isRoot = key.midi % 12 === rootPc;
                const noteName = noteNames[((key.midi % 12) + 12) % 12]!;
                const octave = Math.floor(key.midi / 12) - 1;
                return (
                  <button
                    key={key.midi}
                    type="button"
                    data-midi={key.midi}
                    aria-label={`${noteName}${octave}${isRoot ? ", root" : ""}${inKey ? ", in key" : ""}`}
                    aria-pressed={held}
                    style={{ width: whitePx }}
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
                      "relative h-[140px] shrink-0 rounded-b-md border border-black/25 transition-[transform,background-color] duration-75",
                      held
                        ? "translate-y-[2px] bg-[#4D8CFF]"
                        : active
                          ? "bg-[#D4AF37] shadow-[inset_0_-4px_0_#a8861f]"
                          : inKey && !signature.allNaturals
                            ? "bg-[#a3987f]"
                            : "bg-[#E5E4E2]",
                    )}
                  >
                    {isRoot ? (
                      <span
                        aria-hidden
                        className="absolute inset-x-0 bottom-6 grid place-items-center"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] shadow-[0_0_6px_rgba(212,175,55,0.9)]" />
                      </span>
                    ) : null}
                    {labelMode === "names" || isRoot ? (
                      <span
                        className={cn(
                          "absolute inset-x-0 bottom-2 text-center font-bold",
                          isRoot
                            ? "text-[9.5px] text-[#0b0b0b] max-sm:text-[11px]"
                            : "text-[9px] text-[#0b0b0b]/70 max-sm:text-[10.5px]",
                        )}
                      >
                        {isRoot ? `${noteName}${octave}` : noteName}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[86px]">
              {blacks.map((key) => {
                const inKey = isInKey(key.midi, root, mode);
                const held = pressed.has(key.midi);
                const active = activeNotes.has(key.midi);
                const isRoot = key.midi % 12 === rootPc;
                const noteName = noteNames[((key.midi % 12) + 12) % 12]!;
                const octave = Math.floor(key.midi / 12) - 1;
                const before = whiteIndexById.get(key.midi - 1) ?? 0;
                // Centred on the seam between its two white keys, and 86px tall so a finger on the top half of a white
                // key still reaches the black one it hides under (founder, 2026-12-13).
                const left = before * whitePx + whitePx - blackPx / 2;
                return (
                  <button
                    key={key.midi}
                    type="button"
                    data-midi={key.midi}
                    aria-label={`${noteName}${octave}${isRoot ? ", root" : ""}${inKey ? ", in key" : ""}`}
                    aria-pressed={held}
                    style={{ left, width: blackPx }}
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
                      "pointer-events-auto absolute top-0 h-[86px] rounded-b-md border transition-transform duration-75",
                      held
                        ? "translate-y-[2px] border-[#4D8CFF] bg-[#004AAD]"
                        : active
                          ? "border-[#FFD700] bg-[#D4AF37] shadow-[inset_0_-4px_0_#a8861f]"
                          : inKey
                            ? "border-[#D4AF37] bg-[#241d0e] shadow-[inset_0_-5px_0_#D4AF37]"
                            : "border-black/70 bg-[#0b0b0b]",
                    )}
                  >
                    {isRoot ? (
                      <span
                        aria-hidden
                        className="absolute inset-x-0 top-1.5 grid place-items-center"
                      >
                        <span className="h-1 w-1 rounded-full bg-[#FFD700] shadow-[0_0_5px_rgba(255,215,0,0.9)]" />
                      </span>
                    ) : null}
                    {labelMode === "names" || isRoot ? (
                      <span
                        className={cn(
                          "absolute inset-x-0 bottom-2.5 text-center font-bold",
                          isRoot
                            ? "text-[7.5px] text-[#FFD700] max-sm:text-[9.5px]"
                            : "text-[7px] max-sm:text-[9px]",
                          active
                            ? "text-[#0b0b0b]"
                            : isRoot
                              ? "text-[#FFD700]"
                              : "text-[#E5E4E2]/85",
                        )}
                      >
                        {isRoot ? `${noteName}${octave}` : noteName}
                      </span>
                    ) : null}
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

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <span
            aria-hidden
            className="inline-block h-2.5 w-2.5 rounded-full bg-[#D4AF37] shadow-[0_0_5px_rgba(212,175,55,0.8)]"
          />
          Gold dot marks {root}.{" "}
          {signature.allNaturals
            ? `No sharps or flats: every white key plays ${root} ${mode}.`
            : `Darkened keys play ${root} ${mode}; gold-edged black keys do too.`}
        </p>
        <div
          className="flex items-center gap-1 rounded-full border border-border p-0.5"
          role="group"
          aria-label="Piano key labels"
        >
          {(
            [
              ["root", "Root only"],
              ["names", "Note names"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setLabelMode(value)}
              aria-pressed={labelMode === value}
              className={cn(
                "rounded-full px-2 py-1 text-[10px] font-semibold transition-colors",
                labelMode === value
                  ? "bg-[#004AAD] text-white"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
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
          {loopingId ? (
            <button
              type="button"
              onClick={stopLoop}
              className="flex items-center gap-1.5 rounded-full border border-red-400/60 bg-red-500/15 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-500/25"
            >
              <Square className="h-3 w-3 fill-current" /> Stop loop
            </button>
          ) : null}
          <span className="text-[10px] text-muted-foreground">
            {recording
              ? "Play a progression — it is being caught"
              : countDown > 0
                ? "Come in on 1"
                : `${ideas.length} saved on this page`}
          </span>
          {/* The four tones live behind one hamburger (founder, 2026-12-10): four pills wrapped unevenly on a phone,
              so the menu rows run full width and line up. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Piano tone"
                className="flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[10px] font-semibold text-muted-foreground hover:text-foreground"
              >
                <Menu className="h-3 w-3" />
                {PIANO_TONES.find((preset) => preset.id === tone)?.label ?? "Piano tone"}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                Piano tone
              </DropdownMenuLabel>
              {PIANO_TONES.map((preset) => (
                <DropdownMenuItem
                  key={preset.id}
                  onSelect={() => chooseTone(preset.id)}
                  className="flex w-full items-center justify-between gap-2"
                >
                  <span className="truncate">{preset.label}</span>
                  {tone === preset.id ? <Check className="h-3.5 w-3.5 text-[#FFD700]" /> : null}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <p className="px-2 py-1 text-[10px] leading-snug text-muted-foreground">
                {PIANO_TONES.find((preset) => preset.id === tone)?.hint ?? ""}
              </p>
            </DropdownMenuContent>
          </DropdownMenu>
          {/* Quantize (founder, 2026-12-10): the take snaps to the beat chosen here, at this tempo, when it plays or
              saves. Off leaves the timing exactly as it was played. */}
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            Quantize
            <select
              value={quantize}
              aria-label="Quantize to a beat"
              onChange={(event) => setQuantize(event.target.value as QuantizeBeat)}
              className="h-6 rounded border border-border bg-background px-1 text-[11px]"
            >
              {QUANTIZE_BEATS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {/* One tempo (founder, 2026-12-13): typing here writes the page's tempo, so the header's TEMPO follows at
                once, and a tempo typed in the header lands here. It never disables, because it is the page's own. */}
            {/* Typing a tempo keeps the caret where the writer left it (founder, 2026-12-13): the page's 3-digit cap
                would move a digit typed in the middle otherwise. The page's copy still follows every keystroke. */}
            <input
              type="number"
              min={40}
              max={220}
              value={quantizeBpm}
              aria-label="Tempo in BPM"
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, "").slice(0, 3);
                const next = digits ? Math.min(220, Math.max(40, Number(digits))) : null;
                if (next === null) {
                  onBpmChange?.("");
                  return;
                }
                setQuantizeBpm(next);
                onBpmChange?.(String(next));
              }}
              className="h-6 w-11 rounded border border-border bg-background px-1 text-[11px]"
            />
            BPM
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
              className="h-8 w-full min-w-0 text-xs sm:w-auto sm:flex-1"
            />
            <span className="text-[10px] text-muted-foreground">
              {draft.length} notes
              {quantize === "off" ? "" : ` · snaps to ${quantize} at ${quantizeBpm} BPM`}
            </span>
            <button
              type="button"
              onClick={() => {
                if (playingId === "draft") {
                  stopLoop();
                  return;
                }
                playIdea({
                  id: "draft",
                  name,
                  notes: quantizedNotes(draft, quantize, quantizeBpm),
                  createdAt: "",
                  tone,
                });
              }}
              aria-label={playingId === "draft" ? "Stop the take" : "Play the take"}
              className="flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-muted/40"
            >
              {playingId === "draft" ? (
                <>
                  <Square className="h-3 w-3 fill-current" /> Stop
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" /> Play
                </>
              )}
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
                  onClick={() => (playingId === idea.id ? stopLoop() : playIdea(idea))}
                  aria-label={playingId === idea.id ? `Stop ${idea.name}` : `Play ${idea.name}`}
                  className="grid h-5 w-5 place-items-center rounded-full text-[#4D8CFF] hover:bg-[#004AAD]/20"
                >
                  {playingId === idea.id ? (
                    <Square className="h-2.5 w-2.5 fill-current" />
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
          <span className="text-[10px] text-muted-foreground">
            {genre} · {root}
            {viewOctave}
          </span>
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
