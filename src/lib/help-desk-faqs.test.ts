import { describe, expect, it } from "vitest";
import { faqContext, HELP_DESK_FAQS, HELP_DESK_TOPICS, matchingFaqs } from "./help-desk-faqs";
import {
  ARTIST_SEAT_PRICES,
  ASSISTANCE_PER_SONG_AGENCY,
  assistanceFees,
  PLAN_TIERS,
} from "./plans";
import { PACKAGES } from "./proof";
import { BRANDING_PRICE } from "./brand-kit";
import { CONTRACT_PRICE } from "./contract-generator";
import { VAULT_PRICE } from "./retention";
import { BLUEPRINTS } from "./contract-blueprints";

describe("the help desk's hundred questions", () => {
  it("is a hundred questions, each asked and identified once", () => {
    expect(HELP_DESK_FAQS).toHaveLength(100);
    expect(new Set(HELP_DESK_FAQS.map((faq) => faq.id)).size).toBe(100);
    expect(new Set(HELP_DESK_FAQS.map((faq) => faq.q.toLowerCase())).size).toBe(100);
    for (const faq of HELP_DESK_FAQS) {
      expect(HELP_DESK_TOPICS).toContain(faq.topic);
      expect(faq.q.trim().length).toBeGreaterThan(8);
      expect(faq.a.trim().length).toBeGreaterThan(40);
      expect(faq.a.length).toBeLessThanOrEqual(700);
      expect(faq.q.endsWith("?")).toBe(true);
    }
  });

  it("finds the right answer for every question it holds", () => {
    const misses = HELP_DESK_FAQS.filter((faq) => matchingFaqs(faq.q)[0]?.id !== faq.id).map(
      (faq) => `${faq.id} ← ${matchingFaqs(faq.q)[0]?.id ?? "nothing"}`,
    );
    expect(misses).toEqual([]);
  });

  it("stays quiet when the question is not ours to answer", () => {
    expect(matchingFaqs("what is the weather in lagos")).toEqual([]);
    expect(matchingFaqs("   ")).toEqual([]);
    expect(faqContext("what is the weather in lagos")).toBe("");
  });

  it("hands the model the matching answers as context, never the whole hundred", () => {
    const context = faqContext("how do I split a song with my producer");
    expect(context).toContain("COMPANY ANSWERS THAT MAY HELP");
    expect(context).toContain("Q: ");
    expect(context.split("Q: ").length - 1).toBeLessThanOrEqual(3);
    expect(context).toContain("split");
  });

  it("names no unapproved promise, discount or turnaround", () => {
    const all = HELP_DESK_FAQS.map((faq) => faq.a).join("\n");
    expect(all).not.toMatch(/guaranteed (streams|playlist|placement|revenue)/i);
    expect(all).not.toMatch(/\b\d+% off\b/i);
    expect(all).not.toMatch(/within \d+ (business )?days/i);
    // The only discount that may be offered is the two the founder approved.
    expect(all).not.toMatch(/promo code|coupon code/i);
  });

  it("quotes only prices the app actually charges, so a change cannot drift", () => {
    const allowed = new Set<string>([
      ...PLAN_TIERS.map((plan) => plan.price),
      ...ARTIST_SEAT_PRICES.map((seat) => seat.price),
      BRANDING_PRICE,
      CONTRACT_PRICE,
      `$${VAULT_PRICE.toFixed(2)}`,
      ...PACKAGES.map((pack) => `$${pack.price.toFixed(2)}`),
      `$${ASSISTANCE_PER_SONG_AGENCY.toFixed(2)}`,
      `$${assistanceFees("single", 1).base.toFixed(2)}`,
      `$${assistanceFees("album", 1).base.toFixed(2)}`,
    ]);
    const quoted = new Set(
      HELP_DESK_FAQS.map((faq) => faq.a)
        .join(" ")
        .match(/\$\d+(?:\.\d{2})?/g) ?? [],
    );
    expect([...quoted].filter((price) => !allowed.has(price))).toEqual([]);
  });

  it("claims no more contract templates than the library holds", () => {
    const claims = HELP_DESK_FAQS.flatMap((faq) =>
      [...`${faq.q} ${faq.a}`.matchAll(/(\d+)\+ (?:contract )?templates?/gi)].map((match) =>
        Number(match[1]),
      ),
    );
    expect(claims.length).toBeGreaterThan(0);
    for (const claimed of claims) expect(claimed).toBeLessThanOrEqual(BLUEPRINTS.length);
  });
});
