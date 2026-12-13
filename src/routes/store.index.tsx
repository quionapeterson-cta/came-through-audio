import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BadgeCheck, Users } from "lucide-react";
import { BeatStoreSurface } from "@/components/BeatStore";
import { SoundPacksSection } from "@/components/SoundPacks";
import { StoreBrandHeader, StoreUtilityBar } from "@/components/StoreChrome";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { STORE_NAME, storeUrl } from "@/lib/beat-store";
import { PILL_IDLE } from "@/lib/cta-store-ui";

/**
 * Pick a Beat, the store's front door (founder, 2026-12-07; four tiers and compact rows 2026-12-09): the CTA Official
 * CTA Roster Beats first, then every producer's own shelf. The rows are the same compact rows every surface draws, and the
 * sticky player at the bottom plays them.
 *
 * The top of the page is `StoreChrome` (founder, 2026-12-13): the same utility row, brand line and segmented bar the
 * Merch view draws — Pick a Beat, Sound Packs, Merch. The copy button, the label shelf pill and the repeated Sync licensing
 * links are gone from the body, because those actions live in the switcher and the icon now.
 *
 * `/store?tab=packs` is Sound Packs (founder, 2026-12-13): the five paid packs in `sound-packs.ts`, each with its own
 * cover, four demos and a Stripe checkout. A pack is a shelf item of its own and never a beat row, so the beat catalog is
 * untouched.
 *
 * This is the index route (`/store`). The label store is `/store/cta` and a producer's shelf is `/store/<slug>`; neither
 * is this route's child, so a producer's own link never shows this page instead (founder, 2026-12-09).
 */
export const Route = createFileRoute("/store/")({
  validateSearch: (search: Record<string, unknown>): { tab?: "packs"; packs?: string } => {
    if (search["tab"] !== "packs") return {};
    // `?packs=<id,id>` is the order Stripe sends the buyer back with, so the page hands over what was paid for.
    const raw = typeof search["packs"] === "string" ? search["packs"] : typeof search["pack"] === "string" ? search["pack"] : "";
    const packs = raw
      .split(",")
      .map((id) => id.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 10)
      .join(",");
    return packs ? { tab: "packs", packs } : { tab: "packs" };
  },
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
            <SoundPacksSection {...(search.packs ? { search: search.packs } : {})} />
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
