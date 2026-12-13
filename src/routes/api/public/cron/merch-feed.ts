import { createFileRoute } from "@tanstack/react-router";
import { cronRefusal } from "@/lib/cron-auth";

/**
 * Crown Keepers shop refresh (founder, 2026-12-13): reads the shop's products every two hours, so a product, price or
 * mockup the founder changes lands on `/store/cta` by itself even when nobody in the Worker's own cache window has opened
 * the Merch tab. The page reads the shop on its own too; this only keeps the cache fresh when no one visits. Same bearer
 * secret as the other daily jobs.
 */
export const Route = createFileRoute("/api/public/cron/merch-feed")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const refusal = cronRefusal(process.env["CRON_SECRET"], request.headers.get("authorization"));
        if (refusal) return new Response(refusal.body, { status: refusal.status });
        const { getMerchShelf } = await import("@/lib/crown-keepers.server");
        const shelf = await getMerchShelf();
        return Response.json({ live: shelf.live, link: shelf.url, items: shelf.items.length, unlisted: shelf.unlisted });
      },
    },
  },
});
