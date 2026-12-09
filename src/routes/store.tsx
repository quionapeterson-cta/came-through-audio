import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { BadgeCheck, Copy, Headphones, Music, Users } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { listStoreBeats } from "@/lib/beat-store.functions";
import {
  STORE_NAME,
  groupByProducer,
  isSignedProducer,
  producerSlug,
  storeBeatMeta,
  storeUrl,
} from "@/lib/beat-store";
import { formatCents } from "@/lib/journal";

export const Route = createFileRoute("/store")({
  /** Read on the server, so the master link previews and the page arrives with its shelf already on it. */
  loader: () => listStoreBeats(),
  head: () => ({
    meta: [
      { title: `${STORE_NAME} — Came Through Audio` },
      {
        name: "description",
        content:
          "The official Came Through Audio Beat Store. Hear a preview, see the lease, trackout and exclusive prices, and license a beat from a Came Through Audio producer.",
      },
      { property: "og:title", content: `${STORE_NAME} — Came Through Audio` },
      {
        property: "og:description",
        content:
          "The official beat store: every public beat from Came Through Audio producers, with previews and license prices.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StorePage,
});

/**
 * The official storefront (founder, 2026-12-07; branded 2026-12-08): every producer's published and public beats on one
 * page. The signed roster is named first, and each producer links to their own shelf at `/store/<slug>`. A card opens
 * the beat's own `/beat/<slug>` page to listen and license, so a shared beat link keeps working.
 */
/** A shared "no such shelf" card, so an old producer link still lands on a branded page. */
export function StoreNotFound() {
  return (
    <main className="min-h-screen bg-[#0b0b0b] px-4 py-10 text-white sm:py-14">
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex justify-center">
          <BrandLogo />
        </div>
        <div className="mt-10 rounded-3xl border border-white/15 bg-[#111] p-8 text-center">
          <h1 className="text-2xl font-black">This shelf isn&apos;t here</h1>
          <p className="mt-2 text-sm text-white/70">
            The producer&apos;s name may have changed, or the link is older than their store.
          </p>
          <Link to="/store" className="mt-6 inline-block">
            <Button className="bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
              Open the official beat store
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}

function StorePage() {
  const { beats, producers } = Route.useLoaderData();
  const groups = groupByProducer(beats);
  const [copied, setCopied] = useState(false);
  const master = storeUrl();

  async function copyMaster() {
    try {
      await navigator.clipboard.writeText(master);
      setCopied(true);
      toast.success("Store link copied.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link. Select it and copy by hand.");
    }
  }

  return (
    <main className="min-h-screen bg-[#0b0b0b] px-4 py-10 text-white sm:py-14">
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo />
          <Link to="/" className="text-sm font-semibold text-white/70 hover:text-white">
            Home
          </Link>
        </div>

        <header className="mt-10 max-w-2xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#6f9dff]">
            Official beat store
          </p>
          <h1 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">{STORE_NAME}</h1>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            Beats from the Came Through Audio roster and the producers on the label&apos;s store. Hear
            the preview, compare the lease, trackout and exclusive prices, and license a beat in your
            legal name. Every sale goes to the producer.
          </p>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#FFD700]/40 px-3 py-1 text-[11px] font-semibold text-[#FFD700]">
            <BadgeCheck className="h-3.5 w-3.5" /> A Came Through Audio label store
          </span>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code className="max-w-full truncate rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-xs text-white/80">
              {master}
            </code>
            <Button
              variant="outline"
              size="sm"
              className="border-white/25 bg-transparent text-white hover:bg-white/10"
              onClick={() => void copyMaster()}
            >
              <Copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Copy store link"}
            </Button>
          </div>
        </header>

        {producers.length ? (
          <section className="mt-10" aria-label="Producer shelves">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-white/50">
              <Users className="h-4 w-4" /> Producers
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {producers.map((producer) => (
                <li key={producer.slug}>
                  <Link
                    to="/store/$producerSlug"
                    params={{ producerSlug: producer.slug }}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#111] p-4 transition hover:border-[#004AAD]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold">{producer.name} Beats</p>
                      <p className="text-xs text-white/50">
                        {producer.beatCount} beat{producer.beatCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    {producer.signed ? (
                      <span className="shrink-0 rounded-full border border-[#FFD700]/40 px-2 py-0.5 text-[10px] font-bold text-[#FFD700]">
                        Signed
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {groups.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-white/15 bg-[#111] p-8 text-center">
            <h2 className="text-xl font-black">No beats on the shelf yet</h2>
            <p className="mt-2 text-sm text-white/70">
              A producer&apos;s beat appears here the moment they publish it and switch it public.
            </p>
          </div>
        ) : (
          <div className="mt-10 space-y-12">
            {groups.map((group) => {
              const slug = producerSlug(group.producerName);
              return (
                <section
                  key={group.producerName}
                  aria-label={`Beats by ${group.producerName}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-white/10 pb-3">
                    <h2 className="flex items-center gap-2 text-lg font-bold">
                      {group.producerName}
                      {isSignedProducer(group.producerName) ? (
                        <span className="rounded-full border border-[#FFD700]/40 px-2 py-0.5 text-[10px] font-bold text-[#FFD700]">
                          Signed to Came Through Audio
                        </span>
                      ) : null}
                    </h2>
                    <div className="flex items-center gap-3">
                      {slug ? (
                        <Link
                          to="/store/$producerSlug"
                          params={{ producerSlug: slug }}
                          className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6f9dff] hover:text-white"
                        >
                          Open the shelf
                        </Link>
                      ) : null}
                      <span className="text-[11px] uppercase tracking-[0.18em] text-white/40">
                        {group.beats.length} beat{group.beats.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>
                  <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {group.beats.map((beat) => (
                      <li key={beat.id}>
                        <Link
                          to="/beat/$slug"
                          params={{ slug: beat.slug }}
                          className="group block overflow-hidden rounded-2xl border border-white/10 bg-[#111] transition hover:border-[#004AAD]"
                        >
                          {beat.coverUrl ? (
                            <img
                              src={beat.coverUrl}
                              alt=""
                              loading="lazy"
                              className="aspect-[16/9] w-full object-cover"
                            />
                          ) : (
                            <div className="grid aspect-[16/9] w-full place-items-center bg-gradient-to-br from-[#004AAD]/50 via-[#111] to-[#111]">
                              <Music className="h-8 w-8 text-white/70" />
                            </div>
                          )}
                          <div className="p-4">
                            <p className="truncate text-base font-bold group-hover:text-[#6f9dff]">
                              {beat.title || "Untitled beat"}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-white/55">
                              {storeBeatMeta(beat) || "Beat"}
                            </p>
                            <dl className="mt-3 grid grid-cols-3 gap-1.5 text-center">
                              {[
                                { label: "Lease", cents: beat.nonExclusiveCents },
                                { label: "Trackout", cents: beat.trackoutCents },
                                { label: "Exclusive", cents: beat.exclusiveCents },
                              ].map((tier) => (
                                <div
                                  key={tier.label}
                                  className="rounded-lg border border-white/10 px-1.5 py-1.5"
                                >
                                  <dt className="text-[9px] font-bold uppercase tracking-[0.14em] text-white/45">
                                    {tier.label}
                                  </dt>
                                  <dd className="text-xs font-black text-white">
                                    {formatCents(tier.cents)}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                            <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-white/60 group-hover:text-[#6f9dff]">
                              <Headphones className="h-3.5 w-3.5" /> Listen &amp; license
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
