import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { BeatStoreSurface } from "@/components/BeatStore";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { LABEL_STORE_NAME, STORE_CATEGORIES, labelStoreUrl, type StoreCategory } from "@/lib/beat-store";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";

/**
 * The Label Store (founder, 2026-12-09; named Label Store 2026-12-12): `/store/cta` holds every item the label sells,
 * starting with Prod by Karma Came and taking in each producer the label signs later. It is the same catalog as Beat Hub,
 * filtered to the label, and it is linked from the homepage and from Beat Hub.
 *
 * Category tabs (All, Beats, Merch) are what let a future merch or physical drop sit beside the beats in one shelf. The
 * header stays compact — the label line and the tabs — so the first row is above the fold on a phone.
 */
export const Route = createFileRoute("/store/cta")({
  loader: () => listStoreBeats(),
  head: () => ({
    meta: [
      { title: `Label Store — Came Through Audio` },
      {
        name: "description",
        content:
          "The Label Store. Every beat from the Came Through Audio label roster. Hear a preview, compare the four license tiers, and license a beat in your legal name.",
      },
      { property: "og:title", content: "Label Store — Came Through Audio" },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LabelStorePage,
});

function LabelStorePage() {
  const { beats } = Route.useLoaderData();
  const [copied, setCopied] = useState(false);
  // The shelf opens on All, so nothing the label sells is ever hidden behind a tab nobody tapped.
  const [category, setCategory] = useState<StoreCategory>("All");
  // Everything the label sells, whatever it is; the category tab then narrows it to beats or merch.
  const labelItems = useMemo(() => beats.filter((b) => b.storeOwnerType === "cta_label"), [beats]);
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BrandLogo />
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/" className={PILL_IDLE}>
              Home
            </Link>
            <Link to="/store" className={PILL_IDLE}>
              All stores
            </Link>
            <Link to="/sync" className={PILL_IDLE}>
              Sync licensing
            </Link>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FFD700]/40 px-3 text-xs font-bold text-[#FFD700]">
            <BadgeCheck className="h-3 w-3" /> {LABEL_STORE_NAME}
          </span>
          <button type="button" className={PILL} onClick={() => void copyLink()}>
            <Copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Copy store link"}
          </button>
        </div>
        {/* The category tabs (founder, 2026-12-12): beats now, merch and physical drops beside them later, on one shelf. */}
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
          <BeatStoreSurface
            beats={shown}
            title={LABEL_STORE_NAME}
            subtitle={
              category === "Merch"
                ? "Merch and physical drops from the label."
                : "Every beat from the Came Through Audio roster."
            }
            defaultGenres={false}
            defaultSearch={false}
            emptyNote={
              category === "Merch"
                ? "The label's first merch drop is on its way."
                : "The label's first beats are on their way."
            }
            recordToStudio
          />
        </div>
      </div>
    </main>
  );
}
