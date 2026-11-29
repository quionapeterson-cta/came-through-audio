import { describe, expect, it } from "vitest";
import { DISTRIBUTION_FAQS, DISTRIBUTION_REMINDERS } from "./help-desk-distribution-faqs";
import { HELP_DESK_TOPICS } from "./help-desk-faqs";

const ANSWERS = DISTRIBUTION_FAQS.map((faq) => faq.a);

describe("distribution answers", () => {
  it("is a hundred questions, each with its own id and wording", () => {
    expect(DISTRIBUTION_FAQS).toHaveLength(100);
    expect(new Set(DISTRIBUTION_FAQS.map((faq) => faq.id)).size).toBe(100);
    expect(new Set(DISTRIBUTION_FAQS.map((faq) => faq.q)).size).toBe(100);
    for (const faq of DISTRIBUTION_FAQS) expect(faq.id.startsWith("dist-")).toBe(true);
  });

  it("stays inside the help desk's topics and its answer length cap", () => {
    for (const faq of DISTRIBUTION_FAQS) {
      expect(HELP_DESK_TOPICS).toContain(faq.topic);
      expect(faq.a.length).toBeLessThanOrEqual(700);
    }
  });

  it("closes every answer with the first-stop reminder", () => {
    for (const faq of DISTRIBUTION_FAQS) {
      expect(DISTRIBUTION_REMINDERS.some((line) => faq.a.endsWith(line))).toBe(true);
      expect(faq.a).toContain("Came Through Audio");
    }
  });

  it("never claims we distribute, promises an outcome, or quotes a number", () => {
    for (const answer of ANSWERS) {
      expect(answer).not.toMatch(/\$/);
      expect(answer).not.toMatch(/guarantee/i);
      expect(answer).not.toMatch(/\bunlimited\b/i);
      expect(answer).not.toMatch(/\bwe distribute\b|\bwe deliver to (spotify|apple|stores)\b/i);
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
});
