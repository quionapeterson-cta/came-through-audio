/**
 * The pages a signed-in account may open without the staging passcode (founder, 2026-12-11).
 *
 * The passcode was the only door into `/workspace`, so the member's own login sent them back to the
 * passcode page and CTA Studio and the beat store never appeared. These pages still check the account
 * themselves: the workspace redirects a visitor with no session to `/login`, and a store or a beat page shows
 * only what its own server read gives it. Everything else waits behind the passcode until launch.
 */
const OPEN_PAGES = new Set(["/workspace", "/profile", "/store", "/sync"]);
const OPEN_PREFIXES = ["/store/", "/beat/", "/journal/", "/seat/"];

/**
 * A signing link stays open before launch (founder, 2026-12-14): a signer — an external recipient or our own company
 * signer — has no passcode and no session, so a contract page behind the gate is a dead button in an email. The token and
 * the emailed 6-digit code are what protect it; the page's own server read refuses anything else.
 */
const SIGNING_PREFIXES = ["/contract/", "/sign/"];

export function isSigningPage(pathname: string): boolean {
  return SIGNING_PREFIXES.some(
    (prefix) => pathname.startsWith(prefix) && pathname.length > prefix.length,
  );
}

/** The address the browser shows for the workspace; the route itself is `/workspace`. */
const PUBLIC_NAMES: Record<string, string> = { "/home": "/workspace" };

/**
 * Where the passcode form sends a visitor next (founder, 2026-12-14): the page they asked for, so a signer who types the
 * passcode lands on the sheet, not the home page. Only a path inside this app is taken; anything else — another site, a
 * scheme, the passcode page itself — lands on the workspace, and the public `/home` name becomes `/workspace`.
 */
export function forwardNext(next: string | null | undefined): string {
  const text = (next ?? "").trim();
  if (!text.startsWith("/")) return "/workspace";
  let url: URL;
  try {
    url = new URL(text, "https://camethroughaudio.com");
  } catch {
    return "/workspace";
  }
  // `//host` and `/\host` are other sites to a browser, and the origin check catches both.
  if (url.origin !== "https://camethroughaudio.com") return "/workspace";
  const path = PUBLIC_NAMES[url.pathname] ?? url.pathname;
  if (path === "/unlock") return "/workspace";
  return `${path}${url.search}${url.hash}`;
}

export function isAccountPage(pathname: string): boolean {
  return (
    OPEN_PAGES.has(pathname) ||
    OPEN_PREFIXES.some((prefix) => pathname.startsWith(prefix) && pathname.length > prefix.length)
  );
}
