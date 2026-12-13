import { createServerFn } from "@tanstack/react-start";

import {
  CROWN_KEEPERS_ITEMS,
  SHOP_URL,
  mergeShelf,
  parseFeedText,
  priceText,
  shopTitle,
  type CrownKeepersItem,
} from "./crown-keepers";
import { matchColours, shopCards, swatches } from "./shop-cards";

/**
 * The Crown Keepers shop's products, read from the print-on-demand shop itself (founder, 2026-12-13): the founder saves
 * her Printify API token as `PRINTIFY_PRODUCT_FEED`, and this lists the products of the shop the site sells from every
 * two hours. A product she adds, a new price and a new mockup then land on `/store/cta` by themselves, without a deploy.
 *
 * The read is on the server because the token is a write key that must never reach a browser. It never throws and never
 * empties the shop: no token, a refused read or a shop with no products all leave the fixed shelf in place. The answer is
 * cached for two hours in the server's own memory, so a busy page asks the shop once.
 *
 * The Came Through Audio shop alone is read (founder, 2026-12-13). The same token also reads a TikTok shop; the sales
 * channel is what keeps a product of another shop off this site.
 *
 * Printify's id for a product is not the id the shop shows in its own product link (`/product/36021283`), and its first
 * image is not always the face the shop puts on the card. So one call lists the shop's products and their own page
 * numbers, and each product's page on merch.camethroughaudio.com is read for what the shop itself shows: the name, the
 * price beside it and the first picture. A link or a price found only in the shop's API is never drawn, so the site never
 * promises a price the shop does not take.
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

/** The shop's own pages, where each product's number and the price it shows live. */
export { SHOP_URL };

/** Printify lists 50 products a page at most; three pages cover a merch line of this size. */
const MAX_PAGES = 3;

/** Every product's page is read at once, a few at a time, so a big drop does not open fifty connections. */
const PAGE_WORKERS = 6;

type Cache = { feed: { items: CrownKeepersItem[]; url: string } | null; at: number };

// One read is shared across a warm server, so every request in the window shows the same shelf.
const cache = new Map<string, Cache>();
const inFlight = new Map<string, Promise<{ items: CrownKeepersItem[]; url: string } | null>>();

type Shop = { id: number; title?: string; sales_channel?: string };

/**
 * The value the founder saved, without the quotes a `.env` file wraps a key in (she saved `'eyJ0e…'`). The saved file is
 * never changed; the quotes are dropped here, because a Bearer token carrying them is refused with a 401.
 */
