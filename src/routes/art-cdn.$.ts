import { createFileRoute } from "@tanstack/react-router";
import { previewArtTarget } from "@/lib/preview-art-proxy";

/**
 * The preview's copy of the art bucket (founder, 2026-12-09): `/art-cdn/icons/playful/<badge>.webp` answers with the
 * bucket's own file, from the page's address. `artUrl` points a preview's pictures here, so a badge drawn on the share
 * card is not refused. On the site and in local dev nothing is served here.
 */
export const Route = createFileRoute("/art-cdn/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const target = previewArtTarget(url.pathname, request.headers.get("host") ?? url.host);
        if (!target) return new Response("Not found", { status: 404 });
        const res = await fetch(target, { headers: { accept: "image/*" } }).catch(() => null);
        if (!res || !res.ok) return new Response("Not found", { status: 404 });
        return new Response(res.body, {
          status: 200,
          headers: {
            "content-type": res.headers.get("content-type") ?? "application/octet-stream",
            "cache-control": "public, max-age=3600",
            "access-control-allow-origin": "*",
          },
        });
      },
    },
  },
});
