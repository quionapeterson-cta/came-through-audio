/**
 * Shared Came Through Audio email shell. Every outgoing email MUST use this so it carries
 * the brand header (dark logo on the white email background, linking to the homepage) and the compliant legal footer.
 */
/** Where the live site is: camethroughaudio.com on Cloudflare, live since 2026-12-01 (PLAN-cloudflare-hosting.md). */
const PUBLISHED_SITE_URL = "https://camethroughaudio.com";

/**
 * The address that goes into emails, PDFs and share links: whichever host is actually serving this build. A Cloudflare
 * deployment sets `SITE_URL`, so a beta build links to its own address instead of sending a password reset to the
 * Lovable site, and the cutover becomes a variable change rather than a code change (founder, 2026-11-05). Unset keeps
 * the published domain, which is what the browser bundle and the tests expect.
 */
export function resolveSiteUrl(
  raw: string | undefined = typeof process === "undefined" ? undefined : process.env["SITE_URL"],
): string {
  const value = raw?.trim();
  return (value || PUBLISHED_SITE_URL).replace(/\/+$/, "");
}

export const SITE_URL = resolveSiteUrl();
export const BUSINESS_NAME = "Came Through Audio, LLC";
export const BUSINESS_ADDRESS = "789 Garden Walk Blvd, Atlanta, GA 30349";
/** Company mailboxes (founder, 2026-10-25). Each kind of mail goes to and from its own box. */
export const SUPPORT_EMAIL = "support@camethroughaudio.com";
export const INFO_EMAIL = "info@camethroughaudio.com";
export const LEGAL_EMAIL = "legal@camethroughaudio.com";
export const ADMIN_EMAIL = "admin@camethroughaudio.com";
/** Billing and payments mail (renewals, failed payments, refunds) goes out from and comes back to this address. */
export const BILLING_EMAIL = "billing@camethroughaudio.com";
/** The rest of the company's mailboxes (founder, 2026-11-10): every address we send from is named once, in this file. */
export const COLLABORATE_EMAIL = "collaborate@camethroughaudio.com";
export const REGISTRATIONS_EMAIL = "registrations@camethroughaudio.com";
export const PARTNERSHIPS_EMAIL = "partnerships@camethroughaudio.com";
/** The marketing team's own addresses (founder, 2026-11-19). partners@ is not partnerships@: the team answers both. */
export const MARKETING_EMAIL = "marketing@camethroughaudio.com";
export const PARTNERS_EMAIL = "partners@camethroughaudio.com";
export const CONTRACTS_EMAIL = "contracts@camethroughaudio.com";
export const AUTH_EMAIL = "auth@camethroughaudio.com";
export const SECURITY_EMAIL = "security@camethroughaudio.com";
export const TAGLINE = "YOUR FIRST STOP BEFORE DISTRIBUTION";
/**
 * The C in "Came" is the mark image, so its ink has to sit at the cap height of the wordmark, not above it. The header
 * came down a notch (founder, 2026-11-05): the logo and the wordmark were running wider than the copy under them.
 *
 * The CTA script logo leads the email header, centred (founder, 2026-11-10): the signature draws above the name, the
 * name under it and the tagline under that, all on the same centre line, so the block reads as one centred lockup
 * rather than a left-aligned list.
 *
 * The header keeps the bigger 120px logo and the 22px name (founder, 2026-12-02), and the C mark stands in for the C in
 * "Came" again (founder, 2026-12-02): the mark's ink has to sit at the cap height of the wordmark, so WORDMARK_MARK_PX
 * is sized to the 22px name rather than the 14px it drew at 18px. The rest of the name stays ink, with "Audio" in
 * brand blue. Earlier sizes were 73px and 18px (founder, 2026-11-05).
 */
export const EMAIL_LOGO_WIDTH = 120;
export const WORDMARK_MARK_PX = 17;
export const WORDMARK_FONT_PX = 22;

export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

export type EmailKind = "transactional" | "marketing";

export interface EmailLayoutOptions {
  /** Plain-text sentence explaining why the recipient got this email. */
  reason: string;
  /**
   * What this email is, in one line, for the inbox preview under the subject (founder, 2026-12-02). Left out, the shell
   * reads the email's own first heading, so a notification says "Confirm your email address" instead of opening with the
   * brand header. Pass it only for an email with no heading of its own (a letter, an outreach note, a reply).
   */
  preheader?: string;
  /** Marketing emails must include an opt-out link. */
  kind?: EmailKind;
  unsubscribeUrl?: string;
  /** Transactional invites: a link that stops further invites to this address. */
  optOutUrl?: string;
  /**
   * Support and Help Center mail names the company, not its street address (founder, 2026-11-10). A ticket receipt or a
   * reply is a transactional message answering something the member started, which the postal-address rule marketing
   * mail has to carry doesn't cover; marketing and every other kind of mail keep the address.
   */
  hideAddress?: boolean;
}