function savedValue(): string {
  const raw = process.env["PRINTIFY_PRODUCT_FEED"] ?? "";
  return raw.trim().replace(/^(['"])([\s\S]*)\1$/, "$2").trim();
}

/** The token, or null when the founder has not saved one yet. A pasted link is not a token. */
export function feedToken(): string | null {
  const token = savedValue();
  return token && !/^https?:\/\//i.test(token) ? token : null;
}

/**
 * The feed link (kept for a shop that serves a plain feed): a `http(s)` address in `PRINTIFY_PRODUCT_FEED` is read as it
 * is. The Printify token is not a link, so `feedToken()` takes that path instead.
 */
export function feedUrl(): string | null {
  const url = savedValue();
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
 * The shop's listed products, before their own pages are read: each one keeps its Printify id and its name, which is
 * enough to open its page on the shop.
 */
export function productsFromPage(page: unknown): { id: string; title: string }[] {
  const rows = page && typeof page === "object" ? ((page as { data?: unknown[] }).data ?? []) : [];
  const listed: { id: string; title: string }[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const product = row as { id?: unknown; title?: unknown; visible?: unknown };
    if (product.visible === false || typeof product.id !== "string") continue;
    listed.push({ id: product.id, title: typeof product.title === "string" ? product.title : "" });
  }
  return listed;
}

async function get(fetcher: typeof fetch, url: string, token: string | null): Promise<unknown> {
  const res = await fetcher(url, {
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`${url.replace(/\?.*$/, "")} answered ${res.status}`);
  return res.json();
}

async function getPage(fetcher: typeof fetch, url: string): Promise<string> {
  const res = await fetcher(url, {
    // The shop answers a request with no browser name slowly or not at all, so every page is read as the site reads it.
    headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; CameThroughAudio/1.0; +https://camethroughaudio.com)" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}

/**
 * The shop's own first page, which serves its whole catalogue: each product's name, page path, price and first mockup.
 * That one page is the whole read, so no product's own page is asked for by hand, and the price is the one the shop
 * shows rather than a range from Printify's API.
 */
async function readShopPages(fetcher: typeof fetch): Promise<CrownKeepersItem[]> {
  const cards = shopCards(await getPage(fetcher, SHOP_URL));
  // The colours, and each picture's check against them, are on each product's own page. Every page is read at once;
  // `allSettled` means one slow page never stops the others, and a page that does not arrive leaves its card without a
  // colour row rather than without a card.
  const lists = await Promise.allSettled(cards.map((card) => scannerPage(fetcher, `${SHOP_URL}${card.path}`)));
  const rows = await Promise.all(cards.map(async (card, i) => {
    const item = parseFeedText(
      JSON.stringify([
        {
          title: shopTitle(card.title || cardTitle(card.path)),
          price: priceText(card.price / 100),
          image: card.image,
          url: `${SHOP_URL}${card.path}`,
        },
      ]),
    )[0];
    if (!item) return null;
    const page = lists[i];
    const colors = page?.status === "fulfilled" ? page.value : [];
    // The card shows the colour on its own picture, and its colour row starts on the same colour, so the picture under
    // the row is the garment the card shows.
    const pictured = colors.filter((c) => c.image);
    const picture = pictured.length ? colorFace(card.image, pictured[0]!.image as string) : card.image;
    const row = pictured.length > 1 ? [...pictured, ...colors.filter((c) => !c.image)] : colors;
    const cardItem: CrownKeepersItem = { ...item, id: card.id, image: picture, ...(row.length > 1 ? { colors: row } : {}) };
    return cardItem;
  }));
  return rows.flatMap((item) => (item ? [item] : []));
}

/** The card's own picture with the face of a colour: the card's size on the same product and colour. */
function colorFace(card: string, face: string): string {
  try {
    const own = new URL(card);
    const next = new URL(face);
    const parts = own.pathname.split("/");
    const at = parts.indexOf("mockup");
    const nextParts = next.pathname.split("/");
    if (at >= 0 && nextParts.length > at + 2) {
      own.pathname = [...parts.slice(0, at + 1), ...nextParts.slice(at + 1, at + 3), ...parts.slice(at + 3)].join("/");
    }
    own.search = next.search;
    return own.toString();
  } catch {
    return card;
  }
}

/** A product page's colours, each picture kept only when it shows that colour; the page's names when it has one colour. */
async function scannerPage(fetcher: typeof fetch, url: string) {
  const page = swatches(await getPage(fetcher, url));
  return page.length > 1 ? matchColours(page) : page;
}

/** The name in a product's page path, when the shop's own list gives it none (`…/crown-keepers-youth-t-shirt`). */
function cardTitle(path: string): string {
  const slug = path.split("/").filter(Boolean).at(-1) ?? "";
  return slug ? slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Crown Keepers";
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

/** The shop's every product through the Printify API and its own pages, or null when it cannot be read in full. */
async function readPrintify(token: string, fetcher: typeof fetch) {
  try {
    const shop = shopFromList(await get(fetcher, `${PRINTIFY_API}/shops.json`, token));
    if (!shop) {
      console.error(`Crown Keepers feed: the token reads no "${PRINTIFY_CHANNEL}" shop; the fixed shelf stays.`);
      return null;
    }
    const rows: { id: string; title: string }[] = [];
    let complete = false;
    for (let page = 1; page <= MAX_PAGES && !complete; page += 1) {
      const body = (await get(fetcher, `${PRINTIFY_API}/shops/${shop.id}/products.json?limit=50&page=${page}`, token)) as {
        last_page?: unknown;
        next_page_url?: unknown;
      };
      rows.push(...productsFromPage(body));
      // Printify says which page is the last one; without it, the read ends when there is no next page.
      complete = typeof body?.last_page === "number" ? page >= body.last_page : !body?.next_page_url;
    }
    if (!complete) {
      // Half a shop would look like a product was taken off the site, so a partial read changes nothing.
      console.error("Crown Keepers feed: the shop lists more products than three pages; the fixed shelf stays.");
      return null;
    }
    if (!rows.length) {
      console.error("Crown Keepers feed: the shop has no products; the fixed shelf stays.");
      return null;
    }
    // The shop's own page draws every product with its price and card, so that is what the site shows.
    const items = await readShopPages(fetcher);
    if (!items.length) {
      console.error("Crown Keepers feed: the shop's page holds no product; the fixed shelf stays.");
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

