import { createFileRoute, Link } from "@tanstack/react-router";
import { BrandLogo } from "@/components/BrandLogo";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";

/**
 * B2B sync licensing (founder, 2026-12-09). The catalog, the filters and the quote request arrive in the sync pass; this
 * page is the address Beat Hub links to, so the link never dead-ends while that work lands.
 */
export const Route = createFileRoute("/sync")({
  head: () => ({
    meta: [
      { title: "Sync licensing — Came Through Audio" },
      {
        name: "description",
        content:
          "License a Came Through Audio beat for film, TV, games and ads. One-stop ready beats, with stems and a quote in writing.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SyncPage,
});

function SyncPage() {
  return (
    <main className="min-h-screen bg-[#0B0B0B] px-3 py-4 text-white sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo />
          <div className="flex items-center gap-2">
            <Link to="/store" className={PILL_IDLE}>
              Pick a Beat
            </Link>
            <Link to="/store/cta" className={PILL_IDLE}>
              CTA Official
            </Link>
          </div>
        </div>
        <header className="mt-6 max-w-2xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#4D8CFF]">Sync licensing</p>
          <h1 className="mt-1 text-2xl font-black leading-tight sm:text-3xl">
            Music for film, TV, games and ads
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            The sync catalog opens here soon: every cleared beat with its stems, a One-Stop Ready mark where the
            writing and the master sit in one place, and a quote in writing.
          </p>
          <Link to="/store/cta" className={`${PILL} mt-4 h-9`}>
            Browse the label store
          </Link>
        </header>
      </div>
    </main>
  );
}
