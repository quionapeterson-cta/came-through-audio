import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, Send } from "lucide-react";
import { toast } from "sonner";
import { BeatStoreSurface, type StoreRowBeat } from "@/components/BeatStore";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StoreBrandHeader, StoreUtilityBar } from "@/components/StoreChrome";
import { listSyncCatalog, requestSyncQuote } from "@/lib/sync.functions";
import { oneStopReady } from "@/lib/sync-licensing";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";
import { SITE_URL } from "@/lib/email-layout";

/** The sync catalog's own link, so the copy icon copies this shelf and not the beat store. */
const SYNC_URL = `${SITE_URL.replace(/\/+$/, "")}/sync`;

/**
 * B2B sync licensing (founder, 2026-12-09): the sync catalog as compact rows, with mood, genre, BPM, duration and stems
 * filters, a One-Stop Ready mark where it applies, and "Request Sync Quote", which sends a message and never opens a
 * lease checkout. Label-signed sync beats always sort first, then the curated outside beats.
 */
export const Route = createFileRoute("/sync")({
  loader: () => listSyncCatalog(),
  head: () => ({
    meta: [
      { title: "Sync licensing — Came Through Audio" },
      {
        name: "description",
        content:
          "License a Came Through Audio beat for film, TV, games and ads. One-stop ready beats, with stems and a quote in writing.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SyncPage,
});

function SyncPage() {
  const { beats } = Route.useLoaderData();
  const [mood, setMood] = useState("All");
  const [bpmMax, setBpmMax] = useState("");
  const [durationMax, setDurationMax] = useState("");
  const [stemsOnly, setStemsOnly] = useState(false);
  const [quoteFor, setQuoteFor] = useState<StoreRowBeat | null>(null);
  const moods = useMemo(() => ["All", ...new Set(beats.map((b) => b.mood).filter(Boolean))], [beats]);
  const shown = useMemo(
    () =>
      beats.filter(
        (b) =>
          (mood === "All" || b.mood === mood) &&
          (!bpmMax || (b.bpm ?? 0) <= Number(bpmMax)) &&
          (!durationMax || (b.durationSec ?? 0) <= Number(durationMax) * 60) &&
          (!stemsOnly || b.availableFiles?.trackout),
      ),
    [beats, mood, bpmMax, durationMax, stemsOnly],
  );
  return (
    <main className="min-h-screen bg-[#0B0B0B] px-3 py-4 text-white sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-6xl">
        {/* The same top layout every store view draws (founder, 2026-12-13). */}
        <StoreUtilityBar view="sync" link={SYNC_URL} />
        <StoreBrandHeader view="sync" />
        <header className="mt-4 max-w-2xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#4D8CFF]">Sync licensing</p>
          <h1 className="mt-1 text-2xl font-black leading-tight sm:text-3xl">
            Music for film, TV, games and ads
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Every cleared beat with its stems. Ask for a quote in writing; nothing is charged here.
          </p>
          {/* A producer's way in: send a beat to the sync review (founder, 2026-12-10). */}
          <Link to="/sync/submit" className={`${PILL} mt-3`}>
            <Send className="h-3.5 w-3.5" /> Submit a beat
          </Link>
        </header>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="-mx-3 flex w-full gap-1.5 overflow-x-auto px-3 pb-1 sm:mx-0 sm:w-auto sm:flex-wrap sm:px-0">
            {moods.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMood(m)}
                className={m === mood ? PILL : PILL_IDLE}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="flex items-end gap-2">
            <div>
              <Label className="text-[10px] text-white/50">Max BPM</Label>
              <Input
                value={bpmMax}
                onChange={(e) => setBpmMax(e.target.value.replace(/\D/g, "").slice(0, 3))}
                className="h-9 w-20 border-white/10 bg-white/[0.04] text-white"
              />
            </div>
            <div>
              <Label className="text-[10px] text-white/50">Max minutes</Label>
              <Input
                value={durationMax}
                onChange={(e) => setDurationMax(e.target.value.replace(/\D/g, "").slice(0, 2))}
                className="h-9 w-20 border-white/10 bg-white/[0.04] text-white"
              />
            </div>
            <button
              type="button"
              onClick={() => setStemsOnly((v) => !v)}
              aria-pressed={stemsOnly}
              className={stemsOnly ? PILL : PILL_IDLE}
            >
              Stems
            </button>
          </div>
        </div>
        <div className="mt-3">
          <BeatStoreSurface
            beats={shown.map((b) => ({ ...b, beatHref: `/beat/${b.slug}` }))}
            title="Sync catalog"
            subtitle={`${shown.length} beat${shown.length === 1 ? "" : "s"} cleared for sync.`}
            emptyNote="No sync beats match those filters yet."
            bare
          />
        </div>
        <ul className="mt-4 space-y-2">
          {shown.map((b) => (
            <li key={`quote-${b.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
              <span className="flex min-w-0 items-center gap-2 text-sm">
                <span className="truncate font-semibold">{b.title || "Untitled beat"}</span>
                {oneStopReady(b) ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-black uppercase tracking-[0.1em] text-[#004AAD]">
                    <BadgeCheck className="h-3 w-3" /> One-Stop Ready
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                className={`${PILL} w-full sm:w-auto`}
                onClick={() => setQuoteFor(b)}
              >
                <Send className="h-3.5 w-3.5" /> Request Sync Quote
              </button>
            </li>
          ))}
        </ul>
        {quoteFor ? <QuoteDialog beat={quoteFor} onClose={() => setQuoteFor(null)} /> : null}
      </div>
    </main>
  );
}

function QuoteDialog({ beat, onClose }: { beat: StoreRowBeat; onClose: () => void }) {
  const fn = useServerFn(requestSyncQuote);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [project, setProject] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Request a sync quote">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-md space-y-2 rounded-2xl border border-white/15 bg-[#0B0B0B] p-4 text-white">
        <h3 className="text-sm font-black">Request a sync quote · {beat.title || "Beat"}</h3>
        <div>
          <Label className="text-white/70">Your name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="bg-white/5 text-white" />
        </div>
        <div>
          <Label className="text-white/70">Email</Label>
          <Input value={email} onChange={(e) => setEmail(e.target.value)} className="bg-white/5 text-white" />
        </div>
        <div>
          <Label className="text-white/70">Company (optional)</Label>
          <Input value={company} onChange={(e) => setCompany(e.target.value)} className="bg-white/5 text-white" />
        </div>
        <div>
          <Label className="text-white/70">The project</Label>
          <textarea
            value={project}
            onChange={(e) => setProject(e.target.value)}
            rows={3}
            className="w-full rounded-md border border-white/10 bg-white/5 p-2 text-sm text-white"
          />
        </div>
        <button
          type="button"
          className={`${PILL} h-9 w-full`}
          disabled={busy || !name.trim() || !email.includes("@")}
          onClick={() => {
            setBusy(true);
            void fn({ data: { beatId: beat.id, name, email, company, project } })
              .then(() => {
                toast.success("Your request is in. We'll answer by email.");
                onClose();
              })
              .catch((e) => {
                toast.error(e instanceof Error ? e.message : "Couldn't send that request.");
                setBusy(false);
              });
          }}
        >
          Send the request
        </button>
      </div>
    </div>
  );
}
