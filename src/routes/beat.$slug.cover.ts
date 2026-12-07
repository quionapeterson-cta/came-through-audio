import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { PRODUCER_BEAT_BUCKET } from "@/lib/journal";

/**
 * A public beat's cover art at a stable address (founder, 2026-12-07).
 *
 * Link previews need a picture that does not expire: a signed storage link is gone in twelve hours, so a post that is
 * read tomorrow would show a blank card. This route answers with the same object, only for a beat that is both
 * published and public, and only for a visitor who asked for the beat's own page — the cover of a draft or a private
 * beat is still a 404, exactly like the page itself.
 */
export const Route = createFileRoute("/beat/$slug/cover")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const slug = decodeURIComponent(url.pathname.split("/")[2] ?? "").trim();
        const supabaseUrl = process.env["SUPABASE_URL"];
        const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
        if (!slug || !supabaseUrl || !serviceKey) return new Response("Not found", { status: 404 });

        const db = createClient(supabaseUrl, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data } = await db
          .from("producer_beats")
          .select("cover_r2_key,is_published,is_public")
          .eq("public_slug", slug)
          .maybeSingle();
        const row = data as {
          cover_r2_key?: string | null;
          is_published?: boolean | null;
          is_public?: boolean | null;
        } | null;
        if (!row || !row.is_published || !row.is_public || !row.cover_r2_key) {
          return new Response("Not found", { status: 404 });
        }

        const { data: file, error } = await db.storage
          .from(PRODUCER_BEAT_BUCKET)
          .download(row.cover_r2_key);
        if (error || !file) return new Response("Not found", { status: 404 });

        return new Response(file, {
          headers: {
            "content-type": file.type || "image/jpeg",
            // A replaced cover can wait an hour; the edge may keep a day. The URL never changes, so this is the cache.
            "cache-control": "public, max-age=3600, s-maxage=86400",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
