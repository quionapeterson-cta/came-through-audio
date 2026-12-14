import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { beatLicenseTokenValid } from "@/lib/beat-license";
import { buildBeatLicensePdf } from "@/lib/beat-license-pdf";
import { supabaseServiceKey } from "@/integrations/supabase/service-key.server";

/**
 * One paid order's license PDF (founder, 2026-12-08).
 *
 * The link is minted by `listBeatDownloads` for the buyer alone and carries a token made from the order id and the
 * deployment's own secret, so a copied order id opens nothing. The order must also be paid: a pending order has no
 * license to draw.
 */
let _sb: ReturnType<typeof createClient> | null = null;
function db() {
  if (!_sb)
    _sb = createClient(process.env["SUPABASE_URL"]!, supabaseServiceKey()!);
  return _sb;
}

export const Route = createFileRoute("/api/beat/license/$orderId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const secret = supabaseServiceKey() ?? "";
        if (!secret) return new Response("Licenses are not available right now.", { status: 503 });
        const token = new URL(request.url).searchParams.get("t");
        if (!(await beatLicenseTokenValid(params.orderId, token, secret)))
          return new Response("This license link is not valid.", { status: 403 });

        const { data: orderRow } = await db()
          .from("beat_orders")
          .select(
            "id, beat_id, producer_id, license_tier, amount_cents, buyer_legal_name, buyer_pro, buyer_ipi, paid_at",
          )
          .eq("id", params.orderId)
          .maybeSingle();
        const order = orderRow as {
          id: string;
          beat_id: string;
          producer_id: string;
          license_tier: string;
          amount_cents: number;
          buyer_legal_name: string;
          buyer_pro: string;
          buyer_ipi: string;
          paid_at: string | null;
        } | null;
        if (!order || !order.paid_at)
          return new Response("That license isn't paid yet.", { status: 404 });

        const [{ data: beatRow }, { data: profileRow }] = await Promise.all([
          db().from("producer_beats").select("title").eq("id", order.beat_id).maybeSingle(),
          db()
            .from("profiles")
            .select("stage_name, legal_name")
            .eq("id", order.producer_id)
            .maybeSingle(),
        ]);
        const producer = profileRow as {
          stage_name?: string | null;
          legal_name?: string | null;
        } | null;
        const bytes = await buildBeatLicensePdf({
          orderId: order.id,
          beatTitle: (beatRow as { title?: string } | null)?.title ?? "Beat",
          producerName:
            producer?.stage_name?.trim() ||
            producer?.legal_name?.trim() ||
            "Came Through Audio",
          buyerLegalName: order.buyer_legal_name,
          buyerPro: order.buyer_pro,
          buyerIpi: order.buyer_ipi,
          tier: order.license_tier,
          amountCents: order.amount_cents,
          paidAt: order.paid_at,
        });

        return new Response(new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }), {
          headers: {
            "content-type": "application/pdf",
            "content-disposition": `attachment; filename="beat-license-${order.id.slice(0, 8)}.pdf"`,
            "cache-control": "private, no-store",
          },
        });
      },
    },
  },
});
