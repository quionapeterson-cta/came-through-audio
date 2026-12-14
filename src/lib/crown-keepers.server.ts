import { createServerFn } from "@tanstack/react-start";

import {
  CROWN_KEEPERS_ITEMS,
  SHOP_URL,
  colourGallery,
  pagePictures,
  pageSizes,
  merchCategory,
  mergeShelf,
  parseFeedText,
  priceText,
  productIdOf,
  productUrl,
  shopTitle,
  sizedMockup,
  type CrownKeepersItem,
  type MerchColor,
} from "./crown-keepers";
import { swatches } from "./shop-cards";

/**
 * The Crown Keepers shop's products, read from Printify itself (founder, 2026-12-13; prices 2026-12-13): the founder
 * saves her Printify API token as `PRINTIFY_PRODUCT_FEED`, and this lists the products of the shop the site sells from
 * every two hours. A product she adds, a new price and a new mockup then land on `/store/cta` by themselves, without a
 * deploy.
 *
 * Printify's price is the real price (founder, 2026-12-13): it is what a buyer is charged. The card price, the lowest of
 * the product's prices, is read from Printify and kept in step with it, so a price the founder changes in Printify is on
 * the cards at the next read. This is a note for the people who keep the site: nothing about the store's supplier is
 * said on the page.
 *
 * The read is on the server because the token is a write key that must never reach a browser. It never throws and never
 * empties the shop: no token, a refused read or a shop with no products all leave the fixed shelf in place. The answer is
 * cached for two hours in the server's own memory, so a busy page asks the shop once.
 *
 * The Came Through Audio shop alone is read (founder, 2026-12-13). The same token also reads a TikTok shop; the sales
 * channel is what keeps a product of another shop off this site. A product the shop hides is not drawn.
 *
 * The picture is the product's default mockup, which is the photo the shop shows on its own card. Printify's id for a
 * product is not the id the shop shows in its own product link (`/product/36021283`), so the link's number is read from
 * Printify's `external.id`.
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

/** One product as Printify lists it: the fields the cards need, and nothing else. */
export type PrintifyProduct = {
  id?: unknown;
  title?: unknown;
  visible?: unknown;
  images?: unknown;
  variants?: unknown;
  external?: unknown;
  blueprints?: unknown;
  print_providers?: unknown;
};

/** The default mockup's address, or its first mockup when Printify marks none. Empty when the product has none. */
function productPicture(product: PrintifyProduct): string {
  const images = (Array.isArray(product.images) ? product.images : []) as { src?: unknown; is_default?: unknown }[];
  const own = images.filter((image) => image && typeof image === "object" && typeof image.src === "string" && image.src.trim());
  const chosen = own.find((image) => image.is_default === true) ?? own[0];
  return chosen ? String(chosen.src).trim() : "";
}

/**
 * The price a card shows: the price of the product's first variant, which is the choice the shop's own page opens on, with
 * `+N` when it has more prices (`$19.99 +8`), and nothing when Printify lists no price.
 *
 * It is the first variant, not the lowest (founder, 2026-12-14): Printify's variants run over every colour and size, and a
 * clearance size or a single colour can sit far below the rest. The lowest showed the eagle tee at $12.90 and the pure
 * tee at $20.91 while the shop charges $19.99 and $22.99, so a card must read the variant the shop opens on.
 */
export function productPrice(price: number, others: number): string {
  if (!(price > 0)) return "";
  return `${priceText(price / 100)}${others > 0 ? ` +${others}` : ""}`;
}

/**
 * Printify's products as cards: every product the shop shows, with its own name, price, link number and default picture.
 * A product the shop hides, or one with no name and no picture, is left out; a product that carries no id, no
 * publication flag, no price or no picture is no card either, so a half-read product never shows a wrong price.
 */
