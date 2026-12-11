import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { PRODUCER_BEAT_BUCKET } from "@/lib/journal";
import { supabaseServiceKey } from "@/integrations/supabase/service-key.server";

/**
 * A public beat's preview at a stable address (founder, 2026-12-10).
 *
 * A store row used to be silent unless the listener was signed in, because the store read hands out no signed links. This
 * route plays the preview for anyone, and only for a beat that is both published and public: it reads the row with the
 * service role, then redirects to a two-hour signed link. A draft or a private beat is a 404, exactly like its page.
 * Range requests are answered by the storage host the redirect points at, so seeking still works.
 */
export const Route = createFileRoute("/beat/$slug/audio")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const slug = decodeURIComponent(url.pathname.split("/")[2] ?? "").trim();
        const supabaseUrl = process.env["SUPABASE_URL"];
        const serviceKey = supabaseServiceKey();
        if (!slug || !supabaseUrl || !serviceKey) return new Response("Not found", { status: 404 });

        const db = createClient(supabaseUrl, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data } = await db
          .from("producer_beats")
          .select("preview_r2_key,is_published,is_public")
          .eq("public_slug", slug)
          .maybeSingle();
        const row = data as {
          preview_r2_key?: string | null;
          is_published?: boolean | null;
          is_public?: boolean | null;
        } | null;
        if (!row || !row.is_published || !row.is_public || !row.preview_r2_key) {
          return new Response("Not found", { status: 404 });
        }

        const { data: signed, error } = await db.storage
          .from(PRODUCER_BEAT_BUCKET)
          .createSignedUrl(row.preview_r2_key, 60 * 60 * 2);
        if (error || !signed?.signedUrl) return new Response("Not found", { status: 404 });

        return new Response(null, {
          status: 302,
          headers: {
            location: signed.signedUrl,
            // The row keeps this address, so the browser must ask again for a fresh link on the next play.
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
