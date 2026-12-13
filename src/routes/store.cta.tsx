import { createFileRoute, useSearch } from "@tanstack/react-router";
import { BadgeCheck, Copy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { BeatStoreSurface } from "@/components/BeatStore";
import { CrownKeepersMerch } from "@/components/CrownKeepersMerch";
import { StoreBrandHeader, StoreUtilityBar } from "@/components/StoreChrome";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { LABEL_STORE_NAME, STORE_CATEGORIES, labelStoreUrl, type StoreCategory } from "@/lib/beat-store";
import { getMerchShelf } from "@/lib/crown-keepers.server";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";

/**
 * Label Store, `/store/cta` (founder, 2026-12-09; named Label Store 2026-12-12; merch cards 2026-12-13): the label's whole
 * shelf in one place — every beat from the producers it signs, plus the sound packs and the Crown Keepers merch it sells
 * beside them. The category tabs (All, Beats, Merch) narrow it on one page; Beats-only is CTA Studio's Pick a Beat.
 *
 * The Merch tab draws the Crown Keepers cards from the Came Through Audio shop (founder, 2026-12-13), read on the server
 * and checked every two hours, so a new product, price or mockup lands by itself. A card opens the product's own page on
 * merch.camethroughaudio.com; it is never a store row, so the beat catalog, the license drawer and every Stripe call stay
 * exactly as they were.
 */
export const Route = createFileRoute("/store/cta")({
  validateSearch: (search: Record<string, unknown>): { tab?: "merch" } => (search["tab"] === "merch" ? { tab: "merch" } : {}),
  loader: async () => ({ beats: await listStoreBeats(), merch: await getMerchShelf() }),
  head: () => ({
    meta: [
      { title: `Label Store — Came Through Audio` },
      {
        name: "description",
        content:
          "Label Store. Get beats, sound packs and merch directly from Came Through Audio's signed producers. Hear a preview, compare the license tiers, and license a beat in your legal name.",
      },
      { property: "og:title", content: "Label Store — Came Through Audio" },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LabelStorePage,
});

function LabelStorePage() {
  const { beats, merch } = Route.useLoaderData();
  const search = useSearch({ from: "/store/cta" });
  const [copied, setCopied] = useState(false);
  // Every row the label sells, whatever it is; the category tab narrows it to beats, merch or packs (founder, 2026-12-12).
  // Beats-only lives in CTA Studio's Pick a Beat, not on this shelf.
  // A link to `/store/cta?tab=merch` (the Merch pill and the store switcher) opens the Merch tab, and a link that names
  // the merch section as well scrolls to it, so the address bar and the open tab never disagree.
  const [category, setCategory] = useState<StoreCategory>(search.tab === "merch" ? "Merch" : "All");
  useEffect(() => {
    if (search.tab === "merch") setCategory("Merch");
  }, [search.tab]);
  useEffect(() => {
    if (window.location.hash !== "#merch") return;
    document.getElementById("merch")?.scrollIntoView({ block: "start" });
  }, []);
  const labelItems = useMemo(() => beats.beats.filter((b) => b.storeOwnerType === "cta_label"), [beats]);
  // Beats are beats; every other non-beat row (merch, and a pack) sits under Merch rather than vanishing.
  const shown = useMemo(
    () =>
      labelItems.filter((b) =>
        category === "All" ? true : category === "Beats" ? (b.itemType ?? "beat") === "beat" : b.itemType !== "beat",
      ),
    [labelItems, category],
  );
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(labelStoreUrl());
      setCopied(true);
      toast.success("Label Store link copied.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link. Select it and copy by hand.");
    }
  }
  return (
    <main className="min-h-screen bg-[#0B0B0B] px-3 py-4 text-white sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-6xl">
        {/* The one utility row, brand line and segmented bar every store view shares (founder, 2026-12-13). */}
        <StoreUtilityBar view="label" link={labelStoreUrl()} />
        <StoreBrandHeader view="label" />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FFD700]/40 px-3 text-xs font-bold text-[#FFD700]">
            <BadgeCheck className="h-3 w-3" /> {LABEL_STORE_NAME}
          </span>
          <button type="button" className={PILL} onClick={() => void copyLink()}>
            <Copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Copy store link"}
          </button>
        </div>
        {/* The category tabs (founder, 2026-12-12): the beats now, and the merch and sound packs beside them. */}
        <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Label Store categories">
          {STORE_CATEGORIES.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={category === tab}
              onClick={() => setCategory(tab)}
              className={category === tab ? PILL : PILL_IDLE}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="mt-3">
          {category === "Merch" ? (
            <>
              {/* The shop's own products, from the read the server made before the page printed. */}
              <div id="merch" className="mb-4 scroll-mt-24">
                <CrownKeepersMerch items={merch.items} />
              </div>
              {/* A merch row a producer listed in the catalog still draws under Merch, so none is lost. */}
              {shown.length ? (
                <BeatStoreSurface
                  beats={shown}
                  title="More from the label"
                  subtitle="Merch and physical drops listed in the store."
                  hideHeader
                  defaultGenres={false}
                  defaultSearch={false}
                  emptyNote="The label's first merch drop is on its way."
                  recordToStudio
                />
              ) : null}
            </>
          ) : (
            <BeatStoreSurface
              beats={shown}
              title={LABEL_STORE_NAME}
              subtitle="Get beats directly from Came Through Audio's signed producers."
              defaultGenres={false}
              defaultSearch={false}
              emptyNote="The roster's first beats are on their way."
              recordToStudio
            />
          )}
        </div>
      </div>
    </main>
  );
}

