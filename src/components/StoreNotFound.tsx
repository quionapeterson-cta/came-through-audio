import { Link } from "@tanstack/react-router";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";

/**
 * A shared "no such shelf" card (founder, 2026-12-08), so an old producer link or a renamed stage name still lands on a
 * branded page instead of an error. It lives beside the routes rather than inside one, because both `/store` and
 * `/store/<slug>` show it and a route file cannot be the other's parent.
 */
export function StoreNotFound() {
  return (
    <main className="min-h-screen bg-[#0b0b0b] px-4 py-10 text-white sm:py-14">
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex justify-center">
          <BrandLogo />
        </div>
        <div className="mt-10 rounded-3xl border border-white/15 bg-[#111] p-8 text-center">
          <h1 className="text-2xl font-black">This shelf isn&apos;t here</h1>
          <p className="mt-2 text-sm text-white/70">
            The producer&apos;s name may have changed, or the link is older than their store.
          </p>
          <Link to="/store" className="mt-6 inline-block">
            {/* A white fill with cobalt text: cobalt is never painted directly on the black canvas. */}
            <Button className="bg-white text-[#004AAD] hover:bg-white/90">
              Open the official beat store
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
