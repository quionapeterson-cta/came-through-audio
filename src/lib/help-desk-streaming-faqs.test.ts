import { describe, expect, it } from "vitest";
import { DISTRIBUTION_FAQS } from "./help-desk-distribution-faqs";
import { HELP_DESK_FAQS, HELP_DESK_TOPICS } from "./help-desk-faqs";
import { STREAMING_FAQS, STREAM_PLAN_OFFERS } from "./help-desk-streaming-faqs";

const ANSWERS = STREAMING_FAQS.map((faq) => faq.a);
const OFFERS = Object.values(STREAM_PLAN_OFFERS).flat();

describe("streaming answers", () => {
  it("is a hundred questions, each with its own id and wording", () => {
    expect(STREAMING_FAQS).toHaveLength(100);
    expect(new Set(STREAMING_FAQS.map((faq) => faq.id)).size).toBe(100);
    expect(new Set(STREAMING_FAQS.map((faq) => faq.q)).size).toBe(100);
    for (const faq of STREAMING_FAQS) expect(faq.id.startsWith("stream-")).toBe(true);
  });

  it("stays inside the help desk's topics and its answer length cap", () => {
    for (const faq of STREAMING_FAQS) {
      expect(HELP_DESK_TOPICS).toContain(faq.topic);
      expect(faq.a.length).toBeLessThanOrEqual(700);
    }
  });

  it("offers a real plan where there is a next step in the app", () => {
    const withOffer = STREAMING_FAQS.filter((faq) => OFFERS.some((line) => faq.a.endsWith(line)));
    // Most of the set points somewhere; the platform's own facts do not pretend to.
    expect(withOffer.length).toBeGreaterThanOrEqual(60);
    expect(withOffer.length).toBeLessThan(STREAMING_FAQS.length);
    for (const faq of withOffer) {
      expect(faq.a).toMatch(/Catalog Plus|Catalog & Collaborate|Catalog Management/);
    }
    // Every rotation line is reachable, so none of them is dead copy.
    for (const line of OFFERS) expect(ANSWERS.some((answer) => answer.endsWith(line))).toBe(true);
  });

  it("never quotes a rate, promises an outcome or claims we distribute", () => {
    for (const answer of ANSWERS) {
      expect(answer).not.toMatch(/\$/);
      expect(answer).not.toMatch(/guarantee/i);
      expect(answer).not.toMatch(/\bunlimited\b/i);
      expect(answer).not.toMatch(
        /\bwe distribute\b|\bwe deliver to (spotify|apple|stores|tiktok)\b|\bwe get you streams\b/i,
      );
      expect(answer).not.toMatch(/\bfree forever\b/i);
      for (const rival of [
        "distrokid",
        "tunecore",
        "cd baby",
        "cdbaby",
        "symphonic",
        "amuse",
        "ditto",
        "routenote",
        "unitedmasters",
        "united masters",
      ])
        expect(answer.toLowerCase()).not.toContain(rival);
    }
  });

  it("does not repeat a question another desk set already asks", () => {
    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, "")
        .split(/\s+/)
        .filter((word) => word.length > 3)
        .sort()
        .join(" ");
    // Both other sets are read here so a copy-pasted question fails instead of showing twice on /faq.
    const earlier = new Set([...HELP_DESK_FAQS, ...DISTRIBUTION_FAQS].map((faq) => norm(faq.q)));
    const repeated = STREAMING_FAQS.filter((faq) => earlier.has(norm(faq.q))).map((faq) => faq.id);
    expect(repeated).toEqual([]);
  });
});
