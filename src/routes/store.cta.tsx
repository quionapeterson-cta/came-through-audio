import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { BeatStoreSurface } from "@/components/BeatStore";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { STORE_NAME, labelStoreUrl } from "@/lib/beat-store";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";

/**
 * The CTA Official Label Store (founder, 2026-12-09): `/store/cta` holds every label-signed beat, starting with Prod by
 * Karma Came and taking in each producer the label signs later. It is the same catalog as Beat Hub, filtered to the
 * label, and it is linked from the homepage and from Beat Hub.
 *
 * The header stays compact — the producer line and the genre pills — so the first beat is above the fold on a phone.
 */
export const Route = createFileRoute("/store/cta")({
  loader: () => listStoreBeats(),
  head: () => ({
    meta: [
      { title: `CTA Official Label Store — ${STORE_NAME}` },
      {
        name: "description",
        content:
          "Every beat from the Came Through Audio label roster. Hear a preview, compare the four license tiers, and license a beat in your legal name.",
      },
      { property: "og:title", content: `CTA Official Label Store — ${STORE_NAME}` },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LabelStorePage,
});

function LabelStorePage() {
  const { beats } = Route.useLoaderData();
  const [copied, setCopied] = useState(false);
  const labelBeats = beats.filter((b) => b.storeOwnerType === "cta_label");
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(labelStoreUrl());
      setCopied(true);
      toast.success("Label store link copied.");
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
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FFD700]/40 px-3 text-xs font-bold text-[#FFD700]">
            <BadgeCheck className="h-3 w-3" /> CTA Official Label Store
          </span>
          <button type="button" className={PILL} onClick={() => void copyLink()}>
            <Copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Copy store link"}
          </button>
        </div>
        <div className="mt-3">
          <BeatStoreSurface
            beats={labelBeats}
            title="CTA Official Label Store"
            subtitle="Every beat from the Came Through Audio roster."
            labelOnly
            emptyNote="The label's first beats are on their way."
            recordToStudio
          />
        </div>
      </div>
    </main>
  );
}
