import { describe, expect, it } from "vitest";
import { searchHelp } from "./help-search";

describe("help chat search (no AI)", () => {
  it("answers from our own content first", () => {
    expect(searchHelp("How do refunds work?")[0]?.title).toBe("How do the plans and refunds work?");
    expect(searchHelp("what is the MLC")[0]?.source).toBe("Glossary");
    expect(searchHelp("how do i reset my password")[0]?.id).toBe("basic-password");
    expect(searchHelp("how do I embed metadata into my mp3")[0]?.title).toMatch(/embed/i);
  });
  it("says it doesn't know instead of guessing", () => {
    expect(searchHelp("what is the weather today")).toEqual([]);
    expect(searchHelp("   ")).toEqual([]);
  });
  it("never gives away a paid guide, only where to find it", () => {
    const guide = searchHelp("home recording cheat sheet", 10).find((a) => a.source === "Guide");
    if (guide) expect(guide.text).toContain("Contracts & Blueprints");
  });
});

describe("the Help Desk's product questions as a fallback", () => {
  it("answers a googled question nothing else covers", () => {
    const answer = searchHelp("why did my upload fail")[0];
    expect(answer?.id).toBe("desk-upload-failed");
    expect(answer?.source).toBe("FAQ");
    expect(answer?.link?.to).toBe("/faq");
    // A question our own content already answers (the glossary's "samples") never reaches the fallback.
    expect(searchHelp("how do i clear a sample")[0]?.id).toBe("term-samples");
    expect(searchHelp("can i get a refund", 10).some((a) => a.id.startsWith("desk-"))).toBe(false);
  });

  it("falls back to the distribution answers, linked to the page that lists them", () => {
    const answer = searchHelp("how do i claim my apple music for artists profile")[0];
    expect(answer?.id).toBe("dist-apple-artists");
    expect(answer?.source).toBe("FAQ");
    expect(answer?.link?.to).toBe("/faq");
  });

  it("falls back to the streaming answers too, still linked to /faq", () => {
    const answer = searchHelp("how many seconds count as a stream")[0];
    expect(answer?.id).toBe("stream-what-counts-as-a-stream");
    expect(answer?.link?.to).toBe("/faq");
    expect(searchHelp("why is my artwork blurry on spotify")[0]?.id).toBe("stream-blurry-artwork");
  });

  it("never displaces an answer our own content already gives", () => {
    // Both corpora hold an answer here; the FAQ that shipped first still wins.
    expect(searchHelp("How do refunds work?")[0]?.title).toBe("How do the plans and refunds work?");
    expect(searchHelp("how do i reset my password")[0]?.id).toBe("basic-password");
    expect(searchHelp("what is the MLC")[0]?.source).toBe("Glossary");
  });

  it("still invents nothing when neither has an answer", () => {
    expect(searchHelp("what is the weather today")).toEqual([]);
  });
});

describe("price and common questions", () => {
  it.each([
    ["How much is AI protection", "price-ai"],
    ["how much do plans cost", "price-plans"],
    ["what does expert registration cost", "price-expert"],
    ["how much is the branding kit", "price-branding"],
    ["difference between embedding and registering", "ask-embed-vs-register"],
    ["how do I change my email", "ask-change-email"],
  ])("%s", (q, id) => {
    expect(searchHelp(q)[0]?.id).toBe(id);
  });
});
