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
 * Safety-net redirect for a contract link that names its party in an older shape (`/contract/<id>?token=…`): it points
 * at the signing page with both values in the query. Returns null when the address already works.
 *
 * `/sign/<id>` is never moved (founder, 2026-12-14): that address is the split-sheet signing page, and moving it sent
 * every collaborator who opened a split-sheet invite to a contract page that could not find them (the row id is not a
 * contract party id, so the page answered "We couldn't open this contract", or another party's page for the same id).
 */
export function signLinkRedirect(
  href: string,
  origin = "https://camethroughaudio.com",
): string | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  // The split-sheet page owns /sign/<rowId> and reads no token of its own, so it is left alone.
  if (url.pathname.startsWith("/sign/")) return null;
  const search = Object.fromEntries(url.searchParams.entries());
  const pathId = /^\/contract\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  const pathPartyId = pathId ? decodeURIComponent(pathId) : "";
  // The query's `id` names the party when the path holds a placeholder instead of a party id (an old `/sign/<token>`
  // link). Kind `t`, `token` and `signerId` name the token first, and `id` is a token only when it is not a party id.
  const queryId =
    typeof search["id"] === "string" && isPartyId(search["id"]) ? search["id"].trim() : "";
  const pathIdIsPlaceholder = !isPartyId(pathPartyId);
  const partyId = pathIdIsPlaceholder ? queryId || pathPartyId : pathPartyId;
  // Only `t`, `token` and `signerId` name the token; `id` is a party id or the old party field, never the secret, so
  // `/contract/<a>?id=<a>` is not mistaken for a link whose token is `<a>`.
  const token = signLinkToken(
    typeof search["id"] === "string" && !pathIdIsPlaceholder
      ? { ...search, id: undefined }
      : search,
  );
  if (!partyId) return null;
  // The page that already works, and the only address a redirect builds: the party in the path and the token, if any,
  // as `t` — never `?id=`, which is what once sent the page to itself (2026-12-14: `?id=<party>&t=…` redirected to the
  // same address until the browser gave up).
  const next = token ? `?${new URLSearchParams({ t: token }).toString()}` : "";
  if (url.pathname === `/contract/${partyId}` && url.search === next) return null;
  return `/contract/${encodeURIComponent(partyId)}${next}`;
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

/**
 * A signer's page is still waiting after this many milliseconds: the wait ends and the page says why, never a blank
 * screen with a spinner that never stops (founder, 2026-12-14).
 */
export const SIGN_PAGE_WAIT_MS = 10_000;

/** What a signer reads when the page answered nothing in time, which is a server or network trouble, not a bad link. */
export const SIGN_PAGE_SLOW =
  "The signing page is taking longer than usual. Check your connection and try again, or open the newest link in your email.";

/**
 * What the signing page's own read did, step by step, kept in this tab's session so the page can show it under Try
 * again without a network call of its own (founder, 2026-12-14: never guess a live failure again).
 */
export const SIGN_STEP_KEY = "cta.sign.step";

export function traceSignStep(step: string, detail: string) {
  try {
    window.sessionStorage.setItem(
      SIGN_STEP_KEY,
      `${new Date().toISOString().slice(11, 19)} ${step}: ${detail}`,
    );
  } catch {
    /* Storage blocked: the page still works, it just cannot show the line. */
  }
}

export function readSignStep(): string {
  try {
    return window.sessionStorage.getItem(SIGN_STEP_KEY) ?? "";
  } catch {
    return "";
  }
}

/** `HTTP 500`, `net error` or `no answer yet` — the plain reason a failed read gave, for the debug line under Try again. */
export function signStepDetail(e: unknown): string {
  const message = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  if (!message) return "no message";
  if (message.startsWith(SIGN_PAGE_SLOW)) return "no answer yet";
  const status = /\b(\d{3})\b/.exec(message);
  if (status) return `HTTP ${status[1]}`;
  if (
    /(?:failed to fetch|networkerror|network request failed|fetch failed|load failed)/i.test(
      message,
    )
  )
    return "net error";
  return message.replace(/\s+/g, " ").slice(0, 160);
}

/**
 * The request a signer waits on, ended at `SIGN_PAGE_WAIT_MS` so a request that never answers cannot hold the page. The
 * wait is cleared either way, so nothing is left running after it, and an answer that arrives after the wait ran out is
 * dropped instead of settling a promise the page has already left (founder, 2026-12-14).
 */
export function withinSignWait<T>(request: Promise<T>, waitMs = SIGN_PAGE_WAIT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let waited = false;
    const timer = setTimeout(() => {
      waited = true;
      reject(new Error(SIGN_PAGE_SLOW));
    }, waitMs);
    // A rejection the page no longer listens to must not surface as an unhandled error of its own.
    request.catch(() => {});
    request.then(
      (value) => {
        clearTimeout(timer);
        // Writing the answer down costs nothing; the page reads what it left behind only on failure.
        traceSignStep("openSignLink", "answered");
        if (!waited) resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        traceSignStep("openSignLink", signStepDetail(error));
        if (!waited) reject(error);
      },
    );
  });
}

/**
 * A failed open, said in words a signer can act on. A wrong or missing token is never shown as a crash. The server's own
 * reason is kept when it has one, because it tells the signer what to do (a draft, a review, a missing send).
 */
export function signLinkProblem(e: unknown): string {
  const message = e instanceof Error ? e.message : "";
  if (!message) return LINK_PROBLEM;
  // The wait above running out is the page's own trouble, and says so in its own words.
  if (message.startsWith(SIGN_PAGE_SLOW)) return SIGN_PAGE_SLOW;
  // A request that never reached the server or a check that refused the values is the page's own trouble, never the
  // link's shape. The server's own plain reason below is what a signer can act on.
  if (
    /^\[\{/.test(message) ||
    /(?:expected|too_small|too_big|invalid_)/i.test(message) ||
    /(?:failed to fetch|networkerror|network request failed|fetch failed|load failed)/i.test(
      message,
    )
  )
    return LINK_PROBLEM;
  // A failed call the browser could not decode names the app's own trouble, never how the call was encoded.
  if (/seroval|serializ|could not be decoded/i.test(message))
    return "The agreement did not open just now. Try again in a moment.";
  return message;
}

export { LINK_PROBLEM };
