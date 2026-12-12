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
 * CTA Roster Beats (founder, 2026-12-09; named Label Store 2026-12-12, then CTA Roster Beats): `/store/cta` is the
 * label's full shelf — every beat from the producers the label signs, and the merch and packs it sells beside them. The
 * category tabs (All, Beats, Merch) keep them on one page. Beats-only is CTA Studio's Pick a Beat, not this shelf
 * (founder, 2026-12-12). It is linked from the homepage, from Beat Hub and from the header's CTA Studio menu.
 */
export const Route = createFileRoute("/store/cta")({
  loader: () => listStoreBeats(),
  head: () => ({
    meta: [
      { title: `CTA Roster Beats — Came Through Audio` },
      {
        name: "description",
        content:
          "CTA Roster Beats. Get beats directly from Came Through Audio's signed producers. Hear a preview, compare the license tiers, and license a beat in your legal name.",
      },
      { property: "og:title", content: "CTA Roster Beats — Came Through Audio" },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LabelStorePage,
});

function LabelStorePage() {
  const { beats } = Route.useLoaderData();
  const [copied, setCopied] = useState(false);
  // Every row the label sells, whatever it is; the category tab narrows it to beats or merch (founder, 2026-12-12).
  // Beats-only lives in CTA Studio's Pick a Beat, not on this shelf.
  const [category, setCategory] = useState<StoreCategory>("All");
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
      toast.success("CTA Roster Beats link copied.");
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
        {/* The category tabs (founder, 2026-12-12): the beats now, and the merch and physical drops beside them. */}
        <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="CTA Roster Beats categories">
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
                : "Get beats directly from Came Through Audio's signed producers."
            }
            defaultGenres={false}
            defaultSearch={false}
            emptyNote={
              category === "Merch"
                ? "The label's first merch drop is on its way."
                : "The roster's first beats are on their way."
            }
            recordToStudio
          />
        </div>
      </div>
    </main>
  );
}
