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

export function isAccountPage(pathname: string): boolean {
  return (
    OPEN_PAGES.has(pathname) ||
    OPEN_PREFIXES.some((prefix) => pathname.startsWith(prefix) && pathname.length > prefix.length)
  );
}
