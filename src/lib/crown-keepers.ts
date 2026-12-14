/**
 * Crown Keepers official merch (founder, 2026-12-13): the label's own print-on-demand line on Printify, sold beside CTA
 * Roster Beats on `/store/cta` -> Merch. A beat upload stays a beat, so the merch is a list here, not a store row.
 *
 * The shop address is the Printify store's public page, each item opens its own product page with its own mockup, and
 * nothing here is a beat, a price tier or a checkout: the header's call to action leaves the site in a new tab, so no
 * licensing or Stripe code is touched.
 *
 * The list below is the picture the site shows until the shop's product feed arrives (founder, 2026-12-13). When the
 * founder saves the feed link as `PRINTIFY_PRODUCT_FEED`, `crown-keepers.server.ts` reads it every two hours and the page
 * draws the shop's own titles, prices, links and mockups; this list is the fallback, so the shop never goes blank.
 */
export const CROWN_KEEPERS_NAME = "Crown Keepers";

/** The live Crown Keepers store on the label's own domain (founder, 2026-12-13). */
export const CROWN_KEEPERS_URL = "https://merch.camethroughaudio.com";

/** The line the merch banner carries. */
export const CROWN_KEEPERS_MOTTO = "Don't let 'em knock you out your crown... nah... Neva dat...";

export type CrownKeepersItem = {
  id: string;
  title: string;
  /** The listed price, as the shop shows it. */
  price: string;
  /** The item's own product page; empty shows the store until the founder pastes the product link. */
  href: string;
  /** A mockup picture's address; empty draws the item's initials instead. */
  image?: string;
  /** Only used to pick the placeholder, when a product has no mockup. */
  kind?: "journal" | "shirt" | "sticker" | "hat" | "mug";
  /** The colours the shop offers now, in its own order; empty when the product has no colour choice. */
  colors?: MerchColor[];
  /** The sizes the shop lists, when they can be read; empty when they cannot. */
  sizes?: string[];
  /** The product's own words about itself, when the shop has them. */
  description?: string;
  /** Every picture of the product, its card picture first; empty when only the card picture is known. */
  images?: string[];
  /** How many thumbnails the quick view draws at most, one per angle, so a colour never overflows its row. */
  thumbnails?: number;
  /** What the item is, from its own name, so the Merch grid can lead with clothing. */
  category?: MerchCategory;
  /**
   * Each colour's exact price, by the shop's name for it (`{ Black: "$19.99" }`), read from the lowest enabled variant of
   * that colour, so the quick view shows the price a shopper actually pays (founder, 2026-12-14).
   */
  colourPrices?: Record<string, string>;
};

/**
 * The groups the Merch grid leads with (founder, 2026-12-13): clothing first, in this order, then everything else, so a
 * visitor looking for a tee finds one above the mugs and journals. A product joins a group by its own name. The founder
 * asked for the pills as All, T-Shirts, Hoodies, Hats, Accessories, which is also the grid's order.
 */
export type MerchCategory = "hoodie" | "tshirt" | "hat" | "accessory";

/** The groups in the order the grid shows them, with the name each filter pill carries. */
export const MERCH_CATEGORIES: { value: MerchCategory; label: string }[] = [
  { value: "tshirt", label: "T-Shirts" },
  { value: "hoodie", label: "Hoodies" },
  { value: "hat", label: "Hats" },
  { value: "accessory", label: "Accessories" },
];

/**
 * What a product is, read from the shop's own name for it: a hoodie, sweatshirt or pullover is a hoodie; a tee, t-shirt
 * or shirt is a T-shirt; a hat, cap or beanie is a hat; every other product is an accessory. A name that says two things
 * (a hat tee) counts as the garment it is worn as, which is the first of these that the name carries.
 */
export function merchCategory(title: string): MerchCategory {
  const name = title.toLowerCase();
  if (/\b(hoodie|hoody|sweatshirt|pullover|crewneck|sweater)\b/.test(name)) return "hoodie";
  if (/\b(tee|t-shirt|tshirt|shirt|top)\b/.test(name)) return "tshirt";
  if (/\b(hat|cap|beanie|snapback|headwear)\b/.test(name)) return "hat";
  return "accessory";
}

/** The grid's order: hoodies and sweatshirts, then T-shirts, then hats, then every accessory. */
const CATEGORY_ORDER: MerchCategory[] = ["hoodie", "tshirt", "hat", "accessory"];

/**
 * The items in the grid's order, clothing first and the shop's own order kept inside each group. The items themselves
 * are not changed, so a card keeps its own price, picture and colours.
 */
export function byCategory<T extends { title: string; category?: MerchCategory }>(items: T[]): T[] {
  const rank = (item: T) => CATEGORY_ORDER.indexOf(item.category ?? merchCategory(item.title));
  return items
    .map((item, at) => ({ item, at }))
    .sort((a, b) => rank(a.item) - rank(b.item) || a.at - b.at)
    .map((row) => row.item);
}

/** One colour a product offers: the shop's name for it, the swatch it draws, and the picture of that colour. */
export type MerchColor = {
  name: string;
  hex: string;
  image?: string;
  /** Every picture of this colour, its card picture first, kept for the quick view's own thumbnails. */
  images?: string[];
};

