import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BeatStoreSurface } from "@/components/BeatStore";
import { CrownKeepersMerch } from "@/components/CrownKeepersMerch";
import { StoreBrandHeader, StoreUtilityBar } from "@/components/StoreChrome";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { LABEL_STORE_NAME, labelStoreUrl } from "@/lib/beat-store";
import type { StoreBeat } from "@/lib/beat-store";
import { MERCH_FEED_KEY, parseFeedText, type CrownKeepersItem } from "@/lib/crown-keepers";
import { getMerchShelf } from "@/lib/crown-keepers.server";

/**
 * CTA Roster Beats, `/store/cta` (founder, 2026-12-09; two tabs and Crown Keepers 2026-12-13): two tabs and nothing else.
 * *CTA Roster Beats* is the label's signed-producer beats alone, and *Merch* is Crown Keepers official print-on-demand
 * gear on the label's own shop, merch.camethroughaudio.com. The old All / Beats / Merch row, the badge and the repeated
 * Sync licensing and All stores pills are gone; one utility row (Home, a store switcher, a copy icon) sits above the
 * segmented bar. That row, the brand line and the bar are `StoreChrome`, shared with Pick a Beat, Sound Packs and Sync
 * licensing (founder, 2026-12-13); the bar has no second beats pill, so this page lights Pick a Beat.
 *
 * The merch list is the shop's own product feed (founder, 2026-12-13), read on the server and checked every two hours, so
 * a new product, price or mockup lands by itself. A merch item is a link to the shop, never a store row, so the beat
 * catalog, the license drawer and every Stripe call stay exactly as they were.
 */
export const Route = createFileRoute("/store/cta")({
  validateSearch: (search: Record<string, unknown>): { tab?: "merch" } => (search["tab"] === "merch" ? { tab: "merch" } : {}),
  loader: async () => ({ beats: await listStoreBeats(), merch: await getMerchShelf() }),
  head: () => ({
    meta: [
      { title: `CTA Roster Beats — Came Through Audio` },
      {
        name: "description",
        content:
          "CTA Roster Beats. Get beats directly from Came Through Audio's signed producers. Hear a preview, compare the license tiers, and license a beat in your legal name. Crown Keepers official merch in the Merch tab.",
      },
      { property: "og:title", content: "CTA Roster Beats — Came Through Audio" },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LabelStorePage,
});

/** The first tab is strictly beats: label-signed rows, and no merch or pack mixed in (founder, 2026-12-13). */
function labelBeatsOf(beats: StoreBeat[]): StoreBeat[] {
  return beats.filter((b) => b.storeOwnerType === "cta_label" && (b.itemType ?? "beat") === "beat");
}

const TABS = [
  { id: "beats", label: LABEL_STORE_NAME },
  { id: "merch", label: "Merch" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function LabelStorePage() {
  const { beats, merch } = Route.useLoaderData();
  const labelBeats = labelBeatsOf(beats.beats);
  const search = useSearch({ from: "/store/cta" });
  const [tab, setTab] = useState<Tab>(search.tab === "merch" ? "merch" : "beats");

  return (
    <main className="min-h-screen bg-[#0B0B0B] px-3 py-4 text-white sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-6xl">
        {/* The one utility row, brand line and segmented bar every store view shares (founder, 2026-12-13). */}
        <StoreUtilityBar view={tab} link={labelStoreUrl()} />
        <StoreBrandHeader view={tab} />

        <div className="mt-3">
          {tab === "beats" ? (
            <BeatStoreSurface
              beats={labelBeats}
              title={LABEL_STORE_NAME}
              subtitle="Get beats directly from Came Through Audio's signed producers."
              hideHeader
              defaultGenres={false}
              defaultSearch={false}
              emptyNote="The roster's first beats are on their way."
              recordToStudio
            />
          ) : (
            <MerchTab items={merch.items} feedSeen={merch.live} />
          )}
        </div>
      </div>
    </main>
  );
}

/**
 * The Merch tab (founder, 2026-12-13): the Crown Keepers banner and the shop's items, from the product feed the server
 * read before the page printed. The browser also keeps the last good feed, so a page that opened while the shop was down
 * still shows the same shelf, and a copy saved before the feed existed never covers a newer one.
 */
function MerchTab({ items: fresh, feedSeen }: { items: CrownKeepersItem[]; feedSeen: boolean }) {
  const [items, setItems] = useState<CrownKeepersItem[]>(fresh);

  useEffect(() => {
    if (feedSeen) {
      setItems(fresh);
      try {
        window.localStorage.setItem(MERCH_FEED_KEY, JSON.stringify(fresh));
      } catch {
        // A full or blocked browser storage only costs the saved copy, never the page.
      }
      return;
    }
    try {
      const saved = parseFeedText(window.localStorage.getItem(MERCH_FEED_KEY) ?? "");
      if (saved.length) setItems(saved);
    } catch {
      // A damaged saved copy reads as no copy, so the fixed shelf stays.
    }
  }, [fresh, feedSeen]);

  return <CrownKeepersMerch items={items} />;
}
