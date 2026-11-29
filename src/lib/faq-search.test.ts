import { describe, expect, it } from "vitest";
import { FAQ_PAGE_DESK_ANSWERS, faqWords, filterFaqs } from "./faq-search";

const ids = (query: string) => filterFaqs(FAQ_PAGE_DESK_ANSWERS, query).map((faq) => faq.id);

/**
 * The page's search box is the only way to find an answer without scrolling, and the © / ℗ entry is the one question
 * people type as symbols. Rendering the page needs a router, so this pins the function the page calls, over the exact
 * list the page shows.
 */
describe("the /faq page search", () => {
  it("reads the copyright marks as the words they mean", () => {
    expect(faqWords("© vs ℗")).toEqual(["copyright", "master"]);
    expect(faqWords("(c) and (p)")).toEqual(["copyright", "and", "master"]);
    expect(faqWords("℗")).toEqual(["master"]);
  });

  it("finds the © versus ℗ entry when someone types the marks", () => {
    for (const query of [
      "© vs ℗",
      "(c) and (p)",
      "©",
      "℗",
      "what is the difference between © and ℗?",
    ])
      expect(ids(query)).toContain("desk-c-vs-p");
  });

  it("still narrows instead of matching everything", () => {
    // The mapping must not turn a symbol search into a wildcard: an unrelated question keeps its own answers only.
    expect(ids("refund")).not.toContain("desk-c-vs-p");
    expect(ids("how much does spotify pay")).not.toContain("desk-c-vs-p");
    expect(filterFaqs(FAQ_PAGE_DESK_ANSWERS, "")).toHaveLength(FAQ_PAGE_DESK_ANSWERS.length);
    expect(filterFaqs(FAQ_PAGE_DESK_ANSWERS, "   ")).toHaveLength(FAQ_PAGE_DESK_ANSWERS.length);
  });
});
