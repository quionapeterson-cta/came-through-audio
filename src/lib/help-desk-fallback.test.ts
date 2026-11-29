import { describe, expect, it } from "vitest";
import { localAnswer } from "./help-desk";
import { DISTRIBUTION_FAQS } from "./help-desk-distribution-faqs";
import { HELP_DESK_FAQS } from "./help-desk-faqs";
import { STREAMING_FAQS } from "./help-desk-streaming-faqs";

/**
 * The native fallback is the desk's second tier, but when Groq cannot answer it is the whole desk: every question the
 * three hundred answers were written for has to find one of them, or a real visitor is told "I couldn't find that".
 * This runs each set through `localAnswer` the way the widget would.
 */
const ALL = [...HELP_DESK_FAQS, ...DISTRIBUTION_FAQS, ...STREAMING_FAQS];

describe("the native fallback over every desk question", () => {
  it("answers all three hundred questions instead of saying it couldn't find them", () => {
    const missed = ALL.filter((faq) => localAnswer(faq.q).notFound).map((faq) => faq.id);
    expect(missed).toEqual([]);
  });

  it("answers the streaming searches people arrive with", () => {
    expect(localAnswer("how much does spotify pay per stream").notFound).toBeFalsy();
    expect(localAnswer("how many seconds count as a stream").notFound).toBeFalsy();
    expect(localAnswer("why isn't my song on spotify yet").notFound).toBeFalsy();
    expect(localAnswer("do i need a upc for streaming").notFound).toBeFalsy();
  });
});
