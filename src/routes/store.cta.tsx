import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { BeatStoreSurface } from "@/components/BeatStore";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { LABEL_STORE_NAME, labelStoreUrl } from "@/lib/beat-store";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";

/**
 * CTA Roster Beats (founder, 2026-12-09; named Label Store 2026-12-12, then CTA Roster Beats): `/store/cta` holds the
 * beats of the producers the label signs, starting with Prod by Karma Came. It is the same catalog as Beat Hub, filtered
 * to the roster and to beats alone — no merch or packs. It is linked from the homepage, from Beat Hub and from the header's
 * CTA Studio menu.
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
  // CTA Roster Beats is beats only (founder, 2026-12-12): the label-signed rows that sell a beat. Merch and packs stay
  // out of this shelf altogether.
  const labelBeats = useMemo(
    () => beats.filter((b) => b.storeOwnerType === "cta_label" && (b.itemType ?? "beat") === "beat"),
    [beats],
  );
  const shown = labelBeats;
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
        <div className="mt-3">
          <BeatStoreSurface
            beats={shown}
            title={LABEL_STORE_NAME}
            subtitle="Get beats directly from Came Through Audio's signed producers."
            defaultGenres={false}
            defaultSearch={false}
            emptyNote="The roster's first beats are on their way."
            recordToStudio
          />
        </div>
      </div>
    </main>
  );
}