export function printifyItems(products: PrintifyProduct[]): CrownKeepersItem[] {
  const items: CrownKeepersItem[] = [];
  for (const product of products) {
    if (!product || typeof product !== "object") continue;
    if (product.visible === false) continue;
    const title = typeof product.title === "string" ? product.title.trim() : "";
    const image = productPicture(product);
    if (!title && !image) continue;
    if (typeof product.id !== "string" || typeof product.visible !== "boolean") continue;
    const variants = (Array.isArray(product.variants) ? product.variants : []) as { price?: unknown }[];
    const prices = variants.map((variant) => Number(variant?.price)).filter((price) => Number.isFinite(price) && price > 0);
    const first = prices[0] ?? 0;
    // A product with no price is not drawn: a card with no price, or with a price of another product, is a bug.
    if (!(first > 0)) continue;
    const others = new Set(prices).size - 1;
    const external = (product.external ?? {}) as { id?: unknown };
    const linkId = typeof external.id === "string" && /^\d+$/.test(external.id) ? external.id : product.id;
    items.push({
      id: product.id,
      title: shopTitle(title || "Crown Keepers"),
      price: productPrice(first, others),
      href: productUrl(linkId),
      ...(image ? { image } : {}),
      category: merchCategory(title || "Crown Keepers"),
    });
  }
  return items;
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

/** A run of tasks, a few at a time, so a big drop does not open thirty connections at once. */
async function fewAtATime<T, R>(list: T[], worker: (item: T, at: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let next = 0;
  const run = async () => {
    while (next < list.length) {
      const at = next;
      next += 1;
      out[at] = await worker(list[at] as T, at);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PAGE_WORKERS, list.length) }, run));
  return out;
}

/**
 * The colours, sizes and pictures a card's quick view offers, read from the product's page on the shop beside the Printify
 * read. The shop's own product list gives no colour, so every colour with the shop's name and its swatch comes from there,
 * in the shop's order, and a colour the shop marks out of stock is left out. A page that does not arrive leaves its card
 * without circles and never without a card.
 */
async function readPage(fetcher: typeof fetch, item: CrownKeepersItem): Promise<CrownKeepersItem> {
  try {
    const html = await getPage(fetcher, productUrl(productIdOf(item.href) || item.id));
    const page = swatches(html);
    const inStock = page.filter((c) => !/out of stock/i.test(c.name));
    // The quick view shows the card's own picture first, so a visitor sees what they tapped, and each colour carries
    // its own pictures for its thumbnails.
    const card = item.image ? sizedMockup(item.image) : "";
    const byColour = colourGallery(html);
    const coloursWithPictures = inStock.map((c) => {
      // A colour with one picture only has nothing to filter, so it draws no row and keeps the card's picture.
      const own = byColour.get(c.name) ?? [];
      const images = own.length > 1 ? own : [];
      return images.length ? { name: c.name, hex: c.hex, ...(c.image ? { image: images[0] } : {}), images } : { name: c.name, hex: c.hex };
    });
    // A colour the page names no swatch for draws no circle of its own; its own first picture goes to a colour with no
    // picture of its own, so every swatch opens on a picture of itself.
    const named = new Set(inStock.map((c) => c.name));
    const spare = [...byColour].filter(([name]) => !named.has(name)).flatMap(([, images]) => images);
    const withPictures: MerchColor[] = coloursWithPictures.map((color: MerchColor) => {
      if (color.images?.length) return color;
      const own = spare.shift();
      return own ? { ...color, images: [own] } : color;
    });
    // A row of one has nothing to compare, so it is not drawn.
    const colors = withPictures.length > 1 ? withPictures : undefined;
    const sizes = pageSizes(html);
    // The product's own pictures, the card's first, so a colour with no list of its own still has one to show.
    const all = pagePictures(html);
    const pictures = card ? [card, ...all.filter((url) => url !== card)] : all;
    return { ...item, ...(colors ? { colors } : {}), ...(sizes.length ? { sizes } : {}), ...(pictures.length > 1 ? { images: pictures } : {}) };
  } catch (error) {
    console.warn(`Crown Keepers colours: ${item.href} could not be read; its card draws no circles:`, (error as Error).message);
    return item;
  }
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
    const rows: PrintifyProduct[] = [];
    let complete = false;
    for (let page = 1; page <= MAX_PAGES && !complete; page += 1) {
      const body = (await get(fetcher, `${PRINTIFY_API}/shops/${shop.id}/products.json?limit=50&page=${page}`, token)) as {
        last_page?: unknown;
        next_page_url?: unknown;
        data?: unknown;
      };
      rows.push(...((Array.isArray(body?.data) ? body.data : []) as PrintifyProduct[]));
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
    // Printify holds the real price and the picture the shop shows, and the shop's own pages hold the colours.
    const listed = printifyItems(rows);
    if (!listed.length) {
      console.error("Crown Keepers feed: the shop's products hold no price or picture; the fixed shelf stays.");
      return null;
    }
    const items = await fewAtATime(listed, (item) => readPage(fetcher, item));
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

