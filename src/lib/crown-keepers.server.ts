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
 * The price a card shows: the exact retail price of the product's lowest enabled variant (founder, 2026-12-14), as
 * Printify's own `price` in cents reads in dollars — `$47.77`, `$42.00`, `$19.99`. It is never `cost`, a suggested or
 * recommended price, or the price of a variant the store has disabled.
 *
 * The merchant sets these prices in the Printify Pop-Up Store, so the card and merch.camethroughaudio.com show one price.
 * A variant that carries a price is a variant the store sells; only an explicit `is_enabled: false` is left out.
 */
export function productPrice(lowestCents: number): string {
  return lowestCents > 0 ? priceText(lowestCents / 100) : "";
}

/** One Printify variant: its exact retail price, its choice (colour, size) as option numbers, and whether it sells. */
type Variant = { price?: unknown; options?: unknown; is_enabled?: unknown; is_available?: unknown };

/** A variant the store sells: switched on, carrying a price, and not flagged out of stock. */
const enabled = (variant: Variant) =>
  variant?.is_enabled !== false && variant?.is_available !== false && Number(variant?.price) > 0;

/** The numbers a variant's choice carries, in Printify's order (colour first, then size). */
const choice = (variant: Variant) => (Array.isArray(variant.options) ? variant.options.map(String) : []);

/** The colour choices of a product page, in the shop's own order: its numbers, with the label the page gives each. */
function pageColours(page: string): Record<string, unknown>[] {
  const text = page.split("\\").join("");
  const at = text.indexOf('"type":"color"');
  if (at < 0) return [];
  const open = text.indexOf("[", text.indexOf('"items"', at));
  const close = text.indexOf("]", open);
  if (open < 0 || close < 0 || close - open > 6000) return [];
  return [...text.slice(open, close).matchAll(/"externalId":"?(\d+)"?[\s\S]{0,80}?"label":"([^"]+)"/g)].map((m) => ({
    externalId: m[1] as string,
    label: m[2] as string,
  }));
}

/**
 * Printify's products as cards: every product the shop shows, with its own name, price, link number and default picture.
 * A product the shop hides, or one with no name and no picture, is left out; a product that carries no id, no
 * publication flag, no price or no picture is no card either, so a half-read product never shows a wrong price.
 */
/**
 * A product's variants that the store sells, each with the colour its choice names. The card's price and each colour's
 * price are the lowest of these, so a disabled variant can never set a price.
 */
function enabledVariants(variants: Variant[], colours: Record<string, unknown>[]): { colour: string; price: number }[] {
  const byNumber = new Map(colours.map((c) => [String(c["externalId"]), String(c["label"] ?? "")]));
  const known = new Set([...byNumber.values()]);
  return variants
    .filter(enabled)
    .map((variant) => ({ choice: choice(variant), price: Number(variant.price) }))
    // Printify's option number names the colour; a page that lists the colour under another number names it by its
    // label in the variant's own title (`5XL / Black`).
    .map(({ choice: numbers, price }) => ({ colour: byNumber.get(String(numbers[0] ?? "")) ?? "", price }))
    .filter((row) => row.price > 0)
    .map((row) => ({ ...row, colour: known.has(row.colour) || !known.size ? row.colour : "" }));
}

export function printifyItems(products: PrintifyProduct[], colours: Record<string, unknown>[] = []): CrownKeepersItem[] {
  const items: CrownKeepersItem[] = [];
  for (const product of products) {
    if (!product || typeof product !== "object") continue;
    if (product.visible === false) continue;
    const title = typeof product.title === "string" ? product.title.trim() : "";
    const image = productPicture(product);
    if (!title && !image) continue;
    if (typeof product.id !== "string" || typeof product.visible !== "boolean") continue;
    const variants = (Array.isArray(product.variants) ? product.variants : []) as Variant[];
    const rows = enabledVariants(variants, colours);
    // A product with no enabled price is not drawn: a card with no price, or with a price of another product, is a bug.
    const lowest = rows.reduce((low, row) => Math.min(low, row.price), Infinity);
    if (!Number.isFinite(lowest)) continue;
    const external = (product.external ?? {}) as { id?: unknown };
    const linkId = typeof external.id === "string" && /^\d+$/.test(external.id) ? external.id : product.id;
    // Each colour's own lowest price, so the quick view shows the price of the colour a shopper picks.
    const byColour = new Map<string, number>();
    for (const row of rows)
      if (row.colour) byColour.set(row.colour, Math.min(byColour.get(row.colour) ?? Infinity, row.price));
    items.push({
      id: product.id,
      title: shopTitle(title || "Crown Keepers"),
      price: productPrice(lowest),
      href: productUrl(linkId),
      ...(image ? { image } : {}),
      category: merchCategory(title || "Crown Keepers"),
      colourPrices: Object.fromEntries([...byColour].map(([name, cents]) => [name, priceText(cents / 100)])),
    });
  }
  return items;
}

/**
 * Drops every price read before now, so the next visit reads Printify and the shop again instead of a saved copy. Each
 * read also drops the copies itself, so a corrected price on the shop shows at once (founder, 2026-12-14).
 */
export function clearPriceCache() {
  cache.clear();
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

/**
 * A feed as the page draws it, or null when it holds no product. Every price paid before this read is dropped, so a
 * corrected price on the shop shows at once and a saved older copy never holds the page (founder, 2026-12-14).
 */
export function feedFromText(text: string): CrownKeepersItem[] | null {
  cache.clear();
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
async function readPage(fetcher: typeof fetch, item: CrownKeepersItem, html: string): Promise<CrownKeepersItem> {
  try {
    // The page was read for the card's colours; a card with no page reads it now, and one that still fails keeps its card.
    if (!html) html = await getPage(fetcher, productUrl(productIdOf(item.href) || item.id));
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
    // The shop's own pages are read once each: they name the colours in the shop's order, which gives every card its
    // colours, its colour prices and the quick view's circles and pictures.
    const pages = await fewAtATime(rows, async (row) => {
      try {
        const external = (row.external ?? {}) as { id?: unknown };
        const link = typeof external.id === "string" && /^\d+$/.test(external.id) ? external.id : String(row.id);
        return await getPage(fetcher, productUrl(link));
      } catch {
        // An unread page leaves its card its own price and no circles, and never removes it.
        return "";
      }
    });
    // Printify holds the exact retail price and the picture the shop shows; the page names the colours.
    const listed = rows.map((row, at) => printifyItems([row], pageColours(pages[at] ?? ""))).flat();
    if (!listed.length) {
      console.error("Crown Keepers feed: the shop's products hold no enabled price; the fixed shelf stays.");
      return null;
    }
    const items = await fewAtATime(listed, (item, at) => readPage(fetcher, item, pages[at] ?? ""));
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

