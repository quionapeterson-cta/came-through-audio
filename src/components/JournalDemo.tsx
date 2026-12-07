import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  ArrowLeftRight,
  Download,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Repeat,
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
import { createJournalMemoUpload } from "@/lib/journal.functions";
import {
  BEAT_FILE_ACCEPT,
  BEAT_FILE_EXTENSION,
  JOURNAL_MEMO_BUCKET,
  MAX_DEMO_STEMS,
  MAX_MEMO_BYTES,
  MAX_PIANO_LOOP_MINUTES,
  type PianoIdea,
  type SongDemo,
} from "@/lib/journal";
import { playCountIn, readCountIn, writeCountIn, type CountInChoice } from "@/lib/count-in";
import type { DemoView } from "@/lib/journal-types";
import { createPianoPlayer, type PianoPlayer } from "@/lib/piano-audio";

type Draft = {
  blob: Blob;
  url: string;
  durationSec: number;
  mimeType: string;
  extension: string;
};

const ACCEPTED_MIME = ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg"] as const;

function extensionFor(mime: string): string {
  if (mime.startsWith("audio/mp4")) return "m4a";
  if (mime.startsWith("audio/ogg")) return "ogg";
  if (mime.startsWith("audio/mpeg")) return "mp3";
  return "webm";
}

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const mime of ACCEPTED_MIME) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

