import { createServerFn } from "@tanstack/react-start";

import { CROWN_KEEPERS_ITEMS, mergeShelf, parseFeedText, productUrl, type CrownKeepersItem } from "./crown-keepers";

/**
 * The Crown Keepers shop's products, read from the print-on-demand shop itself (founder, 2026-12-13): the founder saves
 * her Printify API token as `PRINTIFY_PRODUCT_FEED`, and this lists the products of the shop the site sells from every
 * two hours. A product she adds, a new price and a new mockup then land on `/store/cta` by themselves, without a deploy.
 *
 * The read is on the server because the token is a write key that must never reach a browser. It never throws and never
 * empties the shop: no token, a refused read or a shop with no products all leave the fixed shelf in place. The answer is
 * cached for two hours in the server's own memory, so a busy page asks the shop once.
 *
 * Printify's id for a product is not the id the live shop shows in its own product link (`/product/36021283`), so a
 * product is matched to a card by its title: one that names a card the site lists updates that card, and a product the
 * site does not list is left off rather than drawn with a link the shop does not answer.
 */

/** How long a read of the shop counts (founder, 2026-12-13: check the shop every two hours). */
export const MERCH_FEED_TTL_MS = 2 * 60 * 60 * 1000;

/** Printify's API. */
export const PRINTIFY_API = "https://api.printify.com/v1";

/**
 * The shop the site sells from, found by its sales channel on 2026-12-13: the storefront is the shop that
 * merch.camethroughaudio.com shows. The same token also reads a TikTok shop and a disconnected draft shop, so the channel
 * is what keeps a product of another shop off this site.
 */
export const PRINTIFY_CHANNEL = "storefront";

/** Printify lists 50 products a page at most; three pages cover a merch line of this size. */
const MAX_PAGES = 3;

type Cache = { feed: { items: CrownKeepersItem[]; url: string } | null; at: number };

// One read is shared across a warm server, so every request in the window shows the same shelf.
const cache = new Map<string, Cache>();
const inFlight = new Map<string, Promise<{ items: CrownKeepersItem[]; url: string } | null>>();

type Shop = { id: number; title?: string; sales_channel?: string };

/** The token, or null when the founder has not saved one yet. A pasted link is not a token. */
export function feedToken(): string | null {
  const token = (process.env["PRINTIFY_PRODUCT_FEED"] ?? "").trim();
  return token && !/^https?:\/\//i.test(token) ? token : null;
}

/**
 * The feed link (kept for a shop that serves a plain feed): a `http(s)` address in `PRINTIFY_PRODUCT_FEED` is read as it
 * is. The Printify token is not a link, so `feedToken()` takes that path instead.
 */