/**
 * The order the shop shows (read from https://merch.camethroughaudio.com/products on 2026-12-14): every product the shop
 * lists, newest first, as the shop's own page lists them. A product the feed adds joins here by its id.
 */
const SHELF_ORDER = [
  "eagle-tee",
  "pure-tee",
  "gold-logo-tee",
  "drip-tee",
  "crown-hoodie",
  "toddler-tee",
  "adult-graphic-tee",
  "coffee-mug",
  "hardcover-journal",
  "graphic-tee",
  "vinyl-sticker-sheet",
  "snapback-hat",
];

type ShelfItem = Omit<CrownKeepersItem, "id" | "href"> & { key: string; productId: string };

/**
 * The live products on the Crown Keepers store, read at https://merch.camethroughaudio.com on 2026-12-13. Each item opens
 * its own product page, and the picture is that product's own mockup, so a click lands on the item and not the shop front.
 * Each link is the product's own page address, so it still opens after the shop changes an id.
 *
 * The price is what the shop's own page shows beside the product's name (the first choice it opens on) — the read of
 * 2026-12-14, all twelve products the shop lists: eagle tee $19.99, pure tee $22.99, gold logo tee $28.99, drip tee
 * $40.00, hoodie $47.77, toddler tee $28.45, adult graphic tee $36.80, mug $13.99, journal $16.99, youth tee $42.00,
 * sticker sheet $4.99, snapback $40.00. The mockups are the face the shop puts on each card. The feed replaces both
 * with the shop's current values every two hours.
 */
const SHELF: ShelfItem[] = [
  {
    key: "eagle-tee",
    productId: "36069760",
    title: "Crown Keeper Eagle and Crown Legacy T-Shirt",
    price: "$19.99",
    image: mockupUrl("6b1ee82cd0457a9bad020b8e/105241/100615/crown-keeper-eagle-and-crown-legacy-t-shirt"),
    kind: "shirt",
  },
  {
    key: "pure-tee",
    productId: "36059121",
    title: "Pure T-Shirt",
    price: "$22.99",
    image: mockupUrl("6b1eac0362b2073f7802dc39/38189/97992/pure-t-shirt-heart-brain-coherence-awareness-tee"),
    kind: "shirt",
  },
  {
    key: "gold-logo-tee",
    productId: "36058731",
    title: "Crown Keepers Classic Logo T-Shirt",
    price: "$28.99",
    image: mockupUrl("6b1eabb9f93b4642f90a2877/38192/97992/crown-keepers-classic-logo-t-shirt-gold-design"),
    kind: "shirt",
  },
  {
    key: "drip-tee",
    productId: "36058661",
    title: "We Keep the Drip Graphic T-Shirt",
    price: "$40.00",
    image: mockupUrl("6b1eabf4f93b4642f90a2893/79083/98446/we-keep-the-drip-graphic-t-shirt-crown-keepers"),
    kind: "shirt",
  },
  {
    key: "crown-hoodie",
    productId: "36058503",
    title: "Don't Let Them Knock You Out of Your Crown Hoodie",
    price: "$47.77",
    image: mockupUrl("6b1eac28f93b4642f90a28a5/42253/98424/dont-let-them-knock-you-out-of-your-crown-hoodie"),
  },
  {
    key: "toddler-tee",
    productId: "36055015",
    title: "Toddler Tee",
    price: "$28.45",
    image: mockupUrl("6b1dc78e1ce7b0e3020d44c2/79228/99202/toddler-tee"),
    kind: "shirt",
  },
  {
    key: "adult-graphic-tee",
    productId: "36054956",
    title: "Adult Crown Keepers Graphic T-Shirt",
    price: "$36.80",
    image: mockupUrl("6b1dc7881ce7b0e3020d44be/12124/102001/adult-crown-keepers-graphic-t-shirt"),
    kind: "shirt",
  },
  {
    key: "hardcover-journal",
    productId: "36021283",
    title: "Hardcover Journal",
    price: "$16.99",
    image: mockupUrl("6b1dc78d1ce7b0e3020d44bf/65223/7338/graffiti-crown-keepers-hardcover-journal-bold-urban-street-art-notebook"),
    kind: "journal",
  },
  {
    key: "graphic-tee",
    // Youth sizes only (founder, 2026-12-13), so the card says so and nobody buys it expecting adult sizes.
    productId: "36021266",
    title: "Youth Graphic T-Shirt",
    price: "$42.00",
    image: mockupUrl("6b1dc7871ce7b0e3020d44bd/114271/107995/youth-crown-keepers-graphic-tshirt-we-keep-the-crown-street-art-crown-design"),
    kind: "shirt",
  },
  {
    key: "vinyl-sticker-sheet",
    productId: "36021252",
    title: "Vinyl Sticker Sheet",
    price: "$4.99",
    image: mockupUrl("6b1dc78d1ce7b0e3020d44c0/45750/16655/kiss-cut-sticker-sheet-dont-let-em-knock-you-out-your-crown-motivational-vinyl-stickers-flame-crown-diamond-nah"),
    kind: "sticker",
  },
  {
    key: "snapback-hat",
    productId: "36021244",
    title: "Snapback Hat",
    price: "$40.00",
    image: mockupUrl("6b1dc78d1ce7b0e3020d44c1/118985/110262/snapback-hat-crown-keepers-we-keep-the-crown-embroidered-streetwear-cap"),
    kind: "hat",
  },
  {
    key: "coffee-mug",
    productId: "36054268",
    title: "Coffee Mug",
    price: "$13.99",
    image: mockupUrl("6b1de049279149d5bf0bbc22/33719/6400/crown-keepers-handwritten-font-gold-minimalist-coffee-mug-we-keep-the-crown"),
    kind: "mug",
  },
];

