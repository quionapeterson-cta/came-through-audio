/**
 * Reading a contract signing link, whatever shape it arrives in (founder, 2026-12-14).
 *
 * The signing page is `/contract/<partyId>`, and a company agreement's private link carries its token as `?t=…`.
 * An older or hand-made link may carry the same thing as `?token=` or `?id=`, or name the party in the query instead
 * of the path. All of them open the same page, so a link already in a signer's inbox never stops working.
 */
export type SignLinkTarget = { partyId: string; token: string };

/** The first value a link gives for a token, from `t`, `token`, `signerId` or `id`, in that order. */
export function signLinkToken(search: Record<string, unknown> | undefined): string {
  for (const key of ["t", "token", "signerId", "id"]) {
    const value = search?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

/** A party id is a UUID; anything else in `id` is a token that was sent under that name. */
const isPartyId = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());

/** The party an address names, from the path (`/contract/<id>`) or from `?id=`. */
export function signLinkPartyId(pathname: string, search?: Record<string, unknown>): string {
  const id = search?.["id"];
  if (typeof id === "string" && id.trim()) return id.trim();
  const match = /^\/(?:contract|sign)\/([^/]+)\/?$/.exec(pathname);
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}

/** A link's token is 40 hex characters; anything shorter or with other letters never reaches the server. */
export const isSignTokenShape = (token: string) => /^[0-9a-f]{16,64}$/i.test(token);

/**
 * Safety-net redirect for a link this app no longer routes itself (`/sign/<id>?t=…`, a link to the party alone):
 * it points at the active signing page with both values in the query. Returns null when the address already works.
 */
export function signLinkRedirect(href: string, origin = "https://camethroughaudio.com"): string | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  const search = Object.fromEntries(url.searchParams.entries());
  const pathId = /^\/(?:contract|sign)\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  const pathPartyId = pathId ? decodeURIComponent(pathId) : "";
  const token = signLinkToken(search);
  // The query's `id` names the party when the path holds a placeholder instead of a party id.
  const queryId = typeof search["id"] === "string" && isPartyId(search["id"]) ? search["id"].trim() : "";
  const partyId = queryId || pathPartyId;
  if (!partyId) return null;
  // The page that already works: the party in the path and the token, if any, as `t`.
  const wanted = token ? new URLSearchParams({ t: token }).toString() : "";
  const current = url.searchParams.toString();
  if (url.pathname === `/contract/${partyId}` && current === wanted) return null;
  const next = new URLSearchParams();
  next.set("id", partyId);
  if (token) next.set("t", token);
  return `/contract/${encodeURIComponent(partyId)}?${next.toString()}`;
}

/** The signing page for a party, with its token when it has one. The one place a link is built. */
export const contractSigningPath = (partyId: string, token?: string) =>
  `/contract/${encodeURIComponent(partyId)}${token ? `?t=${encodeURIComponent(token)}` : ""}`;

/** What a caller types into a token box may carry the whole link; the token is taken out of it. */
export function tokenFromInput(input: string): string {
  const text = input.trim();
  if (!text.includes("/") && !text.includes("?")) return text;
  try {
    const url = new URL(text, "https://camethroughaudio.com");
    return signLinkToken(Object.fromEntries(url.searchParams.entries())) || text;
  } catch {
    return text;
  }
}

const LINK_PROBLEM =
  "We couldn't open this signing link. Ask for a new link from the sender, or open the one in your email.";

/** A failed open, said in words a signer can act on. A wrong or missing token is never shown as a crash. */
export function signLinkProblem(e: unknown): string {
  const message = e instanceof Error ? e.message : "";
  if (!message) return LINK_PROBLEM;
  if (/expected|too_small|too_big|invalid_|\[\{|failed to fetch|network|fetch failed/i.test(message))
    return LINK_PROBLEM;
  return message;
}

export { LINK_PROBLEM };
