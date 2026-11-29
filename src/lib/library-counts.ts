/**
 * The library sizes the Catalog Management copy quotes.
 *
 * Each number sits one under what actually ships, so the "+" claim stays true
 * as templates, blueprints and cheat sheets are added. `library-counts.test.ts`
 * caps every one against the real library, so the copy can never outrun it.
 *
 * This module deliberately imports nothing: `help-desk-faqs.ts` is read by the
 * browser's help search and the Worker prompt is bundled on its own, so pulling
 * `contract-blueprints` or `guides` in here would drag the libraries along.
 */
export const LIBRARY_COUNTS = {
  contracts: 77,
  blueprints: 25,
  cheatSheets: 9,
} as const;
