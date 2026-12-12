import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { SignupCard } from "@/components/SignupCard";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { listBeatStore } from "@/lib/journal.functions";
import { submitBeatForSync } from "@/lib/sync.functions";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";
import type { BeatView } from "@/lib/journal.functions";
import { startingBeatId, submittable, unmatchedAsk } from "@/lib/sync-submit";

/**
 * A producer's sync submission (founder, 2026-12-10): the one form that sends a beat to the sync review.
 *
 * It needs at least a free account, because the submission, the terms and the files hang off an account. The instructions
 * come first, so a producer knows the ownership rule and the 50/50 split before typing anything. Only a beat that is
 * published, public and carries its trackout ZIP is offered: the sync catalog reads public beats with stems, so a beat
 * that fails either rule would be reviewed and still never show.
 */
export const Route = createFileRoute("/sync_/submit")({
  head: () => ({
    meta: [
      { title: "Submit a beat for sync — Came Through Audio" },
      {
        name: "description",
        content:
          "Send a beat to Came Through Audio for film, TV, games and ads. A free account is all it takes; you keep the composition and the master money, and we take 50% of the upfront sync fee.",
      },
      { property: "og:title", content: "Submit a beat for sync — Came Through Audio" },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SyncSubmitPage,
});

function SyncSubmitPage() {
  const { user, loading } = useAuth();
  const list = useServerFn(listBeatStore);
  const [beats, setBeats] = useState<BeatView[] | null>(null);

  useEffect(() => {
    if (!user) {
      setBeats(null);
      return;
    }
    let alive = true;
    void list()
      .then((data) => {
        if (alive) setBeats(data.beats);
      })
      .catch(() => {
        if (alive) {
          setBeats([]);
          toast.error("Couldn't read your beats. Reload the page and try again.");
        }
      });
    return () => {
      alive = false;
    };
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="min-h-screen bg-[#0B0B0B] px-3 py-4 text-white sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BrandLogo />
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/sync" className={PILL_IDLE}>
              Sync catalog
            </Link>
            <Link to="/store/cta" className={PILL_IDLE}>
              CTA Official
            </Link>
          </div>
        </div>

        <header className="mt-4 max-w-2xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#4D8CFF]">
            Sync licensing
          </p>
          <h1 className="mt-1 text-2xl font-black leading-tight sm:text-3xl">
            Submit a beat for sync
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            We place beats in film, TV, games and ads. Send one and the team reviews it. Nothing is
            charged to submit.
          </p>
        </header>

        <section
          className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
          aria-label="What you need"
        >
          <h2 className="text-sm font-black uppercase tracking-[0.12em] text-white">
            Before you send
          </h2>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-white/70">
            <li>
              A Came Through Audio account, at least the free one. The submission, the terms and the
              files stay with your account.
            </li>
            <li>
              You must own the master and 100% of the composition. No co-writer or label may hold a
              share you cannot sign for.
            </li>
            <li>The beat must have no uncleared samples.</li>
            <li>
              You upload the trackout ZIP (the separate stems) and switch the beat public, so a sync
              buyer can hear it and download the stems.
            </li>
            <li>
              If we accept the beat, you sign the 50/50 net schedule and CTA countersigns it. The
              beat goes live after both signatures.
            </li>
            <li>
              You keep the money for the composition and the master from the sync deal. CTA collects
              50% of the upfront fee the licensee pays.
            </li>
          </ol>
        </section>

        {loading ? (
          <p className="mt-6 text-sm text-white/60">Checking your account…</p>
        ) : !user ? (
          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-6">
            <h2 className="text-lg font-bold">Sign in free to apply</h2>
            <p className="mt-1.5 text-sm text-white/65">
              A free account is enough. It keeps your submission, your signed terms and your files
              in one place, and lets you see where the beat is.
            </p>
            <div className="mt-4">
              <SignupCard returnPath="/sync/submit" />
            </div>
          </div>
        ) : (
          <SubmitForm beats={beats ?? []} />
        )}

        <p className="mt-6 text-sm leading-relaxed text-white/55">
          A label-signed beat needs none of this: it goes live in sync as soon as its trackout ZIP
          is on it.
        </p>
      </div>
    </main>
  );
}

function SubmitForm({ beats }: { beats: BeatView[] }) {
  const send = useServerFn(submitBeatForSync);
  const ready = beats.filter(submittable);
  const [beatId, setBeatId] = useState("");
  const [ipi, setIpi] = useState("");
  const [mood, setMood] = useState("");
  const [note, setNote] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  // A `?beat=` link from Beat Hub's "Submit for Sync" opens on that beat (founder, 2026-12-12). The hub sends the
  // beat's public slug, so the pick matches the id, the slug and the share link, not the id alone.
  const asked = useMemo(
    () => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("beat")),
    [],
  );
  const missing = unmatchedAsk(ready, asked);
  useEffect(() => {
    if (beatId) return;
    setBeatId(startingBeatId(ready, asked));
  }, [ready, asked, beatId]);

  if (sent) {
    return (
      <section className="mt-4 rounded-2xl border border-[#4D8CFF]/45 bg-white/[0.06] p-4 sm:p-6">
        <h2 className="text-lg font-bold">Sent for review</h2>
        <p className="mt-1.5 text-sm text-white/70">
          The team reads the beat next. If it is accepted, you sign the 50/50 net schedule and the
          beat goes live in the sync catalog.
        </p>
        <Link to="/sync" className={`${PILL} mt-4`}>
          Back to the sync catalog
        </Link>
      </section>
    );
  }

  if (!ready.length) {
    return (
      <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-6">
        <h2 className="text-lg font-bold">No beat is ready to send yet</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-white/70">
          A beat needs three things first: it is listed, it is switched public, and its trackout ZIP
          is on it. Add the stems in Beat Hub, then come back.
        </p>
        <a href="/workspace?tab=journal&journal=beats" className={`${PILL_IDLE} mt-4`}>
          Open Beat Hub
        </a>
      </section>
    );
  }

  return (
    <section className="mt-4 space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-6">
      <h2 className="text-lg font-bold">The submission</h2>
      {missing ? (
        <p className="rounded-lg border border-[#FFD700]/45 bg-[#FFD700]/5 px-3 py-2 text-xs leading-relaxed text-[#FFD700]">
          The beat you came from is not in the list below. It needs its trackout ZIP uploaded and its public page
          switched on first. Pick another beat, or open Beat Hub and add the stems.
        </p>
      ) : null}
      <div>
        <Label className="text-white/70">The beat</Label>
        <select
          value={beatId}
          onChange={(e) => setBeatId(e.target.value)}
          className="mt-1 h-9 w-full rounded-md border border-white/10 bg-white/5 px-2 text-sm text-white"
        >
          {ready.map((b) => (
            <option key={b.id} value={b.id} className="text-black">
              {b.title || "Untitled beat"} · {b.bpm ? `${b.bpm} BPM · ` : ""}
              {b.genre || "No genre"}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-white/70">Your IPI name number</Label>
          <Input
            value={ipi}
            onChange={(e) => setIpi(e.target.value.replace(/[^\d]/g, "").slice(0, 20))}
            placeholder="00123456789"
            className="mt-1 bg-white/5 text-white placeholder:text-white/35"
          />
        </div>
        <div>
          <Label className="text-white/70">Mood (optional)</Label>
          <Input
            value={mood}
            onChange={(e) => setMood(e.target.value.slice(0, 60))}
            placeholder="Dark, warm, triumphant"
            className="mt-1 bg-white/5 text-white placeholder:text-white/35"
          />
        </div>
      </div>
      <div>
        <Label className="text-white/70">A note for the team (optional)</Label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, 2000))}
          rows={3}
          className="mt-1 w-full rounded-md border border-white/10 bg-white/5 p-2 text-sm text-white"
          placeholder="Where it would fit, writers, anything we should know."
        />
      </div>
      <label className="flex items-start gap-2 text-sm leading-relaxed text-white/70">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-1 h-4 w-4 shrink-0"
        />
        <span>
          I own the master and 100% of the composition. The beat has no uncleared samples. I agree
          to the 50/50 net split of the sync fee on the schedule.
        </span>
      </label>
      <button
        type="button"
        className={`${PILL} w-full`}
        disabled={busy || !beatId || !ipi.trim() || !agreed}
        onClick={() => {
          setBusy(true);
          void send({
            data: {
              beatId,
              noUnclearedSamples: agreed,
              coProducers: [],
              ipi,
              mood,
              note,
            },
          })
            .then(() => setSent(true))
            .catch((error) => {
              toast.error(
                error instanceof Error ? error.message : "Couldn't send that submission.",
              );
            })
            .finally(() => setBusy(false));
        }}
      >
        <Send className="h-3.5 w-3.5" /> Send for review
      </button>
    </section>
  );
}
