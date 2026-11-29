/**
 * The /faq page's own search (founder, 2026-11-29): the box at the top of the page, which is a plain "every word you
 * typed appears in the question or the answer" filter over the public FAQ and the Help Desk's answers. It is a small
 * function in its own module so the way it reads a query can be tested without rendering the page.
 *
 * The symbol mapping is why it lives here rather than inline: © and ℗ are letters with no word of their own, so a
 * search written "© vs ℗" was reduced to "vs" and found nothing. They are read as the words they mean.
 */
import { DISTRIBUTION_FAQS } from "./help-desk-distribution-faqs";
import { HELP_DESK_FAQS, type HelpDeskFaq } from "./help-desk-faqs";
import { STREAMING_FAQS } from "./help-desk-streaming-faqs";

/**
 * The desk answers the page lists under "Questions people search": the product questions, the distribution searches
 * and the streaming searches. The chat's local fallback links its answers here, so all three have to be on the page,
 * and each keeps its `topic` so the page can group them.
 */
export const FAQ_PAGE_DESK_ANSWERS: HelpDeskFaq[] = [
  ...HELP_DESK_FAQS,
  ...DISTRIBUTION_FAQS,
  ...STREAMING_FAQS,
];

/** Lowercase words, with the copyright marks read as the words they stand for. */
export function faqWords(s: string): string[] {
  return (
    s
      .toLowerCase()
      .replace(/©|\(c\)/g, " copyright ")
      .replace(/℗|\(p\)/g, " master ")
      // "vs" is a joiner, not a word the answers carry, so a search for "© vs ℗" never asks for it.
      .replace(/\bvs\.?\b|\bversus\b/g, " ")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(Boolean)
  );
}

/** Every answer that carries every typed word; an empty query shows the whole list. */
export function filterFaqs<T extends { q: string; a: string }>(list: T[], query: string): T[] {
  const terms = faqWords(query);
  if (!terms.length) return list;
  return list.filter((faq) => {
    const hay = faqWords(`${faq.q} ${faq.a}`).join(" ");
    return terms.every((term) => hay.includes(term));
  });
}
