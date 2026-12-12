import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { BadgeCheck, Copy, Music } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { BeatStoreSurface } from "@/components/BeatStore";
import { getProducerStorefront } from "@/lib/beat-store.functions";
import { StoreNotFound } from "@/components/StoreNotFound";
import { producerStoreTitle, producerStoreUrl } from "@/lib/beat-store";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";

/**
 * One producer's own shelf (founder, 2026-12-08), named after their stage name — "[Stage Name] Beats". It shows their
 * photo, bio and every beat they have both published and made public, as the same compact rows every store draws, and
 * its share link is `SITE_URL/store/<producer-stage-slug>`. A `?beat=<slug>` link opens that beat's License drawer.
 */
export const Route = createFileRoute("/store/$producerSlug")({
  loader: async ({ params }) => ({
    storefront: await getProducerStorefront({ data: { producerSlug: params.producerSlug } }),
  }),
  head: ({ loaderData }) => {
    const producer = loaderData?.storefront?.producer ?? null;
    if (!producer) {
      return {
        meta: [
          { title: "Pick a Beat — Came Through Audio" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const title = `${producerStoreTitle(producer.name)} — Came Through Audio`;
    const description = producer.bio
      ? producer.bio.slice(0, 180)
      : `Beats by ${producer.name}. Hear a preview and license a beat from ${producer.name} in your legal name.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { name: "robots", content: "noindex" },
      ],
    };
  },
  component: ProducerStorePage,
});

function ProducerStorePage() {
  const { storefront } = Route.useLoaderData();
  const [copied, setCopied] = useState(false);

  if (!storefront) return <StoreNotFound />;

  const { producer, beats } = storefront;
  const shareUrl = producerStoreUrl(producer.slug);

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Shelf link copied.");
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
            <Link to="/store" className={PILL_IDLE}>
              All stores
            </Link>
            <Link to="/store/cta" className={PILL_IDLE}>
              CTA Roster Beats
            </Link>
          </div>
        </div>

        {/* A compact producer header, so the first beat is above the fold on a phone. */}
        <header className="mt-3 flex items-center gap-3">
          {producer.avatarUrl ? (
            <img
              src={producer.avatarUrl}
              alt={producer.name}
              className="h-12 w-12 shrink-0 rounded-full border border-white/15 object-cover"
            />
          ) : (
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.04]">
              <Music className="h-5 w-5 text-[#4D8CFF]" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-black leading-tight sm:text-xl">
              {producerStoreTitle(producer.name)}
            </h1>
            <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-white/55">
              {producer.bio ? <span className="truncate">{producer.bio}</span> : null}
              {producer.signed ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FFD700]/40 px-2 py-0.5 text-[10px] font-bold text-[#FFD700]">
                  <BadgeCheck className="h-3 w-3" /> Signed to Came Through Audio
                </span>
              ) : null}
            </p>
          </div>
          <button type="button" className={PILL} onClick={() => void copyShareLink()}>
            <Copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Share"}
          </button>
        </header>

        <div className="mt-3">
          <BeatStoreSurface
            beats={beats.filter((b) => (b.itemType ?? "beat") === "beat")}
            title={`${producer.name} Beats`}
            subtitle={`${beats.length} beat${beats.length === 1 ? "" : "s"} on this shelf.`}
            recordToStudio
            emptyNote="A signed producer's beat appears here the moment they publish it and switch it public."
          />
        </div>
      </div>
    </main>
  );
}
