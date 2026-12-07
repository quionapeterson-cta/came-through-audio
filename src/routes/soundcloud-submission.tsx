import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { CheckCircle2, PauseCircle, UploadCloud } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { SignupCard } from "@/components/SignupCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  createSoundcloudUpload,
  getMySoundcloudStatus,
  getMySoundcloudTracks,
  getSoundcloudQueueStatus,
  submitSoundcloudTrack,
} from "@/lib/soundcloud.functions";
import {
  FOCUS_GENRES,
  MAX_MP3_BYTES,
  SOUNDCLOUD_BUCKET,
  SOUNDCLOUD_PLAYLIST_URL,
  WEEKLY_TRACK_CAP,
  mp3RuleLabel,
} from "@/lib/soundcloud";

/**
 * SoundCloud & Artist Spotlight submission (founder, 2026-12-07).
 *
 * The ticker and the paused card are the queue's own honesty: fifty tracks a week, then the form closes until Monday at
 * 7:00 AM. An artist gets two a week (one after three filled weeks), and the server checks both again before it hands
 * out an upload URL. The MP3 goes straight to the private bucket; the page never posts the file through a function.
 */
export const Route = createFileRoute("/soundcloud-submission")({
  head: () => ({
    meta: [
      { title: "SoundCloud & Artist Spotlight Submission — Came Through Audio" },
      {
        name: "description",
        content:
          "Send one MP3 for the Came Through Audio SoundCloud playlist and the weekly Artist Spotlight. Fifty tracks a week, two per artist, reviewed by the team and played twice.",
      },
      {
        property: "og:title",
        content: "SoundCloud & Artist Spotlight Submission — Came Through Audio",
      },
      {
        property: "og:description",
        content:
          "A real queue for independent music: fifty tracks a week, a double pass by our team, and a weekly Artist Spotlight.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SoundcloudSubmissionPage,
});

function SoundcloudSubmissionPage() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const queue = useQuery({
    queryKey: ["soundcloud-queue"],
    queryFn: () => getSoundcloudQueueStatus(),
    refetchInterval: 60000,
  });
  const mineStatus = useServerFn(getMySoundcloudStatus);
  const myTracksFn = useServerFn(getMySoundcloudTracks);
  const status = useQuery({
    queryKey: ["soundcloud-mine", user?.id],
    queryFn: () => mineStatus(),
    enabled: !!user,
  });
  const tracks = useQuery({
    queryKey: ["soundcloud-my-tracks", user?.id],
    queryFn: () => myTracksFn(),
    enabled: !!user,
  });

  // Never claim the queue is full before the status has answered: a failed read is not a closed door.
  const used = queue.data?.used ?? 0;
  const full = queue.data ? !queue.data.open : false;

  if (loading || queue.isLoading) {
    return (
      <Shell>
        <p className="text-ink-muted">Loading the queue…</p>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mx-auto max-w-3xl px-6 pb-20 pt-10 sm:pt-14">
        <p className="text-xs font-bold uppercase tracking-[3px] text-electric">
          Independent artists
        </p>
        <h1 className="mt-3 text-4xl font-extrabold leading-tight sm:text-5xl">
          SoundCloud &amp; Artist Spotlight Submission
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-ink-muted">
          This is the one door for your music. Every track we accept is heard by our editorial team
          twice, and the strongest of the week becomes the Artist Spotlight on our homepage.
        </p>

        {/* The ticker: a live count, and a neon edge while slots are still open. */}
        <div
          className={`mt-7 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-[1.5px] ${
            full
              ? "border border-ink-border bg-ink text-ink-muted"
              : "border border-electric/60 bg-electric/10 text-electric shadow-[0_0_18px_rgba(77,140,255,0.45)] ring-1 ring-electric/40"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              full ? "bg-ink-muted" : "animate-pulse bg-electric shadow-[0_0_8px_#4D8CFF]"
            }`}
            aria-hidden="true"
          />
          {full
            ? `Queue Status: Full [${WEEKLY_TRACK_CAP}/${WEEKLY_TRACK_CAP} Slots Filled This Week]`
            : `Queue Status: Open [${used}/${WEEKLY_TRACK_CAP} Slots Filled This Week]`}
        </div>

        {queue.isError ? (
          <p className="mt-3 text-sm text-red-400">
            We couldn&apos;t read the live queue count. A submission is still checked against the
            real queue when you send it.
          </p>
        ) : null}

        {full ? <QueueFullCard /> : null}

        {!user ? (
          <div className="mt-8 rounded-2xl border border-ink-border bg-card p-6 sm:p-8">
            <h2 className="text-xl font-bold">Sign in to send a track</h2>
            <p className="mt-2 text-sm text-ink-muted">
              The queue is tied to an account so one artist can't take every slot, and so you can
              see where your track is. It takes a minute.
            </p>
            <div className="mt-5">
              <SignupCard returnPath="/soundcloud-submission" />
            </div>
          </div>
        ) : full ? null : (
          <SubmissionForm
            userId={user.id}
            status={status.data}
            onSubmitted={async () => {
              await Promise.all([
                qc.invalidateQueries({ queryKey: ["soundcloud-queue"] }),
                qc.invalidateQueries({ queryKey: ["soundcloud-mine"] }),
                qc.invalidateQueries({ queryKey: ["soundcloud-my-tracks"] }),
              ]);
            }}
          />
        )}

        {user && tracks.data?.length ? (
          <section className="mt-10">
            <h2 className="text-lg font-bold">Your tracks this week</h2>
            <ul className="mt-3 space-y-2">
              {tracks.data.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-border bg-card px-4 py-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{t.trackTitle}</span>
                    <span className="block text-sm text-ink-muted">
                      {t.artistName} · {t.genre}
                    </span>
                  </span>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                      t.approved
                        ? "border-electric text-electric"
                        : "border-ink-border text-ink-muted"
                    }`}
                  >
                    {t.approved ? "Approved for the playlist" : "In review"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="mt-10 text-sm leading-relaxed text-ink-muted">
          One MP3, one track. Send your strongest work rather than your newest — the team hears
          every submission twice before deciding.
        </p>
        <p className="mt-2 text-xs text-ink-muted">
          {SOUNDCLOUD_PLAYLIST_URL ? (
            <a
              href={SOUNDCLOUD_PLAYLIST_URL}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-electric underline"
            >
              Listen to the official SoundCloud playlist
            </a>
          ) : (
            "The official playlist link is coming soon."
          )}
        </p>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="dark min-h-screen bg-ink text-ink-foreground">
      <header className="border-b border-ink-border">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-5">
          <BrandLogo />
          <div className="flex items-center gap-5 text-sm font-semibold">
            <Link to="/contact-us" className="text-ink-muted transition hover:text-electric">
              Contact us
            </Link>
            <Link to="/contact" className="text-ink-muted transition hover:text-electric">
              Help Center
            </Link>
            <Link to="/" className="text-ink-muted transition hover:text-electric">
              Home
            </Link>
          </div>
        </div>
      </header>
      <main className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[44rem] -translate-x-1/2 rounded-full bg-electric/20 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">{children}</div>
      </main>
    </div>
  );
}

/** State B: the form is gone, and the card says why without apologising for it. */
function QueueFullCard() {
  return (
    <section className="mt-8 rounded-2xl border border-ink-border bg-card p-7 sm:p-10">
      <PauseCircle className="h-9 w-9 text-electric" />
      <h2 className="mt-3 text-2xl font-bold">Our Ears Are Full! 🎧</h2>
      <p className="mt-3 max-w-xl leading-relaxed text-ink-muted">
        We have reached our weekly limit of {WEEKLY_TRACK_CAP} submissions. Our editorial team is
        currently listening and swiping through this week&apos;s queue.
      </p>
      <p className="mt-3 max-w-xl leading-relaxed text-ink-muted">
        Submissions will automatically reset and open back up next Monday at 7:00 AM EST.
      </p>
      <p className="mt-5 text-sm text-ink-muted">
        In the meantime,{" "}
        <Link to="/contact-us" className="font-semibold text-electric underline">
          a business or branding question
        </Link>{" "}
        can still reach the team.
      </p>
    </section>
  );
}

function SubmissionForm({
  userId,
  status,
  onSubmitted,
}: {
  userId: string;
  status:
    | {
        mine: number;
        limit: number;
        canSubmit: boolean;
        reason: string | null;
      }
    | undefined;
  onSubmitted: () => Promise<void>;
}) {
  const startUpload = useServerFn(createSoundcloudUpload);
  const submit = useServerFn(submitSoundcloudTrack);
  const fileRef = useRef<HTMLInputElement>(null);
  const [trackTitle, setTrackTitle] = useState("");
  const [artistName, setArtistName] = useState("");
  const [genre, setGenre] = useState<string>(FOCUS_GENRES[0]);
  const [file, setFile] = useState<File | null>(null);
  const [agreement, setAgreement] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [failure, setFailure] = useState("");
  const [done, setDone] = useState(false);

  const atLimit = status ? !status.canSubmit : false;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFailure("");
    if (!file) {
      setFailure("Choose the MP3 you want to send.");
      return;
    }
    if (!/\.mp3$/i.test(file.name)) {
      setFailure("That isn't an MP3. Export the track as an MP3 and try again.");
      return;
    }
    if (file.size > MAX_MP3_BYTES) {
      setFailure("That MP3 is over 25 MB. Export a smaller copy and try again.");
      return;
    }
    if (!agreement) {
      setFailure("Agree to the playlist terms so we can play the track.");
      return;
    }
    setBusy(true);
    try {
      setStage("Uploading your MP3…");
      const target = await startUpload({
        data: { name: file.name, size: file.size, type: "audio/mpeg" },
      });
      const { error } = await supabase.storage
        .from(SOUNDCLOUD_BUCKET)
        .uploadToSignedUrl(target.path, target.token, file, { contentType: "audio/mpeg" });
      if (error) throw new Error("The upload didn't finish. Check your connection and try again.");
      setStage("Adding it to the queue…");
      await submit({
        data: {
          trackTitle,
          artistName,
          genre: genre as (typeof FOCUS_GENRES)[number],
          mp3Path: target.path,
          agreement: true,
        },
      });
      setDone(true);
      setTrackTitle("");
      setArtistName("");
      setFile(null);
      setAgreement(false);
      if (fileRef.current) fileRef.current.value = "";
      await onSubmitted();
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
      setStage("");
    }
  }

  if (done) {
    return (
      <section className="mt-8 rounded-2xl border-2 border-electric bg-card p-7 text-center sm:p-10">
        <CheckCircle2 className="mx-auto h-10 w-10 text-electric" />
        <h2 className="mt-3 text-2xl font-bold">It&apos;s in the queue</h2>
        <p className="mx-auto mt-2 max-w-md text-ink-muted">
          Our editorial team hears every track twice before deciding. If yours makes the cut, it
          goes on the SoundCloud playlist and can become the week&apos;s Artist Spotlight.
        </p>
        <Button variant="outline" className="mt-6" onClick={() => setDone(false)}>
          Send another track
        </Button>
      </section>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-8 space-y-5 rounded-2xl border border-ink-border bg-card p-6 shadow-[0_0_40px_rgba(0,0,0,0.35)] sm:p-8"
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Send a track</h2>
        <span className="rounded-full border border-ink-border px-3 py-1 text-xs font-semibold text-ink-muted">
          {status ? `${status.mine} of ${status.limit} used this week` : "Checking your slots…"}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Track title">
          <Input
            value={trackTitle}
            onChange={(e) => setTrackTitle(e.target.value)}
            maxLength={120}
            placeholder="The finished title"
            className="border-ink-border bg-ink text-ink-foreground placeholder:text-ink-muted"
          />
        </Field>
        <Field label="Artist / band name">
          <Input
            value={artistName}
            onChange={(e) => setArtistName(e.target.value)}
            maxLength={120}
            placeholder="How you want to be credited"
            className="border-ink-border bg-ink text-ink-foreground placeholder:text-ink-muted"
          />
        </Field>
      </div>

      <Field label="Focus genre">
        <select
          value={genre}
          onChange={(e) => setGenre(e.target.value)}
          className="h-11 w-full rounded-lg border border-ink-border bg-ink px-3 text-sm text-ink-foreground"
        >
          {FOCUS_GENRES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </Field>

      {/* A plain wrapper, not Field: a label inside a label swallows the file picker's own click. */}
      <div className="block space-y-1.5">
        <span className="text-sm font-semibold">MP3 upload</span>
        <label
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink-border bg-ink px-4 py-8 text-center transition hover:border-electric/70"
          htmlFor="soundcloud-mp3"
        >
          <UploadCloud className="h-7 w-7 text-electric" />
          <span className="text-sm font-semibold">{file ? file.name : "Choose your MP3"}</span>
          <span className="text-xs text-ink-muted">{mp3RuleLabel}</span>
          <input
            ref={fileRef}
            id="soundcloud-mp3"
            type="file"
            accept="audio/mpeg,.mp3"
            className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
      </div>

      <label className="flex items-start gap-3 rounded-xl border border-ink-border bg-ink p-4">
        <input
          type="checkbox"
          checked={agreement}
          onChange={(e) => setAgreement(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[#4D8CFF]"
        />
        <span className="text-sm leading-relaxed text-ink-muted">
          I confirm I own or control the rights to this track, and I agree that Came Through Audio
          may play it on the official SoundCloud playlist and Artist Spotlight, now and in the
          future.
        </span>
      </label>

      {status?.reason && atLimit ? (
        <p className="rounded-lg border border-electric/40 bg-electric/10 px-4 py-3 text-sm font-semibold text-electric">
          {status.reason}
        </p>
      ) : null}
      {failure ? <p className="text-sm text-red-400">{failure}</p> : null}

      <Button type="submit" disabled={busy || atLimit || !userId} className="w-full rounded-full">
        {busy ? stage || "Sending…" : atLimit ? "Submission limit reached" : "Submit to the queue"}
      </Button>
      <p className="text-center text-xs text-ink-muted">
        One MP3 per submission. The button comes back the moment one of your slots opens.
      </p>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </label>
  );
}