export const CROWN_KEEPERS_ITEMS: CrownKeepersItem[] = inShelfOrder(SHELF.map(fromShelf));

function fromShelf({ key, ...rest }: ShelfItem): CrownKeepersItem {
  return { ...rest, id: key, href: productUrl(rest.productId) };
}

/** How the feed is read: the link, and the time it was last read. */
export type MerchFeed = { items: CrownKeepersItem[]; url: string; fetchedAt: string };

/** The browser's saved copy of an older feed build. Nothing writes it now; the server's own two-hour cache is the copy. */
export const MERCH_FEED_KEY = "cta.merch.feed.v1";

/** A shelf order key for one product: its id when it is below, otherwise its title. */
function shelfKey(id: string, title: string): string {
  return id || productSlug(title);
}

/** A stable id from a title, so the feed's own product keeps its place when the feed is read again. */
export function productSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** The shelf's order, then anything new in the order the feed lists it. */
export function inShelfOrder<T extends { id: string }>(items: T[]): T[] {
  const rank = (id: string) => {
    const i = SHELF_ORDER.indexOf(id);
    return i < 0 ? SHELF_ORDER.length : i;
  };
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => rank(a.item.id) - rank(b.item.id) || a.i - b.i)
    .map(({ item }) => item);
}

/** One product's own page on the store, by the id the store's product links carry. */
export function productUrl(id: string): string {
  return `${CROWN_KEEPERS_URL}/product/${id}`;
}

/**
 * The shop publishes the product id in its own link (`/product/36021283`), not the id Printify reports to its API, so
 * this is how a product the site lists is recognised in the feed. A shop with two products of one name would need a
 * product id here. Empty means this address is not a product page of the shop.
 */
