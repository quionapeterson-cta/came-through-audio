import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Loader2, Mic, RotateCcw, Square, Trash2, Upload, Waves } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CountInBadge } from "@/components/CountInBadge";
import { useCountIn } from "@/hooks/useCountIn";
import { supabase } from "@/integrations/supabase/client";
import {
  addJournalVoiceMemo,
  createJournalMemoUpload,
  deleteJournalVoiceMemo,
} from "@/lib/journal.functions";
import { JOURNAL_MEMO_BUCKET, MAX_MEMO_BYTES } from "@/lib/journal";

export type MemoView = {
  id: string;
  label: string;
  durationSec: number;
  createdAt: string;
  url: string | null;
};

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

/** The browser's own recorder format, falling back to WebM and then to whatever it will give us. */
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

function defaultLabel(existing: number): string {
  if (existing === 0) return "Chorus Melody Idea";
  return `Memo ${existing + 1}`;
}

/**
 * One-tap vocal melody memos for a journal song. The browser records, the server hands out a signed upload URL for the
 * member's own folder in the private bucket, and the row is written only after the file lands. Three memos a song; the
 * database enforces it too, so a fourth is refused rather than silently dropped.
 */
export function JournalRecorder({
  songId,
  memos,
  canEdit,
  onChanged,
}: {
  songId: string;
  memos: MemoView[];
  /** Only an editor records; every accepted co-writer still listens to what is there. */
  canEdit: boolean;
  onChanged: () => void;
}) {
  const startUpload = useServerFn(createJournalMemoUpload);
  const addMemo = useServerFn(addJournalVoiceMemo);
  const removeMemo = useServerFn(deleteJournalVoiceMemo);

  const [recording, setRecording] = useState(false);
  const {
    beats: countIn,
    change: changeCountIn,
    countDown,
    begin: beginCountIn,
    cancel: cancelCountIn,
  } = useCountIn();
  const [elapsed, setElapsed] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [label, setLabel] = useState(() => defaultLabel(memos.length));
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const frameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draftRef = useRef<Draft | null>(null);

  draftRef.current = draft;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const closeAudio = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    analyserRef.current = null;
    const ctx = audioContextRef.current;
    audioContextRef.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
  }, []);

  /** One live waveform pass: quiet bars when nothing is playing, a gold voiceprint while recording. */
  const drawWaveform = useCallback(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);
    const bars = Math.max(24, Math.floor(width / 6));
    const step = Math.max(1, Math.floor(data.length / bars));
    const barWidth = Math.max(2, width / bars - 2);

    for (let i = 0; i < bars; i += 1) {
      const sample = data[i * step] ?? 128;
      const amplitude = Math.abs(sample - 128) / 128;
      const barHeight = Math.max(2, amplitude * height * 0.9);
      const x = i * (barWidth + 2);
      const y = (height - barHeight) / 2;
      ctx.fillStyle = "#FFD700";
      ctx.globalAlpha = 0.45 + amplitude * 0.55;
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    frameRef.current = requestAnimationFrame(drawWaveform);
  }, []);

  const discardDraft = useCallback(() => {
    if (draftRef.current) URL.revokeObjectURL(draftRef.current.url);
    setDraft(null);
    setElapsed(0);
  }, []);

  const stopRecording = useCallback(() => {
    clearTimer();
    closeAudio();
    stopTracks();
    setRecording(false);
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        /* already stopped */
      }
    }
    recorderRef.current = null;
  }, [clearTimer, closeAudio, stopTracks]);

  const startRecording = useCallback(async () => {
    setError("");
    if (memos.length >= 3) {
      setError(
        "You have three memos on this song. Delete one on the server before adding another.",
      );
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("This browser can't record audio. Try Safari or Chrome on a phone or computer.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setError("This browser can't record audio. Try Safari or Chrome.");
      return;
    }
    try {
      // Started inside the tap, before the microphone await: Safari only lets an AudioContext start from a gesture, so
      // the clicks would otherwise be silent there (founder, 2026-12-07).
      const count = beginCountIn();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      if (!(await count.finished)) {
        stopTracks();
        return;
      }
      const mimeType = pickMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        const ctx = new AudioCtor();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.7;
        source.connect(analyser);
        analyserRef.current = analyser;
        drawWaveform();
      }

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        if (blob.size > MAX_MEMO_BYTES) {
          setError("That memo is over 10 MB. Record a shorter idea.");
          return;
        }
        const next: Draft = {
          blob,
          url: URL.createObjectURL(blob),
          durationSec,
          mimeType: type,
          extension: extensionFor(type),
        };
        setDraft(next);
        setElapsed(durationSec);
      };

      startedAtRef.current = Date.now();
      recorder.start(250);
      setElapsed(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setElapsed((Date.now() - startedAtRef.current) / 1000);
      }, 200);
    } catch (err) {
      stopTracks();
      closeAudio();
      const name = err instanceof DOMException ? err.name : "";
      setError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "Microphone access is blocked. Allow it in your browser settings, then try again."
          : "The microphone couldn't start. Check that no other app is using it.",
      );
    }
  }, [memos.length, beginCountIn, drawWaveform, stopTracks, closeAudio]);

  useEffect(() => {
    return () => {
      clearTimer();
      closeAudio();
      stopTracks();
      if (draftRef.current) URL.revokeObjectURL(draftRef.current.url);
    };
  }, [clearTimer, closeAudio, stopTracks]);

  const save = async () => {
    const current = draft;
    if (!current) return;
    const clean = label.trim();
    if (!clean) {
      setError("Add a short label so you know which idea this is.");
      return;
    }
    if (current.blob.size > MAX_MEMO_BYTES) {
      setError("That memo is over 10 MB. Record a shorter idea.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      setStage("Preparing the upload…");
      const target = await startUpload({
        data: {
          songId,
          name: `memo-${Date.now()}.${current.extension}`,
          size: current.blob.size,
          type: current.mimeType,
        },
      });
      setStage("Uploading the memo…");
      const { error: uploadError } = await supabase.storage
        .from(JOURNAL_MEMO_BUCKET)
        .uploadToSignedUrl(target.path, target.token, current.blob, {
          contentType: current.mimeType,
        });
      if (uploadError)
        throw new Error("The upload didn't finish. Check your connection and try again.");
      setStage("Saving the memo…");
      await addMemo({
        data: {
          songId,
          label: clean,
          r2Key: target.path,
          durationSec: current.durationSec,
        },
      });
      URL.revokeObjectURL(current.url);
      setDraft(null);
      setElapsed(0);
      setLabel(defaultLabel(memos.length + 1));
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that memo. Try again.");
    } finally {
      setBusy(false);
      setStage("");
    }
  };

  /** A saved memo can be removed (founder, 2026-12-10): the server drops the row and the file, then the page re-reads. */
  const deleteMemo = async (memo: MemoView) => {
    setDeleting(memo.id);
    setError("");
    try {
      await removeMemo({ data: { memoId: memo.id } });
      setConfirmDelete(null);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete that memo. Try again.");
    } finally {
      setDeleting(null);
    }
  };

  const full = memos.length >= 3;

  return (
    <section className="rounded-xl border border-border bg-card/70 px-3 py-2">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (countDown > 0) {
              cancelCountIn();
              return;
            }
            if (recording) stopRecording();
            else void startRecording();
          }}
          disabled={!canEdit || busy || !!draft}
          title={canEdit ? undefined : "Only a writer with edit access can record a memo."}
          aria-label={recording ? "Stop recording" : "Start recording a melody memo"}
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 transition ${
            recording
              ? "border-red-500 bg-red-500/15 text-red-400"
              : "border-[#FFD700] bg-[#FFD700]/10 text-[#FFD700] hover:bg-[#FFD700]/20 disabled:cursor-not-allowed disabled:opacity-40"
          }`}
        >
          {recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <Waves className="h-3.5 w-3.5 shrink-0 text-[#FFD700]" />
              <span className={recording ? "font-bold text-[#FFD700]" : "truncate"}>
                {recording
                  ? `Recording · ${clock(elapsed)}`
                  : countDown > 0
                    ? `Count-in · ${countDown}`
                    : draft
                      ? `Recorded · ${clock(elapsed)}`
                      : "Voice memos — tap to capture the idea before it goes"}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {recording ? (
                <span className="flex items-center gap-1 text-red-400">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" /> live
                </span>
              ) : null}
              {canEdit && !recording ? (
                <CountInBadge value={countIn} onChange={changeCountIn} disabled={!!draft || busy} />
              ) : null}
              <span>{memos.length} of 3</span>
            </span>
          </div>
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="mt-1 h-6 w-full rounded-md border border-border/50 bg-background/60"
          />
        </div>
      </div>

      {draft ? (
        <div className="mt-2 rounded-lg border border-[#FFD700]/40 bg-[#FFD700]/5 p-2">
          <audio controls src={draft.url} className="h-8 w-full" preload="metadata" />
          <div className="mt-3 space-y-2">
            <Label htmlFor={`memo-label-${songId}`} className="text-xs">
              What is this idea?
            </Label>
            <Input
              id={`memo-label-${songId}`}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={80}
              placeholder="Chorus Melody Idea"
              disabled={busy}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void save()} disabled={busy || !label.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {busy ? stage || "Saving…" : "Save memo"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={discardDraft}
              disabled={busy}
              className="text-muted-foreground"
            >
              <RotateCcw className="h-4 w-4" /> Record again
            </Button>
          </div>
        </div>
      ) : full ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Three memos is the limit for one song. The older ones are still in your private folder.
        </p>
      ) : null}

      {error ? (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      ) : null}

      {memos.length ? (
        <ul className="mt-1.5 space-y-1">
          {memos.map((memo) => (
            <li
              key={memo.id}
              className="rounded-lg border border-border bg-background/60 px-2 py-1.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <span className="text-sm font-semibold">{memo.label}</span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  {clock(memo.durationSec)} ·{" "}
                  {new Date(memo.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                  <button
                    type="button"
                    aria-label={`Delete ${memo.label}`}
                    title={
                      canEdit
                        ? "Delete this memo"
                        : "Only a writer with edit access can delete a memo."
                    }
                    disabled={!canEdit || deleting === memo.id}
                    onClick={() =>
                      setConfirmDelete((current) => (current === memo.id ? null : memo.id))
                    }
                    className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground hover:text-red-400 disabled:opacity-30"
                  >
                    {deleting === memo.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </span>
              </div>
              {confirmDelete === memo.id ? (
                <div className="mt-1 flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1">
                  <span className="text-xs text-destructive">Delete this memo?</span>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-6 px-2 text-[11px]"
                    disabled={deleting === memo.id}
                    onClick={() => void deleteMemo(memo)}
                  >
                    {deleting === memo.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : null}
                    Delete
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px] text-muted-foreground"
                    disabled={deleting === memo.id}
                    onClick={() => setConfirmDelete(null)}
                  >
                    Keep
                  </Button>
                </div>
              ) : null}
              {memo.url ? (
                <audio controls src={memo.url} className="mt-1 h-7 w-full" preload="metadata" />
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  The private playback link couldn't be signed. Reload the page to try again.
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          Hum the melody or talk through the arrangement — up to three per song, stored privately.
        </p>
      )}
    </section>
  );
}
