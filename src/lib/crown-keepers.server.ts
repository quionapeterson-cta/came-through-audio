import { createServerFn } from "@tanstack/react-start";

import { CROWN_KEEPERS_ITEMS, mergeShelf, parseFeedText, type CrownKeepersItem } from "./crown-keepers";

/**
 * The Crown Keepers shop's product feed (founder, 2026-12-13): the founder saves the feed link from the print-on-demand
 * shop as `PRINTIFY_PRODUCT_FEED`, and this reads it every two hours. A product the founder adds, a new price and a new
 * mockup then land on `/store/cta` by themselves, without a deploy and without typing anything into the product manager.
 *
 * The read is on the server because the shop can refuse a plain browser. It never throws and never empties the shop: no
 * link, a refused read or a feed with no products all leave the fixed shelf in place. The answer is cached for two hours
 * in the server's own memory, so a busy page asks the shop once, and the browser keeps the last good copy as well.
 */

/** How long a read of the shop counts (founder, 2026-12-13: check the shop every two hours). */
export const MERCH_FEED_TTL_MS = 2 * 60 * 60 * 1000;

type Cache = { feed: { items: CrownKeepersItem[]; url: string } | null; at: number };

// One read is shared across a warm server, so every request in the window shows the same shelf.
const cache = new Map<string, Cache>();
const inFlight = new Map<string, Promise<{ items: CrownKeepersItem[]; url: string } | null>>();

/** The feed link, or null when the founder has not saved one yet. */
export function feedUrl(): string | null {
  const url = (process.env["PRINTIFY_PRODUCT_FEED"] ?? "").trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

/** A feed as the page draws it, or null when it holds no product. */
export function feedFromText(text: string): CrownKeepersItem[] | null {
  const items = parseFeedText(text);
  return items.length ? items : null;
}

async function readFeed(url: string, fetcher: typeof fetch): Promise<{ items: CrownKeepersItem[]; url: string } | null> {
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

/** The feed, read no more than once every two hours; a failed read leaves the previous one in place. */
export async function currentFeed(fetcher: typeof fetch = fetch, now = Date.now()) {
  const url = feedUrl();
  if (!url) return null;
  const hit = cache.get(url);
  if (hit && now - hit.at < MERCH_FEED_TTL_MS) return hit.feed;
  const running = inFlight.get(url);
  if (running) return running;

  const read = readFeed(url, fetcher).then((feed) => {
    // A refused read keeps the last good feed, so one bad hour never changes the page, and the next read waits two hours.
    const kept = feed ?? hit?.feed ?? null;
    cache.set(url, { feed: kept, at: now });
    inFlight.delete(url);
    return kept;
  });
  inFlight.set(url, read);
  return read;
}

/**
 * The shelf the Merch tab draws: the shop's feed when it has products, the fixed shelf otherwise. It is a plain server
 * function so the route's loader fills it before the page prints, and the first picture the visitor sees is the right one.
 */
export const getMerchShelf = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ items: CrownKeepersItem[]; live: boolean; url: string | null }> => {
    const feed = await currentFeed();
    return {
      items: mergeShelf(CROWN_KEEPERS_ITEMS, feed?.items ?? []),
      live: Boolean(feed),
      url: feed?.url ?? null,
    };
  },
);
