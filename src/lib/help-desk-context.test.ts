import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ANSWER_CONTEXT_MAX_CHARS } from "./help-desk-faqs";
import { faqContext, HELP_DESK_ANSWERS, matchingFaqs } from "./help-desk-context";
import { DISTRIBUTION_FAQS } from "./help-desk-distribution-faqs";
import { HELP_DESK_FAQS } from "./help-desk-faqs";
import { STREAMING_FAQS } from "./help-desk-streaming-faqs";

describe("help desk context", () => {
  it("searches both sets, product answers first where they win", () => {
    expect(HELP_DESK_ANSWERS).toHaveLength(
      HELP_DESK_FAQS.length + DISTRIBUTION_FAQS.length + STREAMING_FAQS.length,
    );
    expect(matchingFaqs("what is an isrc")[0]?.id).toBe("dist-isrc");
    expect(matchingFaqs("can i distribute a cover song")[0]?.id).toBe("dist-cover-song");
    expect(matchingFaqs("does came through audio distribute my music")[0]?.id).toBe(
      "dist-do-you-distribute",
    );
    expect(matchingFaqs("how do I split a song with my producer")[0]?.id).toMatch(/^desk-/);
    expect(matchingFaqs("what is the weather in lagos")).toEqual([]);
  });

  it("reads the copyright marks as the words they mean, not as an off-topic match", () => {
    // "(c)" and "(p)" are symbols, so matching on the framing words alone handed the model three unrelated policies
    // and it answered by asking what the visitor meant. The marks now stand for their own words.
    expect(matchingFaqs("What is the difference between (c) and (p)?")[0]?.id).toBe("desk-c-vs-p");
    expect(matchingFaqs("© vs ℗")[0]?.id).toBe("desk-c-vs-p");
    expect(faqContext("What is the difference between (c) and (p)?")).toContain(
      "the sound recording",
    );
  });

  it("hands the model the matched answer, not just a topic", () => {
    const context = faqContext("what is an isrc");
    expect(context).toContain("COMPANY ANSWERS THAT MAY HELP");
    expect(context).toContain("A unique code for one recording");
    expect(faqContext("what is the weather in lagos")).toBe("");
  });

  it("keeps the answer block inside its budget, best answer first", () => {
    // Groq's free plan counts every prompt token against 8,000 a minute, so the block a question adds stays small.
    for (const question of [
      "what is an isrc",
      "how do I distribute my song",
      "Why is my song not showing on Spotify yet?",
      "how do I cancel my plan",
    ]) {
      const context = faqContext(question);
      expect(context.length).toBeLessThanOrEqual(ANSWER_CONTEXT_MAX_CHARS);
      // The header plus at most two answers — never a long list of policies.
      expect(context.split("\n\n").length).toBeLessThanOrEqual(3);
      expect(context).toContain("COMPANY ANSWERS THAT MAY HELP");
    }
    // The closest answer is never the one dropped: an ISRC question still carries the ISRC answer.
    expect(faqContext("what is an isrc")).toContain("A unique code for one recording");
  });

  it("publishes both sets wherever the fallback sends people", () => {
    // The fallback's "See all questions" link goes to /faq, so the page has to list both sets.
    const faqPage = readFileSync("src/routes/faq.tsx", "utf8");
    const faqSearch = readFileSync("src/lib/faq-search.ts", "utf8");
    expect(faqPage).toContain("FAQ_PAGE_DESK_ANSWERS");
    for (const set of ["HELP_DESK_FAQS", "DISTRIBUTION_FAQS", "STREAMING_FAQS"])
      expect(faqSearch).toContain(set);
    expect(readFileSync("src/lib/help-search.ts", "utf8")).toContain("DISTRIBUTION_FAQS");
    expect(readFileSync("src/lib/help-search.ts", "utf8")).toContain("STREAMING_FAQS");
    // The product module stays free of the distribution copy; only the Worker join and these readers import it.
    expect(readFileSync("src/lib/help-desk-faqs.ts", "utf8")).not.toContain(
      "help-desk-distribution-faqs",
    );
  });
});
