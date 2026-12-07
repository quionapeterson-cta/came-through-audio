import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Headphones, Loader2, Music, Tag } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { BeatLeaseTermsDialog } from "@/components/BeatLeaseTerms";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import {
  BEAT_PREVIEW_MISSING_DESCRIPTION,
  BEAT_PREVIEW_MISSING_TITLE,
  beatCoverUrl,
  beatShareDescription,
  beatShareTitle,
  beatShareUrlFor,
} from "@/lib/beat-preview";
import { formatCents, type BeatTier } from "@/lib/journal";
import { BEAT_LEASE_TERMS, beatTierOffers } from "@/lib/beat-lease-terms";
import { getPublicBeat } from "@/lib/journal.functions";

type Beat = NonNullable<Awaited<ReturnType<typeof getPublicBeat>>>;

export const Route = createFileRoute("/beat/$slug")({
  /**
   * The beat is read before the page renders, so the browser tab, a DM's preview card and the page itself all carry
   * the same title, description and cover — a crawler reads the served HTML and never runs the page's JavaScript
   * (founder, 2026-12-07).
   */
  loader: async ({ params }) => {
    const beat = (await getPublicBeat({ data: { slug: params.slug } })) as Beat | null;
    if (!beat) return { beat: null, share: null };
    const shareSlug = beat.slug || params.slug;
    return {
      beat,
      share: {
        title: beatShareTitle(beat),
        description: beatShareDescription(beat),
        image: beatCoverUrl(shareSlug, !!beat.coverUrl),
        url: beatShareUrlFor(shareSlug),
      },
    };
  },
  head: ({ loaderData }) => {
    const share = loaderData?.share ?? null;
    if (!share) {
      return {
        meta: [
          { title: BEAT_PREVIEW_MISSING_TITLE },
          { name: "description", content: BEAT_PREVIEW_MISSING_DESCRIPTION },
          { property: "og:title", content: BEAT_PREVIEW_MISSING_TITLE },
          { property: "og:description", content: BEAT_PREVIEW_MISSING_DESCRIPTION },
          { name: "twitter:card", content: "summary" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const imageTags = share.image
      ? [
          { property: "og:image", content: share.image },
          { property: "og:image:alt", content: `${share.title} cover art` },
          { name: "twitter:image", content: share.image },
        ]
      : [];
    return {
      meta: [
        { title: `${share.title} — Came Through Audio` },
        { name: "description", content: share.description },
        { property: "og:site_name", content: "Came Through Audio" },
        { property: "og:title", content: share.title },
        { property: "og:description", content: share.description },
        { property: "og:url", content: share.url },
        // A card with no picture asks for the small layout, so the text is not shown beside an empty box.
        { name: "twitter:card", content: share.image ? "summary_large_image" : "summary" },
        { name: "twitter:title", content: share.title },
        { name: "twitter:description", content: share.description },
        ...imageTags,
      ],
    };
  },
  component: PublicBeatPage,
});

/**
 * One beat's own page (founder, 2026-12-07): a signed-out visitor hears the preview and sees its prices, and signs in
 * to license it. Nothing else about the producer or the store is exposed here.
 */
function PublicBeatPage() {
  const { slug } = Route.useParams();
  const { beat } = Route.useLoaderData();
  const { user, loading } = useAuth();
  // Which lease's terms are open, so a buyer can read what they are paying for before signing in (founder, 2026-12-07).
  const [termsTier, setTermsTier] = useState<BeatTier | null>(null);

  const next = `/beat/${encodeURIComponent(slug)}`;
  const offers = beat ? beatTierOffers(beat) : [];
  const openTerms = offers.find((offer) => offer.tier === termsTier) ?? null;
  const meta = beat
    ? [beat.musicalKey, beat.bpm ? `${beat.bpm} BPM` : "", beat.genre].filter(Boolean).join(" · ")
    : "";

  return (
    <main className="min-h-screen bg-[#0b0b0b] px-4 py-10 text-[#E5E4E2] sm:py-14">
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex justify-center">
          <BrandLogo />
        </div>

        {!beat ? (
          <div className="mt-10 rounded-3xl border border-[#FFD700]/30 bg-[#111] p-6 text-center sm:p-9">
            <h1 className="text-2xl font-black">This beat isn't public</h1>
            <p className="mt-2 text-sm text-[#E5E4E2]/70">
              The producer hasn't shared it, or the link is older than the listing.
            </p>
            <Link to="/" className="mt-6 inline-block">
              <Button variant="outline">Back to Came Through Audio</Button>
            </Link>
          </div>
        ) : (
          <div className="mt-8 overflow-hidden rounded-3xl border border-[#FFD700]/25 bg-[#111] shadow-2xl">
            {beat.coverUrl ? (
              <img
                src={beat.coverUrl}
                alt=""
                className="aspect-[16/9] w-full object-cover"
                loading="lazy"
              />
            ) : (
              <div className="grid aspect-[16/9] w-full place-items-center bg-gradient-to-br from-[#004AAD]/40 via-[#111] to-[#FFD700]/20">
                <Music className="h-10 w-10 text-[#FFD700]" />
              </div>
            )}
            <div className="p-5 sm:p-8">
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#FFD700]">
                Beat for license
              </p>
              <h1 className="mt-2 text-2xl font-black leading-tight sm:text-3xl">{beat.title}</h1>
              <p className="mt-1 text-sm text-[#E5E4E2]/70">
                {beat.producerName}
                {meta ? ` · ${meta}` : ""}
              </p>

              <div className="mt-5 rounded-2xl border border-white/10 p-3">
                {beat.previewUrl ? (
                  <audio
                    controls
                    src={beat.previewUrl}
                    className="h-10 w-full"
                    preload="metadata"
                  />
                ) : (
                  <p className="text-sm text-[#E5E4E2]/60">No preview uploaded.</p>
                )}
                {beat.taggedPreview ? (
                  <p className="mt-2 flex items-center gap-1 text-[11px] text-[#E5E4E2]/50">
                    <Tag className="h-3 w-3" /> Tagged preview · the license carries the untagged
                    master
                  </p>
                ) : null}
              </div>

              {/* Every lease is a button that opens its terms. An available one is gold and says so; a tier the
                  producer did not price (or priced under the checkout's $1 floor) is greyed out, never "$0.00". */}
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {offers.map((offer) => {
                  const terms = BEAT_LEASE_TERMS[offer.tier];
                  return (
                    <button
                      key={offer.tier}
                      type="button"
                      disabled={!offer.available}
                      aria-haspopup="dialog"
                      aria-label={
                        offer.available
                          ? `${terms.name} — ${formatCents(offer.cents!)} — see the lease terms`
                          : `${terms.name} — unavailable`
                      }
                      onClick={() => offer.available && setTermsTier(offer.tier)}
                      className={
                        offer.available
                          ? "rounded-xl border border-[#FFD700]/50 bg-[#FFD700]/[0.07] px-3 py-2 text-center transition hover:border-[#FFD700] hover:bg-[#FFD700]/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
                          : "cursor-not-allowed rounded-xl border border-dashed border-white/10 px-3 py-2 text-center opacity-45"
                      }
                    >
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E5E4E2]/50">
                        {terms.name.replace(" lease", "")}
                      </p>
                      <p className="text-lg font-black text-[#FFD700]">
                        {offer.available ? formatCents(offer.cents!) : "—"}
                      </p>
                      <p
                        className={
                          offer.available
                            ? "mt-0.5 text-[10px] font-semibold text-[#FFD700]"
                            : "mt-0.5 text-[10px] font-semibold text-[#E5E4E2]/50"
                        }
                      >
                        {offer.available ? "Available · terms" : "Not offered"}
                      </p>
                    </button>
                  );
                })}
              </div>

              {loading ? (
                <div className="mt-5 flex justify-center">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : user ? (
                <Link
                  to="/workspace"
                  search={{ tab: "journal", journal: "beats", beat: beat.id }}
                  className="mt-5 block"
                >
                  <Button className="w-full bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
                    <Headphones className="h-4 w-4" /> Open the beat in your journal
                  </Button>
                </Link>
              ) : (
                <Link to="/login" search={{ next }} className="mt-5 block">
                  <Button className="w-full bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
                    Create a free account to license this beat
                  </Button>
                </Link>
              )}
              <p className="mt-3 text-center text-[11px] text-[#E5E4E2]/50">
                The license is issued in your legal name with your PRO and IPI.
              </p>
            </div>
          </div>
        )}
        {beat ? (
          <BeatLeaseTermsDialog
            terms={openTerms ? BEAT_LEASE_TERMS[openTerms.tier] : null}
            priceCents={openTerms?.cents ?? 0}
            beatTitle={beat.title}
            beatId={beat.id}
            signedIn={!!user}
            next={next}
            onClose={() => setTermsTier(null)}
          />
        ) : null}
      </div>
    </main>
  );
}
