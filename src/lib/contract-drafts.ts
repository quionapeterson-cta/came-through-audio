/**
 * The Contract Generator writes "legal name" placeholders for every party (`[ARTIST LEGAL NAME]`), because it is told
 * never to invent a name (founder, 2026-11-27). This turns those placeholders into named parties the member can fill in,
 * and puts each name into the contract text wherever its placeholder appears.
 */

/** `[ARTIST LEGAL NAME]`, `[FEATURED ARTIST LEGAL NAME]`, and any other role the draft names. */
const LEGAL_NAME_TOKEN = /\[\s*([A-Za-z][A-Za-z0-9 '&/.-]{0,40}?)\s+legal name\s*\]/gi;

export type DraftParty = {
  role: string;
  legalName: string;
  email: string;
  isOwner: boolean;
};

/** "FEATURED ARTIST" → "Featured Artist", the label the member sees on the party card. */
export function titleRole(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/(^|\s)([a-z])/g, (_, space: string, letter: string) => space + letter.toUpperCase());
}

/** The exact token the draft uses for a role, in the wording the drafting rules ask for. */
export function legalNameToken(role: string): string {
  return `[${role.trim().toUpperCase()} LEGAL NAME]`;
}

/** Every party role the draft asks a legal name for, in the order the document names them. */
export function legalNameRoles(text: string): string[] {
  const seen = new Set<string>();
  const roles: string[] = [];
  for (const match of text.matchAll(LEGAL_NAME_TOKEN)) {
    const role = titleRole(match[1] ?? "");
    const key = role.toLowerCase();
    if (!role || seen.has(key)) continue;
    seen.add(key);
    roles.push(role);
  }
  return roles;
}

/** The draft with each party's legal name in place of their placeholder; an unnamed party keeps its placeholder. */
export function fillPartyNames(
  text: string,
  parties: { role: string; legalName: string }[],
): string {
  const names = new Map(
    parties.map((p) => [p.role.trim().toLowerCase(), p.legalName.trim()] as const),
  );
  return text.replace(LEGAL_NAME_TOKEN, (whole, raw: string) => {
    const name = names.get(titleRole(raw).toLowerCase());
    return name ? name : whole;
  });
}

/**
 * The draft's first line is its title (`EXCLUSIVE BEAT PURCHASE AND PRODUCER AGREEMENT`). It becomes the contract's
 * title, so the editor does not print the same heading twice; the rest is the editable body.
 */
export function splitGeneratedContract(
  document: string,
  fallbackTitle: string,
): { title: string; body: string } {
  const lines = document.replace(/\r\n/g, "\n").split("\n");
  const first = lines.findIndex((line) => line.trim());
  if (first === -1) return { title: fallbackTitle.trim() || "Generated contract", body: "" };
  const title = lines[first]!.trim()
    .replace(/^#+\s*/, "")
    .slice(0, 120);
  return {
    title: title || fallbackTitle.trim() || "Generated contract",
    body: lines
      .slice(first + 1)
      .join("\n")
      .replace(/^\n+/, ""),
  };
}
