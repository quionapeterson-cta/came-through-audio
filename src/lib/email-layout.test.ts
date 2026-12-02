import { describe, expect, it } from "vitest";
import {
  BUSINESS_ADDRESS,
  EMAIL_LOGO_WIDTH,
  SITE_URL,
  TAGLINE,
  WORDMARK_FONT_PX,
  WORDMARK_MARK_PX,
  emailLayout,
  resolveSiteUrl,
} from "./email-layout";

describe("emailLayout footer", () => {
  it("prints the postal address on mail that needs it", () => {
    expect(emailLayout("<p>hi</p>", { reason: "Because." })).toContain(BUSINESS_ADDRESS);
  });

  it("leaves the street address off support and Help Center mail", () => {
    const html = emailLayout("<p>hi</p>", { hideAddress: true, reason: "Because." });
    expect(html).not.toContain(BUSINESS_ADDRESS);
    expect(html).toContain("Came Through Audio, LLC");
  });

  it("still refuses marketing mail without an unsubscribe link", () => {
    expect(() => emailLayout("<p>hi</p>", { kind: "marketing", reason: "Because." })).toThrow(
      /unsubscribe/i,
    );
  });
});

describe("resolveSiteUrl", () => {
  it("falls back to the published site when nothing is set", () => {
    expect(resolveSiteUrl(undefined)).toBe("https://camethroughaudio.com");
    expect(resolveSiteUrl("   ")).toBe("https://camethroughaudio.com");
  });

  it("uses the address the deployment was given, with no trailing slash", () => {
    expect(resolveSiteUrl("https://came-through-audio.example.workers.dev")).toBe(
      "https://came-through-audio.example.workers.dev",
    );
    expect(resolveSiteUrl("https://camethroughaudio.com/")).toBe("https://camethroughaudio.com");
  });
});

/**
 * The header every outgoing email opens with (founder, 2026-12-02). The signup confirmation draws a 120px logo and a
 * 22px name, and the C in "Came" is the mark image, not typed text — so these checks are what stop the header drifting
 * back to the smaller 73px/18px shell, or losing the mark, without anyone noticing.
 */
const html = emailLayout("<p>hi</p>", { reason: "test" });

describe("the email header", () => {
  it("draws the signup confirmation's header: the 120px logo and the 22px name", () => {
    expect(EMAIL_LOGO_WIDTH).toBe(120);
    expect(WORDMARK_FONT_PX).toBe(22);
    expect(html).toContain(`src="${SITE_URL}/email-logo-dark.png"`);
    expect(html).toContain(`width="${EMAIL_LOGO_WIDTH}"`);
    expect(html).toContain(`font-size:${WORDMARK_FONT_PX}px`);
    // The name is the two-tone lockup: ink for the name, brand blue for "Audio".
    expect(html).toContain('<span style="color:#004AAD">Audio</span>');
  });

  it("keeps the C mark standing in for the C in Came, at the name's cap height", () => {
    expect(html).toContain(`src="${SITE_URL}/cta-mark-dark.png"`);
    expect(html).toContain(`width="${WORDMARK_MARK_PX}"`);
    expect(html).toContain(`height="${WORDMARK_MARK_PX}"`);
    // The mark is sized to the 22px name, not the 14px it drew at 18px, so its ink sits at the cap height.
    expect(WORDMARK_MARK_PX).toBeGreaterThan(14);
    // The rest of the name is written out, so the mark is the C rather than sitting beside a typed one.
    expect(html).toContain(">ame Through ");
    expect(html).not.toContain(">Came Through <");
  });

  it("closes the header with the tagline and the legal footer", () => {
    expect(html).toContain(TAGLINE);
    expect(html).toContain("Came Through Audio, LLC");
    expect(html).toContain("789 Garden Walk Blvd, Atlanta, GA 30349");
    expect(html).toContain(`${SITE_URL}/privacy-policy`);
    expect(html).toContain(`${SITE_URL}/terms-of-service`);
  });

  it("keeps light mode, so a dark inbox cannot invert the white shell", () => {
    expect(html).toContain('<meta name="color-scheme" content="light only" />');
    expect(html).toContain('bgcolor="#ffffff"');
  });
});
