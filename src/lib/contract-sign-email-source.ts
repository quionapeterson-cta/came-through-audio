/**
 * A signing link in the contract email may only come from the shared helper (founder, 2026-12-14): the page is
 * `/contract/<partyId>`, and an email that spells the path or the token by hand once pointed at a page that did not
 * open. `contractSignLinkProblems` reads a source file as text and names every place it builds the path itself.
 */

/** "`origin` + `/contract/…`" or a template that starts with a page path: a link built by hand. */
const HAND_BUILT_PATH = /(?:\s\+\s*["'`]|\+\s*|`\s*|\}\s*|=\s*["'`])\/(?:contract|sign)\//;
/** A query string written by hand, which is how the token parameter drifts from the one the page reads. */
const HAND_BUILT_QUERY = /\?(?:t|token|signerId|id)=/;
/** The only function allowed to turn a party into a signing path. */
const HELPER = "contractSigningPath";

export function contractSignLinkProblems(source: string): string[] {
  const problems: string[] = [];
  source.split("\n").forEach((line, index) => {
    const code = line.trim();
    // A comment explains the rule; it never builds a link.
    if (!code || code.startsWith("//") || code.startsWith("*") || code.startsWith("/*")) return;
    if (HAND_BUILT_PATH.test(code)) problems.push(`line ${index + 1}: builds the signing page path by hand`);
    else if (HAND_BUILT_QUERY.test(code))
      problems.push(`line ${index + 1}: writes the token parameter by hand`);
  });
  if (!source.includes(HELPER))
    problems.push(`the email never calls ${HELPER}, so its link does not follow the signing page`);
  return problems;
}