export function feedUrl(): string | null {
  const url = (process.env["PRINTIFY_PRODUCT_FEED"] ?? "").trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

/** A feed as the page draws it, or null when it holds no product. */
export function feedFromText(text: string): CrownKeepersItem[] | null {
  const items = parseFeedText(text);
  return items.length ? items : null;
}

/** The storefront shop from Printify's shop list. */
export function shopFromList(shops: unknown): Shop | null {
  if (!Array.isArray(shops)) return null;
  const shop = shops.find((s): s is Shop => Boolean(s) && typeof s === "object" && (s as Shop).sales_channel === PRINTIFY_CHANNEL);
  return shop && typeof shop.id === "number" ? shop : null;
}

/**
 * The shop's products as cards. Each one takes its id from its title, so it joins the card with that name; a hidden
 * product is skipped and a product the site does not list (no card with its name) is left off, because the site cannot
 * know the shop's product number for it.
 */
export function productsFromPage(page: unknown): CrownKeepersItem[] {
  const rows = page && typeof page === "object" ? ((page as { data?: unknown[] }).data ?? []) : [];
  const items: CrownKeepersItem[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const product = row as { id?: unknown; title?: unknown; visible?: unknown; images?: { src?: unknown }[] };
    if (product.visible === false) continue;
    const item = parseFeedText(
      JSON.stringify([
        {
          title: product.title,
          // The first mockup the owner put on the product, so the card shows the face she chose.
          image: product.images?.[0]?.src,
          url: product.id ? productUrl(String(product.id)) : "",
        },
      ]),
    )[0];
    if (item) items.push(item);
  }
  return items;
}

async function get(fetcher: typeof fetch, url: string, token: string): Promise<unknown> {
  const res = await fetcher(url, {
    headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`Printify answered ${res.status} for ${url.replace(/\?.*$/, "")}`);
  return res.json();
}

async function readFeedUrl(url: string, fetcher: typeof fetch): Promise<{ items: CrownKeepersItem[]; url: string } | null> {
  try {
    const res = await fetcher(url, {
      headers: { accept: "application/json, text/csv;q=0.9, */*;q=0.5" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      console.error(`Crown Keepers feed: the shop answered ${res.status}; the fixed shelf stays.`);
      return null;
    }
    const items = feedFromText(await res.text());
    if (!items) {
      console.error("Crown Keepers feed: the shop's answer held no products; the fixed shelf stays.");
      return null;
    }
    return { items, url };
  } catch (error) {
    console.error("Crown Keepers feed: the shop could not be read; the fixed shelf stays:", (error as Error).message);
    return null;
  }
}

/** The shop's every product through the Printify API, or null when it cannot be read in full. */
async function readPrintify(token: string, fetcher: typeof fetch) {
  try {
    const shop = shopFromList(await get(fetcher, `${PRINTIFY_API}/shops.json`, token));
    if (!shop) {
      console.error(`Crown Keepers feed: the token reads no "${PRINTIFY_CHANNEL}" shop; the fixed shelf stays.`);
      return null;
    }
    const items: CrownKeepersItem[] = [];
    let complete = false;
    for (let page = 1; page <= MAX_PAGES && !complete; page += 1) {
      const body = (await get(fetcher, `${PRINTIFY_API}/shops/${shop.id}/products.json?limit=50&page=${page}`, token)) as {
        last_page?: unknown;
        next_page_url?: unknown;
      };
      items.push(...productsFromPage(body));
      // Printify says which page is the last one; without it, the read ends when there is no next page.
      complete = typeof body?.last_page === "number" ? page >= body.last_page : !body?.next_page_url;
    }
    if (!complete) {
      // Half a shop would look like a product was taken off the site, so a partial read changes nothing.
      console.error("Crown Keepers feed: the shop lists more products than three pages; the fixed shelf stays.");
      return null;
    }
    if (!items.length) {
      console.error("Crown Keepers feed: the shop has no products; the fixed shelf stays.");
      return null;
    }
    return { items, url: `${PRINTIFY_API}/shops/${shop.id}` };
  } catch (error) {
    console.error("Crown Keepers feed: the shop could not be read; the fixed shelf stays:", (error as Error).message);
    return null;
  }
}

/** The shop, read no more than once every two hours; a failed read leaves the previous one in place. */
export async function currentFeed(fetcher: typeof fetch = fetch, now = Date.now()) {
  const url = feedUrl();
  const token = feedToken();
  const key = url ?? token;
  if (!key) return null;
  const hit = cache.get(key);
  if (hit && now - hit.at < MERCH_FEED_TTL_MS) return hit.feed;
  const running = inFlight.get(key);
  if (running) return running;

  const read = (url ? readFeedUrl(url, fetcher) : readPrintify(token as string, fetcher)).then((feed) => {
    // A refused read keeps the last good feed, so one bad hour never changes the page, and the next read waits two hours.
    const kept = feed ?? hit?.feed ?? null;
    cache.set(key, { feed: kept, at: now });
    inFlight.delete(key);
    return kept;
  });
  inFlight.set(key, read);
  return read;
}

/**
 * The shelf the Merch tab draws: the shop's own products when the feed is read, the fixed shelf otherwise. It is a plain
 * server function so the route's loader fills it before the page prints, and the first picture the visitor sees is the
 * right one.
 */
export const getMerchShelf = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ items: CrownKeepersItem[]; live: boolean; url: string | null; unlisted: number }> => {
    const feed = await currentFeed();
    const merged = mergeShelf(CROWN_KEEPERS_ITEMS, feed?.items ?? []);
    // A product the site does not list is reported once, so a new drop can be added without hunting for it.
    const unlisted = (feed?.items ?? []).filter((item) => !merged.some((row) => row.id === item.id)).length;
    if (unlisted) {
      console.warn(
        `Crown Keepers feed: ${unlisted} product(s) of the shop are not listed on the site, so they are not drawn. Add each one to the shelf when the shop's own link is known.`,
      );
    }
    return { items: merged, live: Boolean(feed), url: feed?.url ?? null, unlisted };
  },
);
