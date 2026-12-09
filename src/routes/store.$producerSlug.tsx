import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { BadgeCheck, Copy, Headphones, Music } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { getProducerStorefront } from "@/lib/beat-store.functions";
import { StoreNotFound } from "@/components/StoreNotFound";
import {
  producerStoreTitle,
  producerStoreUrl,
  storeBeatMeta,
} from "@/lib/beat-store";
import { formatCents } from "@/lib/journal";

/**
 * One producer's own shelf (founder, 2026-12-08), named after their stage name — "[Stage Name] Beats". It shows their
 * photo, bio and every beat they have both published and made public, and its share link is
 * `SITE_URL/store/<producer-stage-slug>`.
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
    <main className="min-h-screen bg-[#0b0b0b] px-4 py-10 text-white sm:py-14">
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo />
          <Link
            to="/store"
            className="text-sm font-semibold text-white/70 hover:text-white"
          >
            The official store
          </Link>
        </div>

        <header className="mt-10 flex flex-col gap-5 sm:flex-row sm:items-center">
          {producer.avatarUrl ? (
            <img
              src={producer.avatarUrl}
              alt={`${producer.name}`}
              className="h-24 w-24 shrink-0 rounded-full border border-white/15 object-cover sm:h-28 sm:w-28"
            />
          ) : (
            <div className="grid h-24 w-24 shrink-0 place-items-center rounded-full border border-white/15 bg-[#111] sm:h-28 sm:w-28">
              <Music className="h-8 w-8 text-[#6f9dff]" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#6f9dff]">
              Producer shelf
            </p>
            <h1 className="mt-1 text-3xl font-black leading-tight sm:text-4xl">
              {producerStoreTitle(producer.name)}
            </h1>
            {producer.bio ? (
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/70">{producer.bio}</p>
            ) : null}
            {producer.signed ? (
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#FFD700]/40 px-3 py-1 text-[11px] font-semibold text-[#FFD700]">
                <BadgeCheck className="h-3.5 w-3.5" /> Signed to Came Through Audio
              </span>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <code className="max-w-full truncate rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-xs text-white/80">
                {shareUrl}
              </code>
              <Button
                variant="outline"
                size="sm"
                className="border-white/25 bg-transparent text-white hover:bg-white/10"
                onClick={() => void copyShareLink()}
              >
                <Copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Copy shelf link"}
              </Button>
            </div>
          </div>
        </header>

        {beats.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-white/15 bg-[#111] p-8 text-center">
            <h2 className="text-xl font-black">No beats on this shelf yet</h2>
            <p className="mt-2 text-sm text-white/70">
              A beat appears here the moment the producer publishes it and switches it public.
            </p>
            <Link to="/store" className="mt-5 inline-block">
              <Button className="bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
                Browse the official store
              </Button>
            </Link>
          </div>
        ) : (
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {beats.map((beat) => (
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
        )}
      </div>
    </main>
  );
}
