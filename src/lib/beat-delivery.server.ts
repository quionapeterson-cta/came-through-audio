/**
 * The beat licence confirmation (founder, 2026-12-07): when Stripe says the money is in, the buyer gets one email naming
 * what they bought and a link to the order in their journal, where the MP3, the WAV and the trackout ZIP are downloadable.
 *
 * The email never carries a storage URL: a signed link expires and would leave a dead button in an inbox. It carries the
 * page that mints a fresh one for the buyer who signs in. It also never throws at the caller — a payment already recorded
 * must not fail its webhook over a courtesy email — and `license_email_sent_at` is claimed before the send, so a retried
 * webhook cannot send it twice.
 */
import type { Db } from "./journal.server";
import type { BeatOrder, ProducerBeat } from "./journal-types";
import { beatDownloadFiles, BEAT_FILES } from "./beat-delivery";
import { beatTierLabel } from "./journal.server";
import { formatCents } from "./journal";
import { resendKey } from "./collab-trial.server";
import { BILLING_EMAIL, emailLayout, escapeHtml, SITE_URL } from "./email-layout";

const FROM = `Came Through Audio <${BILLING_EMAIL}>`;
const REASON = "You're receiving this because you licensed a beat from Came Through Audio.";

export type LicenseEmailResult = { sent: boolean; reason?: string };

export async function sendBeatLicenseEmail(db: Db, orderId: string): Promise<LicenseEmailResult> {
  try {
    const { data: orderRow } = await db
      .from("beat_orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();
    const order = orderRow as BeatOrder | null;
    if (!order || !order.paid_at || order.license_email_sent_at) {
      return { sent: false, reason: "not-due" };
    }

    const key = resendKey();
    if (!key) return { sent: false, reason: "no-key" };

    // Claim the send first: two webhook deliveries racing can only win once.
    const now = new Date().toISOString();
    const { data: claimed } = await db
      .from("beat_orders")
      .update({ license_email_sent_at: now, delivered_at: now })
      .eq("id", order.id)
      .is("license_email_sent_at", null)
      .select("id");
    if (!claimed || claimed.length === 0) return { sent: false, reason: "already-sent" };

    const { data: beatRow } = await db
      .from("producer_beats")
      .select("*")
      .eq("id", order.beat_id)
      .maybeSingle();
    const beat = beatRow as ProducerBeat | null;
    const title = beat?.title?.trim() || "your beat";

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: buyer } = await supabaseAdmin.auth.admin.getUserById(order.buyer_id);
    const email = buyer?.user?.email?.trim();
    if (!email) {
      console.error(`Beat licence email skipped for order ${order.id}: buyer has no address`);
      return { sent: false, reason: "no-address" };
    }

    const files = beatDownloadFiles(order.license_tier)
      .filter((kind) => (beat ? !!beat[BEAT_FILES[kind].column] : false))
      .map((kind) => BEAT_FILES[kind].detail);

    const landing = `${SITE_URL}/workspace?tab=journal&journal=beats&order=${order.id}`;
    const html = emailLayout(
      `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">Beat licence confirmed</p>
<h1 style="font-size:24px;margin:8px 0 16px">“${escapeHtml(title)}” is yours to use</h1>
<p style="font-size:15px;line-height:1.6">Your ${escapeHtml(beatTierLabel(order.license_tier).toLowerCase())} licence is confirmed. We received ${escapeHtml(formatCents(order.amount_cents))} for “${escapeHtml(title)}”.</p>
${
  files.length
    ? `<p style="font-size:15px;line-height:1.6;margin-bottom:6px">Ready to download from your journal:</p>
<ul style="font-size:15px;line-height:1.6;margin-top:0">${files.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>`
    : `<p style="font-size:15px;line-height:1.6">The producer has not uploaded the deliverable files yet. They appear on the order as soon as they do — no second purchase, and nothing else to do.</p>`
}
<p style="margin:24px 0"><a href="${landing}" style="background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:8px;display:inline-block">Open your downloads</a></p>
<p style="font-size:13px;line-height:1.6;color:#666">The button opens the order in your Came Through Audio journal — sign in with this email address and the download links are on the order. For the licence itself, the producer keeps the signed terms on their side; reply to this email if anything is missing.</p>`,
      { reason: REASON },
    );

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `beat-license-${order.stripe_session_id || order.id}`,
      },
      body: JSON.stringify({
        from: FROM,
        to: [email],
        reply_to: BILLING_EMAIL,
        subject: `Your beat licence · “${title}”`,
        html,
      }),
    });
    if (!res.ok) {
      console.error(`Beat licence email failed [${res.status}]: ${await res.text()}`);
      return { sent: false, reason: `status-${res.status}` };
    }
    return { sent: true };
  } catch (e) {
    console.error("Beat licence email failed", e);
    return { sent: false, reason: "error" };
  }
}

