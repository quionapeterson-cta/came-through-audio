import { createFileRoute, Link, Outlet, useChildMatches } from "@tanstack/react-router";
import { useState } from "react";
import { Copy, Headphones, Music } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { groupByProducer, storeBeatMeta, storeUrl } from "@/lib/beat-store";
import { formatCents } from "@/lib/journal";

export const Route = createFileRoute("/store")({
  /** Read on the server, so the master link previews and the page arrives with its shelf already on it. */
  loader: () => listStoreBeats(),
  head: () => ({
    meta: [
      { title: "Beat store — Came Through Audio" },
      {
        name: "description",
        content:
          "Every beat on Came Through Audio in one place. Hear a preview, see the lease, trackout and exclusive prices, and license it in your legal name.",
      },
      { property: "og:title", content: "Beat store — Came Through Audio" },
      {
        property: "og:description",
        content:
          "Every public beat in one store. Hear previews, compare lease prices and license a beat.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StorePage,
});

/**
 * The master storefront (founder, 2026-12-07): every producer's published and public beats on one page, reached through
 * one link (`/store`). A card is a shelf label, not a store of its own — it opens the beat's own `/beat/<slug>` page to
 * listen and license, so a link already shared for that beat keeps working.
 */
function StorePage() {
  // `/store/cta` and `/store/<slug>` are children of this route, so it must hand the page to them (founder, 2026-12-12).
  // Without this the parent's own giant-card page drew over CTA Roster Beats and every producer shelf.
  const childMatches = useChildMatches();
  if (childMatches.length) return <Outlet />;
  // The read answers `{ beats, producers }`; this page groups the beats itself, so it takes the list.
  const { beats } = Route.useLoaderData();
  const groups = groupByProducer(beats);
  const [copied, setCopied] = useState(false);
  const master = storeUrl();

  async function copyMaster() {
    try {
      await navigator.clipboard.writeText(master);
      setCopied(true);
      toast.success("Store link copied.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link. Select it and copy by hand.");
    }
  }

  return (
    <main className="min-h-screen bg-[#0b0b0b] px-4 py-10 text-[#E5E4E2] sm:py-14">
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo />
          <Link to="/" className="text-sm font-semibold text-[#E5E4E2]/70 hover:text-[#FFD700]">
            Home
          </Link>
        </div>

        <header className="mt-10 max-w-2xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#FFD700]">
            The beat store
          </p>
          <h1 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">
            Every beat, one shelf.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#E5E4E2]/70">
            Hear the preview, compare the lease, trackout and exclusive prices, and license a beat
            in your legal name. Each card opens the beat&apos;s own page.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code className="max-w-full truncate rounded-lg border border-[#FFD700]/25 bg-[#111] px-3 py-2 text-xs text-[#E5E4E2]/80">
              {master}
            </code>
            <Button
              variant="outline"
              size="sm"
              className="border-[#FFD700]/40 bg-transparent text-[#FFD700] hover:bg-[#FFD700]/10"
              onClick={() => void copyMaster()}
            >
              <Copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Copy store link"}
            </Button>
          </div>
        </header>

        {groups.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-[#FFD700]/30 bg-[#111] p-8 text-center">
            <h2 className="text-xl font-black">No beats on the shelf yet</h2>
            <p className="mt-2 text-sm text-[#E5E4E2]/70">
              A producer&apos;s beat appears here the moment they publish it and switch it public.
            </p>
          </div>
        ) : (
          <div className="mt-10 space-y-12">
            {groups.map((group) => (
              <section key={group.producerName} aria-label={`Beats by ${group.producerName}`}>
                <div className="flex items-baseline justify-between gap-3 border-b border-white/10 pb-3">
                  <h2 className="text-lg font-bold">{group.producerName}</h2>
                  <span className="text-[11px] uppercase tracking-[0.18em] text-[#E5E4E2]/40">
                    {group.beats.length} beat{group.beats.length === 1 ? "" : "s"}
                  </span>
                </div>
                <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {group.beats.map((beat) => (
                    <li key={beat.id}>
                      <Link
                        to="/beat/$slug"
                        params={{ slug: beat.slug }}
                        className="group block overflow-hidden rounded-2xl border border-white/10 bg-[#111] transition hover:border-[#FFD700]/50"
                      >
                        {beat.coverUrl ? (
                          <img
                            src={beat.coverUrl}
                            alt=""
                            loading="lazy"
                            className="aspect-[16/9] w-full object-cover"
                          />
                        ) : (
                          <div className="grid aspect-[16/9] w-full place-items-center bg-gradient-to-br from-[#004AAD]/40 via-[#111] to-[#FFD700]/20">
                            <Music className="h-8 w-8 text-[#FFD700]" />
                          </div>
                        )}
                        <div className="p-4">
                          <p className="truncate text-base font-bold group-hover:text-[#FFD700]">
                            {beat.title || "Untitled beat"}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#E5E4E2]/55">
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
                                <dt className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#E5E4E2]/45">
                                  {tier.label}
                                </dt>
                                <dd className="text-xs font-black text-[#FFD700]">
                                  {formatCents(tier.cents)}
                                </dd>
                              </div>
                            ))}
                          </dl>
                          <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-[#E5E4E2]/60 group-hover:text-[#FFD700]">
                            <Headphones className="h-3.5 w-3.5" /> Listen &amp; license
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