/**
 * The one line an inbox shows under the subject (founder, 2026-12-02). It comes from the email's own first heading, so
 * the notification and the list preview describe what the email is rather than the header that always sits on top. A
 * caller whose email has no heading passes `preheader` itself.
 */
/** The named entities our own templates write, so a preview never shows `&amp;` as words. */
const PREVIEW_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
};

/** Reads entities back to characters, so a name or a dash in a heading reads as words in the preview. */
function decodeEntities(text: string): string {
  return text.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (whole, body: string) => {
    if (body.startsWith("#")) {
      const hex = body[1] === "x" || body[1] === "X";
      const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    return PREVIEW_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

function previewText(bodyHtml: string, given?: string): string {
  const source = given?.trim() || /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(bodyHtml)?.[1] || "";
  return decodeEntities(source.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

export function emailLayout(bodyHtml: string, opts: EmailLayoutOptions): string {
  const kind = opts.kind ?? "transactional";
  if (kind === "marketing" && !opts.unsubscribeUrl)
    throw new Error("Marketing emails require an unsubscribe link.");
  const year = new Date().getFullYear();
  // The hidden first line a mailbox reads for its preview, so the notification says what the email is. It sits before the
  // shell and carries nothing a client could show, and the header images below it are decorative (alt="").
  const preview = previewText(bodyHtml, opts.preheader);
  const preheader = preview
    ? `<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;font-size:1px;line-height:1px">${escapeHtml(preview)}</div>`
    : "";
  const optOut =
    kind === "marketing"
      ? `<p style="margin:8px 0 0"><a href="${opts.unsubscribeUrl}" style="color:#004AAD">Unsubscribe</a> from these emails at any time.</p>`
      : `<p style="margin:8px 0 0">If you weren't expecting this, you can safely ignore it or contact <a href="mailto:${SUPPORT_EMAIL}" style="color:#004AAD">${SUPPORT_EMAIL}</a>.</p>`;
  const invites = opts.optOutUrl
    ? `<p style="margin:8px 0 0">Don't want these? <a href="${opts.optOutUrl}" style="color:#004AAD">Don't send me invites</a>.</p>`
    : "";
  // Light mode everywhere (founder, 2026-11-04). These tags and bgcolor attributes are what stop Gmail, Apple Mail and
  // Outlook from inverting the white shell in a dark inbox, so every email looks the way it was designed.
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><meta name="color-scheme" content="light only" /><meta name="supported-color-schemes" content="light only" /><title>Came Through Audio</title><style>:root{color-scheme:light only;supported-color-schemes:light only}body{background:#ffffff !important;color:#0b0b0b !important}</style></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:Poppins,Arial,sans-serif;color:#0b0b0b" bgcolor="#ffffff">
${preheader}
<div style="max-width:560px;margin:0 auto;padding:32px 24px;background:#ffffff" bgcolor="#ffffff">
<div style="padding-bottom:20px;border-bottom:2px solid #004AAD;margin-bottom:24px">
<a href="${SITE_URL}/" style="text-decoration:none;color:#0b0b0b;display:block;text-align:center">
<img src="${SITE_URL}/email-logo-dark.png" alt="" width="${EMAIL_LOGO_WIDTH}" style="display:block;margin:0 auto 10px;height:auto;border:0" />
<div style="font-size:${WORDMARK_FONT_PX}px;font-weight:700;line-height:1.2;color:#0b0b0b;text-align:center"><img src="${SITE_URL}/cta-mark-dark.png" alt="" width="${WORDMARK_MARK_PX}" height="${WORDMARK_MARK_PX}" style="display:inline-block;vertical-align:-1px;border:0;margin-right:-1px" />ame Through <span style="color:#004AAD">Audio</span></div>
<div style="font-size:11px;font-weight:700;letter-spacing:2px;color:#004AAD;margin-top:8px;text-align:center">${TAGLINE}</div>
</a>
</div>
${bodyHtml}
<div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e5e5;font-size:12px;line-height:1.6;color:#666">
<p style="margin:0"><b>${BUSINESS_NAME}</b>${opts.hideAddress ? "" : ` · ${BUSINESS_ADDRESS}`}</p>
<p style="margin:8px 0 0">${escapeHtml(opts.reason)}</p>
${optOut}
${invites}
<p style="margin:8px 0 0"><a href="${SITE_URL}/privacy-policy" style="color:#004AAD">Privacy Policy</a> · <a href="${SITE_URL}/terms-of-service" style="color:#004AAD">Terms of Service</a> · <a href="${SITE_URL}/contact-us" style="color:#004AAD">Contact Us</a></p>
<p style="margin:8px 0 0">© ${year} ${BUSINESS_NAME}. All rights reserved.</p>
</div>
</div></body></html>`;
}