/**
 * The buyer hears that the producer accepted (founder, 2026-12-07). When the saved card was charged, this is the
 * receipt: the licence is confirmed and the downloads are on the order. When it could not be charged (a card that needs
 * the buyer present, a decline, or no card at all), it carries the checkout link instead — the producer never gets it.
 * Never throws at the acceptance: an accepted offer stands even if the mail does not go.
 */
export async function sendBeatOfferAcceptedEmail(
  db: Db,
  offerId: string,
  input: { checkoutUrl: string | null; paid: boolean },
): Promise<LicenseEmailResult> {
  try {
    const { data: offerRow } = await db
      .from("beat_offers")
      .select("*")
      .eq("id", offerId)
      .maybeSingle();
    if (!offerRow) return { sent: false, reason: "no-offer" };
    const { data: beatRow } = await db
      .from("producer_beats")
      .select("id, title")
      .eq("id", offerRow.beat_id)
      .maybeSingle();
    const title = beatRow?.title?.trim() || "the beat";
    const key = resendKey();
    if (!key) return { sent: false, reason: "no-key" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: buyer } = await supabaseAdmin.auth.admin.getUserById(offerRow.buyer_id);
    const email = buyer?.user?.email?.trim();
    if (!email) return { sent: false, reason: "no-address" };

    const landing = input.checkoutUrl ?? `${SITE_URL}/workspace?tab=journal&journal=beats`;
    const action = input.paid ? "Open your downloads" : "Finish your payment";
    const intro = input.paid
      ? `Your offer of ${formatCents(offerRow.amount_cents)} was accepted and your card was charged. Your licence is confirmed and the files are ready on the order.`
      : `Your offer of ${formatCents(offerRow.amount_cents)} was accepted. Your saved card could not be charged on its own, so the secure checkout below finishes it — the beat unlocks the moment it is paid.`;
    const html = emailLayout(
      `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">${input.paid ? "Licence confirmed" : "Offer accepted"}</p>
<h1 style="font-size:24px;margin:8px 0 16px">“${escapeHtml(title)}”</h1>
<p style="font-size:15px;line-height:1.6">${escapeHtml(intro)}</p>
<p style="margin:24px 0"><a href="${landing}" style="background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:8px;display:inline-block">${action}</a></p>
<p style="font-size:13px;line-height:1.6;color:#666">The button opens Came Through Audio for the account that made the offer. If the link has expired, the order in your journal can open a fresh checkout.</p>`,
      { reason: REASON },
    );

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `beat-offer-${offerId}-${input.paid ? "paid" : "pay"}`,
      },
      body: JSON.stringify({
        from: FROM,
        to: [email],
        reply_to: BILLING_EMAIL,
        subject: input.paid
          ? `Your offer was accepted · “${title}”`
          : `Pay for “${title}” — your offer was accepted`,
        html,
      }),
    });
    if (!res.ok) {
      console.error(`Beat offer email failed [${res.status}]: ${await res.text()}`);
      return { sent: false, reason: `status-${res.status}` };
    }
    return { sent: true };
  } catch (e) {
    console.error("Beat offer email failed", e);
    return { sent: false, reason: "error" };
  }
}
