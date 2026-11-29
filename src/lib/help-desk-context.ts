/**
 * The answers the Worker hands the model: the product's own hundred questions, the distribution searches and the
 * streaming searches.
 *
 * This join lives here, not in `help-desk-faqs.ts`, on purpose. `help-search.ts` imports that module in the browser and
 * indexes only the product answers, so importing the distribution set there would ship its text to every visitor for a
 * fallback that never reads it. The Worker is the only reader of both sets, and this module is only imported by it.
 */
import { DISTRIBUTION_FAQS } from "./help-desk-distribution-faqs";
import { answerContext, HELP_DESK_FAQS, rankFaqs, type HelpDeskFaq } from "./help-desk-faqs";
import { STREAMING_FAQS } from "./help-desk-streaming-faqs";

export const HELP_DESK_ANSWERS: HelpDeskFaq[] = [
  ...HELP_DESK_FAQS,
  ...DISTRIBUTION_FAQS,
  ...STREAMING_FAQS,
];

/** The closest answer across both sets, best first. */
export function matchingFaqs(question: string, limit = 3): HelpDeskFaq[] {
  return rankFaqs(HELP_DESK_ANSWERS, question, limit);
}

/** The block handed to the model before the question. Empty when nothing matches. */
export function faqContext(question: string, limit = 3): string {
  return answerContext(HELP_DESK_ANSWERS, question, limit);
}
