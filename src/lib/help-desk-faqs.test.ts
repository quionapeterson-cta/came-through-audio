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
import { BLUEPRINTS, CATEGORIES } from "./contract-blueprints";
import { BLUEPRINT_GUIDES, CHEAT_SHEETS } from "./guides";
import { SCRIPT_REFUND_WINDOW_DAYS } from "./support-scripts";
import { COLLAB_TRIAL_DAYS } from "./collab-trial.functions";
import { INACTIVITY_MONTHS, INACTIVITY_REMINDER_DAYS } from "./inactivity";
import { FAQS } from "./faq";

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

  it("claims no more contract templates than the library holds, with room to grow", () => {
    const claims = HELP_DESK_FAQS.flatMap((faq) =>
      [...`${faq.q} ${faq.a}`.matchAll(/(\d+)\+ (?:contract )?templates?/gi)].map((match) =>
        Number(match[1]),
      ),
    );
    expect(claims.length).toBeGreaterThanOrEqual(3);
    // Headroom on purpose: the claim stays true as material is added, but never overstates the library.
    for (const claimed of claims) expect(claimed).toBeLessThanOrEqual(BLUEPRINTS.length);
  });

  it("claims no more contracts than the library holds in the Help Center copy", () => {
    const claims = FAQS.flatMap((entry) =>
      [...entry.a.matchAll(/(\d+)\+ (?:ready-to-fill |ready-to-sign )?contracts?/gi)].map((match) =>
        Number(match[1]),
      ),
    );
    expect(claims.length).toBeGreaterThan(0);
    for (const claimed of claims) expect(claimed).toBeLessThanOrEqual(BLUEPRINTS.length);
  });

  it("gives blueprints and cheat sheets real counts, with room to grow", () => {
    const copy = [...HELP_DESK_FAQS.map((faq) => faq.a), ...FAQS.map((entry) => entry.a)];
    const count = (pattern: RegExp) =>
      copy.flatMap((text) => [...text.matchAll(pattern)].map((match) => Number(match[1])));
    const blueprints = count(/(\d+)\+ (?:business )?blueprints?/gi);
    expect(blueprints.length).toBeGreaterThan(0);
    for (const claimed of blueprints) expect(claimed).toBeLessThanOrEqual(BLUEPRINT_GUIDES.length);
    const cheats = count(/(\d+)\+ (?:home recording )?cheat sheets?/gi);
    expect(cheats.length).toBeGreaterThan(0);
    for (const claimed of cheats) expect(claimed).toBeLessThanOrEqual(CHEAT_SHEETS.length);
  });

  it("answers distribution searches from the same desk", () => {
    expect(matchingFaqs("what is an isrc")[0]?.id).toMatch(/^dist-/);
    expect(matchingFaqs("can i distribute a cover song")[0]?.id).toBe("dist-cover-song");
    expect(matchingFaqs("does came through audio distribute my music")[0]?.id).toBe(
      "dist-do-you-distribute",
    );
  });

  it("names the ten shipped categories in the library's order", () => {
    const faq = HELP_DESK_FAQS.find((entry) => entry.id === "desk-contract-templates");
    expect(faq).toBeDefined();
    for (const category of CATEGORIES) expect(faq!.a).toContain(category);
  });

  it("keeps every window the desk quotes tied to the shipped rule", () => {
    const answer = (id: string) => {
      const faq = HELP_DESK_FAQS.find((entry) => entry.id === id);
      expect(faq, id).toBeDefined();
      return faq!.a;
    };
    // Reply time is the typical wait the founder approved, never an SLA.
    expect(answer("desk-reply-time")).toContain("48 hours");
    expect(answer("desk-reply-time")).not.toMatch(/\bwithin\b/i);
    // The refund window, and the year its proration divides by.
    const refund = answer("desk-refund-window");
    expect(refund).toContain(`${SCRIPT_REFUND_WINDOW_DAYS} days`);
    expect(refund).toContain("365");
    // The catalogue trial an invited collaborator gets is its own 30 days.
    expect(answer("desk-collaborators-pay")).toContain(`${COLLAB_TRIAL_DAYS}-day`);
    // A pause is billed monthly and has no end date, by policy.
    const pause = answer("desk-pause-cost");
    expect(pause).toContain(`$${VAULT_PRICE.toFixed(2)} a month`);
    expect(pause).toContain("no end date");
  });

  it("keeps the Help Center's inactivity window tied to the retention rule", () => {
    const words = [
      "zero",
      "one",
      "two",
      "three",
      "four",
      "five",
      "six",
      "seven",
      "eight",
      "nine",
      "ten",
    ];
    const years = words[INACTIVITY_MONTHS / 12];
    const claims = FAQS.filter((entry) => /two years/i.test(entry.a));
    expect(claims.length).toBeGreaterThan(0);
    for (const claim of claims) expect(claim.a).toContain(`${years} years`);
    // No answer may quote a different inactivity window.
    const otherYears = words.filter((word) => word !== years).join("|");
    expect(
      FAQS.filter((entry) =>
        new RegExp(`\\b(?:${otherYears})\\s+years?[^.]*sign`, "i").test(entry.a),
      ),
    ).toEqual([]);
    // The four reminders in the copy are the four the job sends.
    expect(words[INACTIVITY_REMINDER_DAYS.length]).toBe("four");
    for (const claim of FAQS.filter(
      (entry) => /email you/i.test(entry.a) && /years/i.test(entry.a),
    )) {
      expect(claim.a).toContain(`${words[INACTIVITY_REMINDER_DAYS.length]} times`);
    }
  });
});
