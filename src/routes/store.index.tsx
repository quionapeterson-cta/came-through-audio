import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BadgeCheck, Users } from "lucide-react";
import { BeatStoreSurface } from "@/components/BeatStore";
import { StoreBrandHeader, StoreUtilityBar } from "@/components/StoreChrome";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { STORE_NAME, storeUrl } from "@/lib/beat-store";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";

/**
 * Pick a Beat, the store's front door (founder, 2026-12-07; four tiers and compact rows 2026-12-09): the CTA Official
 * CTA Roster Beats first, then every producer's own shelf. The rows are the same compact rows every surface draws, and the
 * sticky player at the bottom plays them.
 *
 * The top of the page is `StoreChrome` (founder, 2026-12-13): the same utility row, brand line and segmented bar the
 * Merch view draws. The copy button, the CTA Roster Beats pill and the repeated Sync licensing links are gone from the
 * body, because those actions live in the switcher and the icon now.
 *
 * `/store?tab=packs` is Sound Packs. The catalog has no pack row yet, so the shelf says so plainly instead of showing
 * beats under a packs name.
 *
 * This is the index route (`/store`). The label store is `/store/cta` and a producer's shelf is `/store/<slug>`; neither
 * is this route's child, so a producer's own link never shows this page instead (founder, 2026-12-09).
 */
export const Route = createFileRoute("/store/")({
  validateSearch: (search: Record<string, unknown>): { tab?: "packs" } =>
    search["tab"] === "packs" ? { tab: "packs" } : {},
  /** Read on the server, so the master link previews and the page arrives with its shelf already on it. */
  loader: () => listStoreBeats(),
  head: () => ({
    meta: [
      { title: `${STORE_NAME} — Came Through Audio` },
      {
        name: "description",
        content:
          "Pick a Beat, the official Came Through Audio shop. Hear a preview, see the four license tiers, and license a beat from a Came Through Audio producer.",
      },
      { property: "og:title", content: `${STORE_NAME} — Came Through Audio` },
      {
        property: "og:description",
        content:
          "Every public beat from Came Through Audio producers, with previews and license prices.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StorePage,
});

function StorePage() {
  const { beats, producers } = Route.useLoaderData();
  const search = Route.useSearch();
  const packs = search.tab === "packs";
  const beatRows = useMemo(() => beats.filter((b) => (b.itemType ?? "beat") === "beat"), [beats]);

  return (
    <main className="min-h-screen bg-[#0B0B0B] px-3 py-4 text-white sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-6xl">
        <StoreUtilityBar view={packs ? "packs" : "beats"} link={storeUrl()} />
        <StoreBrandHeader view={packs ? "packs" : "beats"} />

        {packs ? (
          <section className="mt-3" aria-label="Sound Packs">
            <h1 className="text-xl font-black leading-tight sm:text-2xl">Sound Packs</h1>
            <p className="mt-1 text-sm text-white/60">
              Drum kits, loops and one-shots from the Came Through Audio roster.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link to="/store/cta" className={PILL_IDLE}>
                <BadgeCheck className="h-3.5 w-3.5" /> CTA Roster Beats
              </Link>
              <span className="text-xs text-white/50">Beats are on Pick a Beat.</span>
            </div>
            <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-6 text-center text-sm text-white/60">
              No sound packs are on the shelf yet. They appear here the moment the label lists one.
            </p>
          </section>
        ) : (
          <>
            {producers.length ? (
              <section className="mt-3" aria-label="Producer shelves">
                <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">
                  <Users className="h-3.5 w-3.5" /> Producers
                </h2>
                <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
                  {producers.map((producer) => (
                    <li key={producer.slug} className="shrink-0">
                      <Link
                        to="/store/$producerSlug"
                        params={{ producerSlug: producer.slug }}
                        className={`${PILL_IDLE} gap-1.5`}
                      >
                        {producer.name} Beats
                        <span className="text-white/40">{producer.beatCount}</span>
                        {producer.signed ? <BadgeCheck className="h-3 w-3 text-[#FFD700]" /> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <div className="mt-3">
              <BeatStoreSurface
                beats={beatRows}
                title={STORE_NAME}
                subtitle={`${beats.length} beat${beats.length === 1 ? "" : "s"} from the Came Through Audio roster and the producers on the label's store.`}
                emptyNote="A producer's beat appears here the moment they publish it and switch it public."
                recordToStudio
              />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