export function productNumber(href: string | null | undefined): string | null {
  const link = onShopDomain((href ?? "").trim());
  if (!link.startsWith(`${CROWN_KEEPERS_URL}/product/`)) return null;
  return /\/product\/([^/?#]+)/.exec(link)?.[1] ?? null;
}

/**
 * A saved or pasted address on the old Printify shop page is moved to the label's own shop (founder, 2026-12-13), so a
 * link kept in this browser before the domain changed still opens the right product page.
 */
export function onShopDomain(href: string): string {
  return href.replace(/^(https?:\/\/)?came-through-audio\.printify\.me(?=\/|$|\?|#)/i, CROWN_KEEPERS_URL);
}

/** One product's mockup picture on Printify's image server, shown on the front of the item. */
export function mockupUrl(path: string): string {
  return `https://images-api.printify.com/mockup/${path}.jpg?camera_label=front`;
}

/** One pasted link may be the store itself, so anything that is not http(s) falls back to the shop. */
export function crownKeepersHref(item: Partial<CrownKeepersItem> | null | undefined): string {
  const href = onShopDomain((item?.href ?? "").trim());
  return /^https?:\/\//i.test(href) ? href : CROWN_KEEPERS_URL;
}

/** A picture address is used only when it is an http(s) link; anything else draws the placeholder. */
export function crownKeepersImage(item: Partial<CrownKeepersItem> | null | undefined): string | null {
  const image = (item?.image ?? "").trim();
  return /^https?:\/\//i.test(image) ? image : null;
}

/** A price as the shop writes it: `17.99` and `$17.99` both read `$17.99`; anything else is shown as given. */
export function priceText(raw: string | number | null | undefined): string {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? `$${raw.toFixed(2)}` : "";
  const text = (raw ?? "").trim();
  const bare = /^\$?\s*(\d+(?:\.\d{1,2})?)$/.exec(text);
  return bare ? `$${Number(bare[1]).toFixed(2)}` : text;
}

/** The first field that holds text, in the order given: a feed names its columns differently from shop to shop. */
function pick(row: Record<string, unknown>, names: string[]): string {
  const byLower = new Map(Object.keys(row).map((key) => [key.toLowerCase().replace(/[^a-z]/g, ""), row[key]]));
  for (const name of names) {
    const value = byLower.get(name);
    if (value === undefined || value === null) continue;
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

/** Product fields a feed may nest one level down, such as `images[0].src`. */
function nested(row: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const value = row[key];
  if (Array.isArray(value)) return (value.find((v) => v && typeof v === "object") ?? null) as Record<string, unknown> | null;
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function cents(value: string): number {
  const n = Number(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/**
 * The fastest picture of one mockup: the same address at the same width, whichever width the shop's page asked for, so the
 * card and its quick view never load the same picture twice.
 */
export function sizedMockup(url: string): string {
  return /^https:\/\//.test(url) ? `${url.split("&")[0]}&s=400` : "";
}

/** The shop's own pages, where each product's number and the price it shows live. */
export const SHOP_URL = "https://merch.camethroughaudio.com";

/** One card's mockup: the product's first picture, on the front, without the page's cache number and width hint. */
export function mockupFace(url: string): string {
  return /^https:\/\//.test(url) ? `${url.split("?")[0]}?camera_label=front` : "";
}

/**
 * A shop name with its HTML entities read as the letters they stand for (`&quot;`, `&#x27;`), so a title or a link
 * copied out of the shop's page is the name the shop shows.
 */
export function shopText(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/**
 * The name as the shop lists it, cut to one piece: Printify's titles carry a ` — ` or ` | ` tail that adds nothing to a
 * card ("… Hardcover Journal — Bold Urban Street Art Notebook"). A title with no such tail is untouched. A title where
 * the dash is the whole separator (`Notebook—Bold`) is cut the same way.
 */
export function shopTitle(title: string): string {
  const cut = title.split(/\s*(?:—|\||·)\s*/)[0]?.trim() ?? "";
  return cut || title.trim();
}

/**
 * The price the shop's own page shows: the first thing beside the name (`data-testid="variantPrice"`), which is the
 * product's opening choice, so the card reads exactly what the shop reads. Null when the page shows no such price.
 */
export function variantPrice(html: string): string {
  const shown = /data-testid="variantPrice"[^>]*>([^<]*)</i.exec(html)?.[1] ?? "";
  const price = priceText(shopText(shown));
  return /^\$\d/.test(price) ? price : "";
}

/**
 * The pictures on the shop's own page, in the shop's own order (its thumbnail strip). Each address is kept without the
 * page's cache number and width hint, so the same mockup reads the same every time.
 */
export function pageMockups(html: string): string[] {
  const urls = [...html.matchAll(/https:\/\/images-api\.printify\.com\/mockup\/[^"'\s<>]+/g)].map((m) => shopText(m[0]));
  return [...new Set(urls.map((u) => u.replace(/&revision=\d+/, "").replace(/&s=\d+/, "").replace(/&amp;/g, "&")))];
}

/**
 * The product's pictures on the shop's page, in the shop's order, without the page's cache number and width hint, so one
 * mockup is one address. Each picture is cut to one width, the one the card loads.
 */
export function pagePictures(html: string): string[] {
  // Both copies of the page are read: the copy served to a browser, and the copy saved inside its script, which writes a
  // backslash before every slash and `&` as `u0026`.
  const urls = [html, html.split("\\").join("")].flatMap((text) =>
    [...text.replace(/u0026/g, "&").matchAll(/https:\/\/images-api\.printify\.com\/mockup\/[^\\"'\s<>]+/g)].map((m) =>
      (m[0] as string)
        .replace(/&amp;/g, "&")
        .replace(/&revision=\d+/, "")
        .replace(/&s=\d+/, ""),
    ),
  );
  return [...new Set(urls.map(sizedMockup).filter(Boolean))];
}

/**
 * Each colour's own pictures on the shop's page, grouped by colour (founder, 2026-12-14). The page saves the product as
 * JSON with an escape before every quote and slash, so the escapes are read off first, and the copy inside the page's own
 * script is read in a second pass.
 *
 * Not every page lists the colour names with the variants: some keep the choice list in a later part of the product and
 * never name it on the page. So each variant is tied to its colour in two ways (founder, 2026-12-14): by its colour
 * choice, and by the colour's own file number in the variant's picture link (`/mockup/<product>/<colour>/<view>/`). A
 * variant that names no colour is filed by its file number (`#42253`), so its pictures are still kept and are never put
 * under another colour.
 */
export function colourPictures(html: string): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  // The page's own swatches name its colours, and the page's choice list names them by number. Both are read after the
  // escapes are taken off once, because the page's saved copy keeps a backslash before every quote.
  const page = html.split("\\").join("");
  const pageNames = [...page.matchAll(/aria-label="Select ([^"]+)"/g)].map((m) => shopText(m[1] as string).trim());
  const pageNumbers = new Map<string, string>();
  for (const m of page.matchAll(/"externalId":"(\d+)"[\s\S]{0,80}?"label":"([^"]+)"/g)) pageNumbers.set(m[2] as string, m[1] as string);
  // The variants are read on their own list, because a page may save the product's choices in a separate part of its
  // data and cut the product short.
  const data = productData(html);
  const variants = Array.isArray(data?.["variants"]) ? (data["variants"] as Record<string, unknown>[]) : [];
  const options = Array.isArray(data?.["options"]) ? (data["options"] as Record<string, unknown>[]) : [];
  if (!variants.length) return groups;
  // Each colour's number, from the page's own colour choice.
  const byNumber = new Map<string, string>();
  for (const option of options) {
    if (option?.["type"] !== "color" || !Array.isArray(option["items"])) continue;
    for (const item of option["items"] as Record<string, unknown>[]) {
      const label = typeof item?.["label"] === "string" ? item["label"] : "";
      const number = item?.["externalId"] === undefined || item?.["externalId"] === null ? "" : String(item["externalId"]);
      if (label && number) byNumber.set(number, label);
    }
  }
  // The same names from the page's own swatches, for a page that saves the choice list apart from the product.
  if (!byNumber.size) {
    const page = html.split("\\").join("");
    const numbers = new Map<string, string>();
    for (const m of page.matchAll(/"externalId":"(\d+)"[\s\S]{0,80}?"label":"([^"]+)"/g)) numbers.set(m[2] as string, m[1] as string);
    const names = [...page.matchAll(/aria-label="Select ([^"]+)"/g)].map((m) => shopText(m[1] as string).trim());
    for (const [label, number] of numbers) if (names.includes(label)) byNumber.set(number, label);
  }
  for (const variant of variants) {
    const choice = Array.isArray(variant?.["options"]) ? variant["options"] : [];
    const own = Array.isArray(variant?.["mockups"]) ? (variant["mockups"] as Record<string, unknown>[]) : [];
    const urls = own
      .map((mockup) => (typeof mockup?.["url"] === "string" ? (mockup["url"] as string) : mockup?.["src"]))
      .map((url) => (typeof url === "string" ? sizedMockup(cleanMockup(url)) : ""))
      .filter(Boolean);
    if (!urls.length) continue;
    // The colour's file number, shared by every picture of that colour. A colour number that no swatch lists does not
    // name the colour: a page with colours the swatches no longer carry is left unnamed, so a picture is never filed
    // under a colour the shop does not offer.
    const file = mockupFile(urls[0] as string);
    const name = [file, String(choice[0] ?? "")]
      .map((number) => (number ? byNumber.get(number) : undefined))
      .find((label) => label && pageNames.includes(label)) ?? (file ? pageNumbers.get(file) : undefined) ?? "";
    const known = Boolean(name) && (!pageNames.length || pageNames.includes(name));
    const key = name && known ? name : `#${file || String(choice[0] ?? "")}`;
    if (key === "#") continue;
    const list = groups.get(key) ?? [];
    for (const url of urls) if (!list.includes(url)) list.push(url);
    groups.set(key, list);
  }
  return groups;
}

/**
 * Each colour's own pictures on the shop's page, whether or not the page names the colour (founder, 2026-12-15). A black
 * garment's pictures are often saved without its name and with a colour number no swatch lists, so those variant
 * pictures were lost. This keeps every colour the page names, and one more list for the variants left over. Every picture
 * is kept once across the whole map, so a picture is never in two lists.
 */
export function colourGallery(html: string): Map<string, string[]> {
  const named = colourPictures(html);
  const groups = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const [name, urls] of named) {
    const list = urls.filter((url) => !seen.has(url));
    for (const url of list) seen.add(url);
    if (list.length) groups.set(name, list);
  }
  const rest: string[] = [];
  for (const url of pagePictures(html)) {
    if (seen.has(url) || rest.includes(url)) continue;
    rest.push(url);
  }
  if (rest.length) groups.set("", rest);
  return groups;
}

/**
 * One mockup address with the page's saved `&` (`u0026`), its HTML entities and its cache number and width hint read,
 * so one picture is one address.
 */
export function cleanMockup(url: string): string {
  return url.replace(/u0026/g, "&").replace(/&amp;/g, "&").replace(/&revision=\d+/, "").replace(/&s=\d+/, "");
}

/**
 * A colour's own file number in a picture link (`/mockup/<product>/<colour>/<view>/…`), or "". The page's saved copy
 * of the link writes its `&` as `u0026` (the escape's backslash is already off), which is read as `&` here.
 */
function mockupFile(url: string): string {
  const clean = url.replace(/u0026/g, "&");
  return /\/mockup\/[^/]+\/(\d+)\//.exec(clean)?.[1] ?? "";
}

/**
 * The product's own saved data from the shop's page: its choices and its variants. The product's object is the one that
 * holds both. A page that lists the variants after its choices keeps them in one object; a page that lists them before
 * keeps them in the product beside the choices, or on their own when the first picture is saved with them.
 */
function productData(html: string): Record<string, unknown> | null {
  const sources = [html.split("\\").join("")];
  // The page's own script keeps the product as a string, whose quotes are escaped once more.
  sources.push(sources[0]?.split("\\").join("") ?? "");
  for (const text of sources) {
    const blocks: string[] = [];
    // Every object that starts before the product's variants and runs past them is a candidate; the product's own is the
    // biggest, because it holds the choices as well.
    let at = text.indexOf('"variants"');
    while (at >= 0) {
      let open = text.lastIndexOf("{", at);
      let tried = 0;
      while (open >= 0 && tried < 400) {
        const end = closingBrace(text, open);
        if (end > at) blocks.push(text.slice(open, end + 1));
        if (end > at) break;
        open = text.lastIndexOf("{", open - 1);
        tried += 1;
      }
      at = text.indexOf('"variants"', at + 10);
    }
    // The biggest object is tried first: the product's own comes before the smaller ones saved inside it.
    blocks.sort((a, b) => b.length - a.length);
    for (const block of blocks) {
      const data = readBlock(block);
      if (data) return data;
    }
    // No object holds both, and a page may save the variants twice, the smaller list first. The biggest list is the
    // product's; the copy inside the first one is that variant's own pictures.
    const variants = readVariantLists(text).sort((a, b) => b.length - a.length)[0] ?? null;
    if (variants) return { variants, options: readOptions(text) ?? [] };
  }
  return null;
}

/**
 * Every list of variants on a page that saves them beside, or apart from, its choices. Each list starts with a variant
 * and carries a picture link.
 */
function readVariantLists(text: string): Record<string, unknown>[][] {
  const found: Record<string, unknown>[][] = [];
  let at = variantsAt(text);
  while (at >= 0) {
    const open = text.indexOf("[", at);
    const end = open < 0 ? -1 : closingBracket(text, open);
    if (end > open) {
      // A list that runs past the product's own part of the page is a half-read list: every variant carries a picture
      // link and a colour choice before it. So a list stops at the next key that only the product, not a variant, holds.
      const whole = withinProduct(text, open, end);
      try {
        const list = JSON.parse(text.slice(open, whole + 1)) as unknown;
        if (Array.isArray(list) && list.length && list.every((v) => v && typeof v === "object")) {
          const rows = list as Record<string, unknown>[];
          if (rows.some((row) => JSON.stringify(row).includes("images-api.printify.com/mockup"))) found.push(rows);
        }
      } catch {
        // A half-read list is no list, so the next one is tried.
      }
    }
    at = variantsAt(text, at + 12);
  }
  return found;
}

/**
 * The end of a document whose saves are cut short: a later part of the page (`,"page":`, `,"props":`, `,"assets":`)
 * follows it. Every variant ends with its own `"options"`, so a key like that does not end the product.
 */
const OUTSIDE_PRODUCT = /,(?:"page"|"props"|"assets"|"metadata"|"layout"):/g;

/**
 * Where the product's variants list ends. A list that closes by itself is used as it is; one that runs into the rest
 * of the page is cut at its last whole variant, so one cut page never loses every colour.
 */
function withinProduct(text: string, open: number, end: number): number {
  const from = text.slice(open, end);
  let cut = -1;
  for (const m of from.matchAll(OUTSIDE_PRODUCT)) cut = m.index ?? cut;
  if (cut < 0 || end - open < 300) return end;
  const stop = open + cut;
  // The last whole variant before the page continues ends the list.
  const bracket = text.lastIndexOf("]", stop);
  return bracket > open ? bracket : end;
}

/**
 * Where the page's variants list starts at or after `from`: the page writes the list at once (`"variants":[{`) or, in
 * the copy it saves, with the first variant on a line of its own. -1 when no list starts there.
 */
function variantsAt(text: string, from = 0): number {
  const key = text.indexOf('"variants"', from);
  if (key < 0) return -1;
  let i = key + 10;
  while (i < text.length && /\s/.test(text[i] as string)) i += 1;
  return text[i] === ":" ? key : variantsAt(text, key + 10);
}

/** The same for the choice list: the key `"options"` that stands before its array. -1 when there is none. */
function optionsAt(text: string, from = 0): number {
  const key = text.indexOf('"options"', from);
  if (key < 0) return -1;
  let i = key + 9;
  while (i < text.length && /\s/.test(text[i] as string)) i += 1;
  return text[i] === ":" ? key : optionsAt(text, key + 9);
}

/**
 * The choice list of a page that saves it apart from its variants: the array that holds a colour or a size choice, read
 * by its brackets. Null when the page saves none.
 */
function readOptions(text: string): Record<string, unknown>[] | null {
  // Every key is tried: the page saves the colour and size choices as `"options"` in one place or another (`"options":[{"type"`).
  for (const at of [...text.matchAll(/"options"/g)].map((m) => m.index ?? 0)) {
    if (optionsAt(text, at) !== at) continue;
    const square = text.indexOf("[", at);
    const colon = text.indexOf(":", at);
    if (square < 0 || colon < 0 || square < colon || square - colon > 4) continue;
    const end = closingBracket(text, square);
    if (end <= square) continue;
    try {
      const list = JSON.parse(text.slice(square, end + 1)) as unknown;
      if (Array.isArray(list) && list.some((o) => o && typeof o === "object" && (o as Record<string, unknown>)["type"] === "color")) {
        return list as Record<string, unknown>[];
      }
    } catch {
      // A half-read list is no list, so the next one is tried.
    }
  }
  return null;
}

/** Where the array that opens at `open` closes, with its nested braces, brackets and strings read in order. -1 otherwise. */
function closingBracket(text: string, open: number): number {
  let depth = 0;
  let quoted = false;
  for (let i = open; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === "[" || c === "{") depth += 1;
    else if (c === "]") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Where the object that opens at `open` closes: its nested braces and strings are read in order. -1 when it never
 * closes.
 */
function closingBrace(text: string, open: number): number {
  let depth = 0;
  let quoted = false;
  for (let i = open; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === "{") depth += 1;
    else if (c === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** The product in one block of the page, read with its nested braces, and with one or two escapes taken off; else null. */
function readBlock(block: string): Record<string, unknown> | null {
  let body = "";
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < block.length; i += 1) {
    const c = block[i];
    body += c;
    if (quoted) {
      if (c === "\\") {
        body += block[i + 1] ?? "";
        i += 1;
      } else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === "{") depth += 1;
    else if (c === "}") {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  try {
    const data = JSON.parse(body) as Record<string, unknown>;
    if (data && Array.isArray(data["variants"]) && Array.isArray(data["options"])) return data;
  } catch {
    // A half-read block is no product, so the next block is tried.
  }
  return null;
}

/**
 * The sizes the shop lists, in the shop's own order (XS, S, M…), read from the page's own size choice. A colour is not a
 * size; a product with no size choice, or with one size, has no sizes.
 */
export function pageSizes(html: string): string[] {
  const names = [...html.matchAll(SELECT_BUTTON)].map((m) => shopText(m[1] as string).trim());
  const sizes = SIZE_LABELS.filter((size) => names.includes(size));
  return sizes.length > 1 ? sizes : [];
}

/**
 * The shop's page names its colour and size choices with one `aria-label="Select …"` button each (the colour row
 * carries a swatch, the size row the size).
 */
const SELECT_BUTTON = /aria-label="Select ([^"]+)"/g;

/** The names a clothing size carries, in the order a size row reads. */
const SIZE_LABELS = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "6XL", "XXL", "2T", "3T", "4T", "5T", "6T"];

/**
 * The mockup the shop puts on a product's card: its first picture, which is the face the shop's own page opens on, not
 * whatever Printify happened to list first on the product (a folded back or a size chart).
 */
export function cardMockup(html: string): string {
  return mockupFace(pageMockups(html)[0] ?? "");
}

/** One row of the feed as a card, or null when the row has no name and no picture to draw. */
export function feedItem(row: unknown): CrownKeepersItem | null {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const record = row as Record<string, unknown>;
  const forSale = pick(record, ["isforsale", "available", "visible"]);
  if (forSale.toLowerCase() === "false" || forSale === "0") return null;

  const title = pick(record, ["title", "name", "producttitle", "product"]);
  const productId = pick(record, ["productid", "id", "handle"]);
  const link = pick(record, ["link", "url", "producturl", "href", "permalink"]);
  let image = pick(record, ["image", "imageurl", "image_link", "picture", "mockup", "src", "thumbnail"]);
  if (!image) {
    const first = nested(record, "images") ?? nested(record, "mockups");
    if (first) image = pick(first, ["src", "url", "image"]);
  }
  if (!title && !image) return null;

  const lowest = pick(record, ["lowestprice", "price", "variantprice"]);
  const highest = pick(record, ["highestprice", "maxprice"]);
  let price = priceText(pick(record, ["price", "saleprice", "retailprice", "unitprice"]) || lowest);
  if (lowest && highest && cents(highest) > cents(lowest)) {
    price = `From ${priceText(lowest)} – ${priceText(highest)}`;
  }

  const id = productId || productSlug(title || image);
  const href = /^https?:\/\//i.test(link) ? onShopDomain(link) : productId ? productUrl(productId) : CROWN_KEEPERS_URL;
  return { id: shelfKey(id, title), title: shopTitle(title || "Crown Keepers"), price, href, image };
}

/** A CSV file, cell by cell, with quoted commas and doubled quotes read correctly. */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}

/** A filled JSON product list, from any of the shapes a shop's feed uses: an array, `{data:[…]}`, `{products:[…]}`. */
export function feedRows(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  if (json && typeof json === "object") {
    const record = json as Record<string, unknown>;
    for (const key of ["data", "products", "items", "results", "catalogue", "catalog"]) {
      if (Array.isArray(record[key])) return record[key] as unknown[];
    }
  }
  return [];
}

/** A feed someone typed into a link box: a JSON file or a CSV file is fine, and both use the shop's own fields. */
export function parseFeedText(text: string): CrownKeepersItem[] {
  const body = text.replace(/^\uFEFF/, "").trim();
  if (!body) return [];
  let rows: unknown[];
  if (body.startsWith("[") || body.startsWith("{")) {
    try {
      rows = feedRows(JSON.parse(body));
    } catch {
      return [];
    }
  } else {
    const table = csvRows(body);
    const head = (table[0] ?? []).map((h) => h.trim());
    rows = table.slice(1).map((line) => Object.fromEntries(head.map((h, i) => [h, line[i] ?? ""])));
  }
  const seen = new Set<string>();
  return rows
    .map(feedItem)
    .filter((item): item is CrownKeepersItem => Boolean(item))
    .filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
}

/**
 * One feed product joins the shelf: the feed's own title, price, link and picture win over the shelf's, and a feed row
 * for a shelf product keeps the shelf's id, so the card holds its place. A card's colours and colour prices always come
 * with its own price, so two products' prices are never mixed.
 */
export function mergeItem(shelf: CrownKeepersItem[], item: CrownKeepersItem, known = findShelf(shelf, item)): CrownKeepersItem {
  const image = item.image || known?.image;
  const kind = item.kind || known?.kind;
  // A colour list, a size list and the quick view's pictures are the shop's current ones, so a read that
  // carries none (an older feed) never hides them.
  const colors = item.colors?.length ? item.colors : known?.colors;
  const colourPrices = item.colourPrices ?? known?.colourPrices;
  const sizes = item.sizes?.length ? item.sizes : known?.sizes;
  const images = item.images?.length ? item.images : known?.images;
  return {
    id: known?.id ?? item.id,
    title: item.title || known?.title || "Crown Keepers",
    price: item.price || known?.price || "",
    // A card the shelf already has keeps the shelf's own link, so one product never draws two cards.
    href: known?.href || item.href || CROWN_KEEPERS_URL,
    ...(image ? { image } : {}),
    ...(kind ? { kind } : {}),
    ...(colors?.length ? { colors } : {}),
    ...(sizes?.length ? { sizes } : {}),
    ...(images?.length ? { images } : {}),
    ...(colourPrices && Object.keys(colourPrices).length ? { colourPrices } : {}),
    ...(item.description ? { description: item.description } : known?.description ? { description: known.description } : {}),
    category: item.category ?? known?.category ?? merchCategory(item.title || known?.title || ""),
  };
}

/**
 * The shelf card for a feed row: the same id, the same Printify id, or a link that opens the same place.
 */
export function findShelf(shelf: CrownKeepersItem[], item: CrownKeepersItem): CrownKeepersItem | undefined {
  const printifyId = (s: CrownKeepersItem) => (s as CrownKeepersItem & { productId?: string }).productId ?? "";
  // Two cards with no Printify id must never count as one, so an empty id matches nothing.
  const byPrintifyId = item.id ? shelf.find((s) => printifyId(s) !== "" && printifyId(s) === item.id) : undefined;
  // Every mockup of one product carries its Printify id in the address (`/mockup/<id>/…`), so a card's picture names
  // the product it shows, whatever the id and the shop's link number are.
  const mockupProduct = (href: string | undefined) => /\/mockup\/([^/?#]+)/.exec(href ?? "")?.[1] ?? "";
  const byPicture = mockupProduct(item.image) ? shelf.find((s) => mockupProduct(s.image) === mockupProduct(item.image)) : undefined;
  return (
    byPrintifyId ??
    byPicture ??
    shelf.find((s) => s.id === item.id) ??
    shelf.find((s) => productIdOf(s.href) !== "" && productIdOf(s.href) === productIdOf(item.href)) ??
    shelf.find((s) => productNumber(s.href) !== null && productNumber(s.href) === productNumber(item.href)) ??
    // A product whose link names the same page by its shop title (`/product/36021283/graffiti-…-journal`) is the same
    // product, even when the shop has since added a word to the name.
    // A bare `/product/<number>` has no path, and two bare links are never the same product.
    shelf.find((s) => {
      const a = productPath(s.href);
      return Boolean(a) && a === productPath(item.href);
    })
  );
}

/**
 * The path part of a product's page on the shop, below `/product/<number>` (`/graffiti-…-journal`); empty for the bare
 * number. Null when the address is not a product page of this shop.
 */
export function productPath(href: string): string | null {
  const link = onShopDomain((href ?? "").trim());
  if (!link.startsWith(`${CROWN_KEEPERS_URL}/product/`)) return null;
  const rest = link.slice(`${CROWN_KEEPERS_URL}/product/`.length).split(/[?#]/)[0] ?? "";
  return rest.includes("/") ? rest.slice(rest.indexOf("/")) : "";
}

/** The product id in a product link, so a feed row and a shelf row for the same product are one card. */
export function productIdOf(href: string): string {
  return /\/product\/(\d+)/.exec(href)?.[1] ?? "";
}

/**
 * What the page draws, in the founder's order: the five shelf products, then any product the feed has added. With no
 * feed, the shelf alone. A feed that fails or comes back empty never empties the shop.
 */
export function mergeShelf(shelf: CrownKeepersItem[], feed: CrownKeepersItem[]): CrownKeepersItem[] {
  if (!feed.length) return shelf;
  const fresh = feed.map((item) => mergeItem(shelf, item));
  // A feed row that matched a shelf card is already drawn by that card, so it never joins the list a second time.
  const onShelf = new Set(shelf.map((row) => findShelf(shelf, row)?.id ?? row.id));
  const merged = shelf.map((row) => fresh.find((item) => item.id === row.id) ?? row);
  const fromFeed = fresh.filter((item) => !onShelf.has(item.id));
  // A second card can come only from a product the shelf does not carry at all.
  const shelfIds = new Set(merged.map((row) => row.id));
  const shelfLinks = new Set(merged.map((row) => row.href));
  return byCategory(inShelfOrder([...merged, ...fromFeed.filter((item) => !shelfIds.has(item.id) && !shelfLinks.has(item.href))]));
}