function clock(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

/** The demo's metadata as stored in the page: the listen URLs are signed when the page is read, never saved. */
function storedDemo(demo: DemoView): SongDemo {
  return {
    bed: demo.bed,
    stems: demo.stems.map(({ url: _url, ...stem }) => stem),
  };
}

/**
 * The demo room for a song (founder, 2026-12-07): start from a beat or a looped piano idea, then stack up to twelve
 * recorded stems on top. A demo always has a bed — an instrumental or a recorded piano loop — before it can be recorded.
 * Stems live in the private memo bucket and the page keeps their keys, so co-writers and the producer the writer invited
 * hear the full idea with the words.
 */
export function JournalDemo({
  songId,
  demo,
  ideas,
  canEdit,
  onPersist,
}: {
  songId: string;
  demo: DemoView;
  ideas: PianoIdea[];
  canEdit: boolean;
  onPersist: (next: SongDemo) => Promise<void>;
}) {
  const startUpload = useServerFn(createJournalMemoUpload);

  const [recording, setRecording] = useState<null | "mic" | "loop">(null);
  const [elapsed, setElapsed] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftKind, setDraftKind] = useState<"vocal" | "piano">("vocal");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [bedPlaying, setBedPlaying] = useState(false);
  const [changing, setChanging] = useState(false);
  const [loopMinutes, setLoopMinutes] = useState(2);
  const [countIn, setCountIn] = useState<CountInChoice>(() => readCountIn());
  const [countDown, setCountDown] = useState(0);
  const countAbortRef = useRef<AbortController | null>(null);

  const changeCountIn = useCallback((next: CountInChoice) => {
    setCountIn(next);
    writeCountIn(next);
  }, []);

  const cancelCountIn = useCallback(() => {
    countAbortRef.current?.abort();
    countAbortRef.current = null;
    setCountDown(0);
  }, []);
  const [ideaId, setIdeaId] = useState<string>(ideas[0]?.id ?? "");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const playerRef = useRef<PianoPlayer | null>(null);
  const loopTimerRef = useRef<number | null>(null);
  const loopEndsAtRef = useRef(0);
  const bedAudioRef = useRef<HTMLAudioElement | null>(null);
  const stemAudioRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  draftRef.current = draft;

  const bed = demo.bed;
  const bedIdea = bed?.kind === "piano" ? ideas.find((idea) => idea.id === bed.ideaId) : undefined;
  const stored = storedDemo(demo);
  const full = demo.stems.length >= MAX_DEMO_STEMS;
  const hasBed = !!bed;

  useEffect(() => {
    if (!ideaId && ideas[0]) setIdeaId(ideas[0].id);
  }, [ideaId, ideas]);

  const player = useCallback((): PianoPlayer | null => {
    if (!playerRef.current) playerRef.current = createPianoPlayer();
    return playerRef.current;
  }, []);

  const stopLoop = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    loopEndsAtRef.current = 0;
    playerRef.current?.stopAll();
    setBedPlaying(false);
  }, []);

  const startLoop = useCallback(
    (idea: PianoIdea, minutes: number) => {
      const engine = player();
      if (!engine) {
        setError("This browser can't play the piano loop. Try Chrome or Safari.");
        return;
      }
      stopLoop();
      loopEndsAtRef.current = Date.now() + minutes * 60_000;
      setBedPlaying(true);
      const tick = () => {
        if (!loopEndsAtRef.current || Date.now() >= loopEndsAtRef.current) {
          stopLoop();
          return;
        }
        const duration = engine.playIdea(idea.notes);
        loopTimerRef.current = window.setTimeout(tick, Math.max(600, duration + 300));
      };
      tick();
    },
    [player, stopLoop],
  );

  const startBed = useCallback(() => {
    if (!bed) return;
    if (bed.kind === "beat") {
      const audio = bedAudioRef.current;
      if (!audio) return;
      audio.currentTime = 0;
      void audio.play().catch(() => setError("The beat couldn't start playing."));
      setBedPlaying(true);
      return;
    }
    if (!bedIdea) {
      setError("That piano idea is no longer on this page. Pick another.");
      return;
    }
    startLoop(bedIdea, bed.loopMinutes);
  }, [bed, bedIdea, startLoop]);

  const stopBed = useCallback(() => {
    if (bed?.kind === "beat") bedAudioRef.current?.pause();
    stopLoop();
    setBedPlaying(false);
  }, [bed, stopLoop]);

  const playEverything = useCallback(() => {
    startBed();
    for (const audio of stemAudioRef.current.values()) {
      audio.currentTime = 0;
      void audio.play().catch(() => {});
    }
  }, [startBed]);

  const stopEverything = useCallback(() => {
    stopBed();
    for (const audio of stemAudioRef.current.values()) audio.pause();
  }, [stopBed]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (!recording) return;
    clearTimer();
    // The bed was the floor of the take, so it stops with it; the writer starts it again when they want to hear it.
    stopBed();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setRecording(null);
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        /* already stopped */
      }
    }
    recorderRef.current = null;
  }, [clearTimer, recording, stopBed]);

  const beginRecording = useCallback(
    async (source: "mic" | "loop") => {
      setError("");
      if (full) {
        setError(`A demo keeps twelve stems. Delete one to record another.`);
        return;
      }
      if (typeof MediaRecorder === "undefined") {
        setError("This browser can't record audio. Try Safari or Chrome.");
        return;
      }
      try {
        let stream: MediaStream;
        if (source === "mic") {
          if (!navigator.mediaDevices?.getUserMedia) {
            setError("This browser can't reach the microphone. Try Safari or Chrome.");
            return;
          }
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          const engine = player();
          if (!engine) {
            setError("This browser can't bounce the piano loop. Try Chrome or Safari.");
            return;
          }
          stream = engine.stream();
        }
        streamRef.current = stream;
        // Count-in before the take, with the mic already open (founder, 2026-12-07), so nobody misses the first bar.
        if (countIn > 0) {
          const controller = new AbortController();
          countAbortRef.current = controller;
          const finished = await playCountIn(countIn, {
            onBeat: setCountDown,
            signal: controller.signal,
          });
          countAbortRef.current = null;
          setCountDown(0);
          if (!finished) {
            stream.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
            return;
          }
        }
        const mimeType = pickMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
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
          if (blob.size > MAX_MEMO_BYTES) {
            setError("That take is over 10 MB. Record a shorter one.");
            return;
          }
          setDraft({
            blob,
            url: URL.createObjectURL(blob),
            durationSec,
            mimeType: type,
            extension: extensionFor(type),
          });
          setDraftKind(source === "loop" ? "piano" : "vocal");
          setLabel(`Stem ${demo.stems.length + 1}`);
          setElapsed(durationSec);
        };
        startedAtRef.current = Date.now();
        recorder.start(250);
        setElapsed(0);
        setRecording(source);
        timerRef.current = window.setInterval(() => {
          setElapsed((Date.now() - startedAtRef.current) / 1000);
        }, 200);
        // Start the bed with the take, so the performance has something to sit on — a beat, and a piano loop too:
        // it used to start only for a beat, so recording a vocal over a piano loop played nothing back.
        startBed();
        toast.success(source === "loop" ? "Bouncing the piano loop…" : "Recording a stem…");
      } catch (err) {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        const name = err instanceof DOMException ? err.name : "";
        setError(
          name === "NotAllowedError" || name === "SecurityError"
            ? "Microphone access is blocked. Allow it in your browser settings, then try again."
            : "The microphone couldn't start. Check that no other app is using it.",
        );
      }
    },
    [countIn, demo.stems.length, full, player, startBed],
  );

  const discardDraft = useCallback(() => {
    if (draftRef.current) URL.revokeObjectURL(draftRef.current.url);
    setDraft(null);
    setElapsed(0);
  }, []);

  useEffect(() => {
    return () => {
      countAbortRef.current?.abort();
      clearTimer();
      stopLoop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (draftRef.current) URL.revokeObjectURL(draftRef.current.url);
      playerRef.current?.close();
      playerRef.current = null;
    };
  }, [clearTimer, stopLoop]);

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
      await onPersist({
        ...stored,
        stems: [
          ...stored.stems,
          {
            id: `stem-${crypto.randomUUID()}`,
            label: clean.slice(0, 60),
            kind: draftKind,
            key: target.path,
            durationSec: current.durationSec,
            createdAt: new Date().toISOString(),
          },
        ],
      });
      URL.revokeObjectURL(current.url);
      setDraft(null);
      setElapsed(0);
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
    if (file.size > MAX_MEMO_BYTES) {
      setError("That beat is over 10 MB. Use a shorter instrumental.");
      return;
    }
    setBusy(true);
    try {
      setStage("Uploading the beat…");
      const target = await startUpload({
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
    stopEverything();
    try {
      await onPersist({ ...stored, bed: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove the bed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const removeStem = async (id: string) => {
    setBusy(true);
    try {
      stemAudioRef.current.get(id)?.pause();
      await onPersist({ ...stored, stems: stored.stems.filter((stem) => stem.id !== id) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove that stem. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-lg sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#FFD700]/15 text-[#FFD700]">
            <Waves className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold tracking-wide">Demo</h3>
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              {hasBed
                ? `${demo.stems.length} of ${MAX_DEMO_STEMS} stems over your bed`
                : "Start with a beat or a piano loop"}
            </p>
          </div>
        </div>
        {hasBed ? (
          <div className="flex gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={bedPlaying ? stopEverything : playEverything}
            >
              {bedPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {bedPlaying ? "Stop" : "Play the idea"}
            </Button>
          </div>
        ) : null}
      </div>

      {/* The bed: a beat the member added, or one of their saved piano ideas looping for up to fifteen minutes. */}
      {bed ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#FFD700]/30 bg-[#FFD700]/5 px-3 py-2.5">
          <Music className="h-4 w-4 shrink-0 text-[#FFD700]" />
          <div className="min-w-0 flex-1 basis-full sm:basis-0">
            <p className="truncate text-sm font-semibold">{bed.label}</p>
            <p className="text-[11px] text-muted-foreground">
              {bed.kind === "beat"
                ? "Beat · the demo sits on this instrumental"
                : `Piano · loops for ${bed.loopMinutes} min`}
            </p>
          </div>
          {bed.kind === "piano" && bedIdea ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => (bedPlaying ? stopBed() : startLoop(bedIdea, bed.loopMinutes))}
            >
              <Repeat className="h-4 w-4" /> {bedPlaying ? "Stop loop" : "Loop"}
            </Button>
          ) : null}
          {bed.kind === "beat" && demo.bedUrl ? (
            <a
              href={demo.bedUrl}
              download={`${bed.label || "beat"}`}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-2.5 text-sm hover:bg-muted/40"
            >
              <Download className="h-4 w-4" /> Beat
            </a>
          ) : null}
          {canEdit ? (
            <Button size="sm" variant="ghost" onClick={() => void removeBed()} disabled={busy}>
              <X className="h-4 w-4" /> Remove
            </Button>
          ) : null}
          {bed.kind === "beat" && demo.bedUrl ? (
            <audio
              ref={bedAudioRef}
              src={demo.bedUrl}
              loop
              onEnded={() => setBedPlaying(false)}
              className="hidden"
              preload="auto"
            />
          ) : null}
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
        <div className="mt-3 grid gap-2 rounded-xl border border-dashed border-border p-3 sm:grid-cols-2">
          <label className="flex cursor-pointer flex-col gap-1 rounded-lg border border-border bg-background/40 p-2.5 text-sm hover:border-[#FFD700]/60">
            <span className="flex items-center gap-1.5 font-semibold">
              <Upload className="h-3.5 w-3.5" /> Add a beat
            </span>
            <span className="text-[11px] text-muted-foreground">
              An instrumental file, up to 10 MB. It downloads any time.
            </span>
            <input
              type="file"
              accept={BEAT_FILE_ACCEPT}
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void uploadBeat(file);
              }}
            />
          </label>
          <div className="flex flex-col gap-1 rounded-lg border border-border bg-background/40 p-2.5">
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
                  className="h-8"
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
        <p className="mt-3 rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground">
          The writer hasn't started the demo yet. Once they set a beat or a piano loop, their stems
          appear here.
        </p>
      ) : null}

      {/* Stems: microphone takes, or the piano loop itself bounced to a stem. */}
      {canEdit ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => void beginRecording("mic")}
            disabled={!hasBed || busy || !!draft || recording !== null || countDown > 0 || full}
            className="bg-[#004AAD] text-white"
          >
            <Mic className="h-4 w-4" /> Record a stem
          </Button>
          {bed?.kind === "piano" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void beginRecording("loop")}
              disabled={busy || !!draft || recording !== null || countDown > 0 || full}
            >
              <Repeat className="h-4 w-4" /> Bounce loop to a stem
            </Button>
          ) : null}
          {recording ? (
            <Button size="sm" variant="destructive" onClick={stopRecording}>
              <Square className="h-4 w-4" /> Stop · {clock(elapsed)}
            </Button>
          ) : countDown > 0 ? (
            <Button size="sm" variant="outline" onClick={cancelCountIn}>
              Count-in · {countDown} · cancel
            </Button>
          ) : null}
          <CountInBadge
            value={countIn}
            onChange={changeCountIn}
            disabled={busy || !!draft || recording !== null || countDown > 0}
          />
          {!hasBed ? (
            <span className="text-[11px] text-muted-foreground">
              A demo starts with an instrumental or a recorded piano loop. Set one first.
            </span>
          ) : null}
        </div>
      ) : null}

      {draft ? (
        <div className="mt-3 rounded-xl border border-[#FFD700]/40 bg-[#FFD700]/5 p-3">
          <audio controls src={draft.url} className="h-9 w-full" preload="metadata" />
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <Label htmlFor={`stem-label-${songId}`} className="text-xs">
                What is this stem?
              </Label>
              <Input
                id={`stem-label-${songId}`}
                value={label}
                onChange={(event) => setLabel(event.target.value.slice(0, 60))}
                placeholder={draftKind === "piano" ? "Piano loop" : "Lead vocal"}
                disabled={busy}
                className="h-8 text-xs"
              />
            </div>
            <Button size="sm" onClick={() => void saveStem()} disabled={busy || !label.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {busy ? stage || "Saving…" : "Save stem"}
            </Button>
            <Button size="sm" variant="ghost" onClick={discardDraft} disabled={busy}>
              Discard
            </Button>
          </div>
        </div>
      ) : null}

      {demo.stems.length ? (
        <ul className="mt-3 space-y-1.5">
          {demo.stems.map((stem) => (
            <li
              key={stem.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/50 px-2 py-1.5"
            >
              <span className="grid h-6 w-6 place-items-center rounded-full bg-[#004AAD]/20 text-[#4D8CFF]">
                {stem.kind === "piano" ? (
                  <Music className="h-3 w-3" />
                ) : (
                  <Mic className="h-3 w-3" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{stem.label}</p>
                <p className="text-[10px] text-muted-foreground">
                  {stem.kind === "piano" ? "Piano" : "Vocal"} · {clock(stem.durationSec)}
                </p>
              </div>
              {stem.url ? (
                <audio
                  ref={(node) => {
                    if (node) stemAudioRef.current.set(stem.id, node);
                    else stemAudioRef.current.delete(stem.id);
                  }}
                  controls
                  src={stem.url}
                  className="h-8 w-full sm:w-56"
                  preload="metadata"
                />
              ) : (
                <span className="text-[11px] text-muted-foreground">No listen link</span>
              )}
              {stem.url ? (
                <a
                  href={stem.url}
                  download={`${stem.label}.webm`}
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
                  className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          Stems you record here stay private to the song: every accepted co-writer, and the producer
          you invite, hears them with the words.
        </p>
      )}

      {error ? (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      ) : null}
    </section>
  );
}
