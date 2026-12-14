import { afterEach, describe, expect, it, vi } from "vitest";
import {
  currentFeed,
  feedFromText,
  feedToken,
  feedUrl,
  MERCH_FEED_TTL_MS,
  printifyItems,
  productPrice,
  shopFromList,
} from "./crown-keepers.server";
import { CROWN_KEEPERS_ITEMS, mergeShelf, parseFeedText } from "./crown-keepers";

/**
 * The shop feed is read on the server every two hours (founder, 2026-12-13). These checks pin the three things that keep
 * the Merch tab safe: no link means no read, a refused read keeps the last good feed, and two hours is the gap between two
 * reads of the shop.
 */

const LINK = "https://shop.test/feed.json";
const GOOD = JSON.stringify([{ id: "1", title: "Tee", price: "20.00", image: "https://img.test/t.jpg" }]);

function answering(ok: boolean, body: string) {
  const fn = vi.fn(async () => new Response(body, { status: ok ? 200 : 500 }));
  return fn as unknown as typeof fetch;
}

afterEach(() => {
  delete process.env["PRINTIFY_PRODUCT_FEED"];
  vi.restoreAllMocks();
});

describe("reading the shop's feed", () => {
  it("has no link until the founder saves one", async () => {
    expect(feedUrl()).toBeNull();
    expect(await currentFeed(answering(true, GOOD), Date.now() + 0)).toBeNull();
    process.env["PRINTIFY_PRODUCT_FEED"] = "  ";
    expect(feedUrl()).toBeNull();
    process.env["PRINTIFY_PRODUCT_FEED"] = "not a link";
    expect(feedUrl()).toBeNull();
  });

  it("reads the link once and keeps the answer for two hours", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `${LINK}?t=${Date.now()}`;
    const shop = answering(true, GOOD);
    const start = Date.now();
    const first = await currentFeed(shop, start);
    expect(first?.items).toHaveLength(1);
    expect(shop).toHaveBeenCalledTimes(1);

    const soon = await currentFeed(shop, start + MERCH_FEED_TTL_MS - 1);
    expect(soon?.items).toHaveLength(1);
    expect(shop).toHaveBeenCalledTimes(1);

    await currentFeed(shop, start + MERCH_FEED_TTL_MS);
    expect(shop).toHaveBeenCalledTimes(2);
  });

  it("keeps the last good feed when the shop refuses, so the tab never goes blank", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `${LINK}?t=${Date.now() + 1}`;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const start = Date.now();
    await currentFeed(answering(true, GOOD), start);
    // The refused read hands back the last good feed, so the tab shows the same products.
    const refused = await currentFeed(answering(false, "nope"), start + MERCH_FEED_TTL_MS);
    expect(refused?.items).toHaveLength(1);
    // The read that failed is not retried on every request: the next one waits for a fresh window.
    const next = answering(true, GOOD);
    const later = await currentFeed(next, start + MERCH_FEED_TTL_MS + 1);
    expect(later?.items).toHaveLength(1);
    expect(next).not.toHaveBeenCalled();
  });

  it("treats an answer with no products as no feed", () => {
    expect(feedFromText("")).toBeNull();
    expect(feedFromText("[]")).toBeNull();
    expect(feedFromText(GOOD)?.length).toBe(1);
  });
});

/**
 * The founder saved a Printify API token, not a feed link (founder, 2026-12-13). These checks pin how it is used: the
 * storefront shop alone, every product of it, and a full shop or nothing.
 */
const SHOPS = [
  { id: 1, title: "TBA", sales_channel: "disconnected" },
  { id: 2, title: "Crown Keepers Merch", sales_channel: "tiktok" },
  { id: 3, title: "Came Through Audio", sales_channel: "storefront" },
];

function printify(body: Record<string, unknown>) {
  return vi.fn(async (url: string | URL) => {
    const path = String(url).replace("https://api.printify.com/v1", "");
    if (path === "/shops.json") return new Response(JSON.stringify(SHOPS), { status: 200 });
    return new Response(JSON.stringify(body[path] ?? {}), { status: 200 });
  }) as unknown as typeof fetch;
}

/**
 * One product as Printify lists it: its name, a default mockup, its prices and the number its shop link carries.
 * `prices` is the list of its variant prices, in cents.
 */
const product = (id: string, title: string, visible = true, prices = [2000, 2500], link = `36${id.replace(/\D/g, "").padStart(8, "0")}`) => ({
  id,
  title,
  visible,
      // A mockup address carries the product's Printify id, as the shop's own pictures do.
  images: [
    { src: `https://images-api.printify.com/mockup/${id}/1/2/back.jpg?camera_label=back`, position: "back", is_default: false },
    { src: `https://images-api.printify.com/mockup/${id}/1/2/front.jpg?camera_label=front`, position: "front", is_default: true },
  ],
  variants: prices.map((price) => ({ id: 1, price, is_enabled: true, is_available: true })),
  external: { id: link, handle: `https://merch.camethroughaudio.com/product/${link}`, type: 15 },
});

/**
 * The shop's own page, as it travels: each product's block writes one backslash before its quotes, and carries its own
 * page path, the price it shows and its first mockup. The site reads the price and the card from here.
 */
function shopPage(products: { id: string; title: string; link: string; price: number; colors?: string }[]) {
  // These blocks are written as the shop writes them: a backslash before each quote, `\/` for a slash, `\\u0026` for `&`.
  const escape = String.fromCharCode(92);
  const q = `${escape}"`;
  const blocks = products.map((p) =>
    [
      `${q}id${q}:${p.id}`,
      `${q}title${q}:${q}${p.title}${q}`,
      `${q}image${q}:${q}https:${escape}/${escape}/images-api.printify.com${escape}/mockup${escape}/${p.id}${escape}/1${escape}/2${escape}/x.jpg?camera_label${escape}u003dfront${escape}${escape}u0026revision${escape}u003d1${q}`,
      `${q}defaultVariant${q}:{${q}retailPrice${q}:${p.price}}`,
      `${q}path${q}:${q}${escape}/product${escape}/${p.link}${q}`,
      ...(p.colors ? [`${q}colors${q}:${q}${p.colors}${q}`] : []),
      ...(p.colors ? [`${q}variantColors${q}:${q}${p.colors.replace(/\s+/g, "")}${q}`] : []),
    ].join(","),
  );
  // The page opens each product's block with `{`; the site reads a product from its own `id` to the next one's.
  return () => new Response(`<html>${blocks.map((b) => `{${b}}`).join(",")}</html>`, { status: 200 });
}

function withPages(api: typeof fetch, pages: (url: string | URL) => Response): typeof fetch {
  const asked = new Set<string>();
  return vi.fn(async (url: string | URL) => {
    const link = String(url);
    // The shop's first page is asked once; every other shop address is a product's own page.
    if (link !== "https://merch.camethroughaudio.com" && asked.has(link)) return new Response("", { status: 500 });
    if (link.startsWith("https://merch.camethroughaudio.com")) {
      asked.add(link);
      return pages(link);
    }
    return api(url);
  }) as unknown as typeof fetch;
}

/**
 * A product page with two colours, written as the shop writes them: the whole product as JSON, with an escape before
 * every quote and slash. Each variant carries its colour as its first option and its own pictures.
 */
function groupedPage() {
  const picture = (colour: string, camera: string) => `https://images-api.printify.com/mockup/6b1dc7871ce7b0e3020d44bd/${colour}/98424/x.jpg?camera_label=${camera}`;
  const product = {
    title: "Crown Keepers Youth T-Shirt",
    options: [{ type: "color", items: [{ externalId: "17", label: "Black" }, { externalId: "18", label: "Royal" }] }],
    variants: [
      { id: 1, options: [17, 1], mockups: [{ url: `${picture("black", "front")}&revision=1` }, { url: picture("black", "back") }] },
      { id: 2, options: [18, 1], mockups: [{ url: `${picture("royal", "folded")}&revision=1` }, { url: picture("royal", "back") }] },
    ],
  };
  const json = JSON.stringify(product).replace(/"/g, String.fromCharCode(92) + '"').replace(/\//g, String.fromCharCode(92) + "/");
  // The page's own swatches, so its colours are read as the site reads them.
  const escape = String.fromCharCode(92);
  const q = `${escape}"`;
  const swatch = (name: string, hex: string) => `<button style=${q}background-color:${hex}${q} title=${q}${name}${q} aria-label=${q}Select ${name}${q}></button>`;
  return new Response(`<html>${swatch("Black", "#000000")}${swatch("Royal", "#084f97")}<script>{"page":${json}}</script></html>`, { status: 200 });
}

/** A product page with two colour swatches, written as the shop writes them. */
/**
 * A product page as the shop writes it: two swatches, and the variants of each colour with its own pictures. The page
 * also carries a picture from a colour it does not list, which no card may keep.
 */
function swatchPage() {
  const escape = String.fromCharCode(92);
  const q = `${escape}"`;
  const picture = (product: string, colour: string, camera: string) => `https://images-api.printify.com/mockup/${product}/${colour}/98424/x.jpg?camera_label=${camera}`;
  const variant = (id: string, colour: string, options: number[]) =>
    `${q}id${q}:${id},${q}externalId${q}:${q}${id}${q},${q}options${q}:[${options.join(",")}],${q}mockups${q}:[{${q}_default${q}:true,${q}url${q}:${q}${picture("6b1dc7871ce7b0e3020d44bd", colour, "front")}${q}}]`;
  const variantWith = (id: string, colour: string) =>
    `${q}id${q}:${id},${q}externalId${q}:${q}${id}${q},${q}options${q}:[1,2],${q}mockups${q}:[{${q}_default${q}:true,${q}url${q}:${q}${picture("6b1dc7871ce7b0e3020d44bd", colour, "front")}${q}}]`;
  return new Response(
    `<html><button class=${q}x${q} style=${q}background-color:#000000;border-color:red${q} title=${q}Black${q} aria-label=${q}Select Black${q}></button>` +
      `<button style=${q}background-color:#084f97${q} title=${q}Royal${q} aria-label=${q}Select Royal${q}></button>` +
      `<script>{"options":[{"type":${q}color${q},"items":[{${q}externalId${q}:${q}1${q},${q}label${q}:${q}Black${q}},{${q}externalId${q}:${q}2${q},${q}label${q}:${q}Royal${q}}]},` +
      `${q}variants${q}:[${variant("11", "114279", [1, 2])},${variant("12", "114279", [1, 3])},${variant("13", "114280", [2, 2])},` +
      `${variantWith("14", "99999")}]}</script></html>`,
    { status: 200 },
  );
}

describe("a product's pictures by colour", () => {
  it("gives each colour its own pictures, so its thumbnails are that colour's only", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJgroups-${Date.now()}`;
    const shop = withPages(
      printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("tee", "Tee", true, [2000], "36021266")] } }),
      () => groupedPage(),
    );
    const item = (await currentFeed(shop))?.items[0];
    expect(item?.colors?.map((c) => c.name)).toEqual(["Black", "Royal"]);
    // Each colour's first picture is its card picture, and the angles behind it are its own, one width and no cache number.
    const royal = item?.colors?.find((c) => c.name === "Royal")?.images ?? [];
    expect(royal).toHaveLength(2);
    expect(royal.every((url) => url.includes("/royal/") && url.endsWith("&s=400"))).toBe(true);
    expect(royal.some((url) => url.includes("camera_label=front") || url.includes("camera_label=folded"))).toBe(true);
    const black = item?.colors?.find((c) => c.name === "Black")?.images ?? [];
    expect(black.every((url) => url.includes("/black/"))).toBe(true);
    // The two colours never share a picture.
    expect(royal.some((url) => black.includes(url))).toBe(false);
  });

  it("keeps a colour whose pictures the page never names, so no angle is lost", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJgroups-${Date.now()}`;
    const shop = withPages(
      printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("tee", "Tee", true, [2000], "36021266")] } }),
      () => groupedPage(),
    );
    const item = (await currentFeed(shop))?.items[0];
    // Every variant's picture is on the card, so no angle is lost, and no picture is in two colours' lists.
    expect(item?.images?.length).toBe(5);
    const all = (item?.colors ?? []).flatMap((c) => c.images ?? []);
    expect(all.length).toBe(4);
    expect(new Set(all).size).toBe(all.length);
    for (const url of all) expect(item?.images?.includes(url)).toBe(true);
  });
});

describe("reading the shop through the Printify token", () => {
  it("keeps the token off the page, and reads only the storefront shop", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = "  eyJtoken  ";
    expect(feedToken()).toBe("eyJtoken");
    // The founder's saved line wraps the key in quotes, and the quotes are not part of it.
    process.env["PRINTIFY_PRODUCT_FEED"] = "'eyJtoken'";
    expect(feedToken()).toBe("eyJtoken");
    // A pasted link is read as a link, quoted or not; the token path is not taken.
    process.env["PRINTIFY_PRODUCT_FEED"] = "https://shop.test/feed.json";
    expect(feedUrl()).toBe("https://shop.test/feed.json");
    expect(feedToken()).toBeNull();
    process.env["PRINTIFY_PRODUCT_FEED"] = '"https://shop.test/feed.json"';
    expect(feedUrl()).toBe("https://shop.test/feed.json");
    expect(feedToken()).toBeNull();
    expect(shopFromList(SHOPS)?.id).toBe(3);
    expect(shopFromList([{ id: 2, sales_channel: "tiktok" }])).toBeNull();
  });

  it("reads every visible product of the storefront across its pages, with the shop's price and Printify's default picture", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJshop-${Date.now()}`;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const shop = printify({
      "/shops/3/products.json?limit=50&page=1": {
        last_page: 2,
        data: [product("mug", "Coffee Mug — Gold", true, [1399], "36054268"), product("hidden", "Hidden", false)],
      },
      "/shops/3/products.json?limit=50&page=2": { last_page: 2, data: [product("youth", "Crown Keepers Youth T-Shirt", true, [4200, 5355], "36021266")] },
    });
    const feed = await currentFeed(shop);
    expect(feed?.items.map((item) => item.title)).toEqual(["Coffee Mug", "Crown Keepers Youth T-Shirt"]);
    // The card shows the exact retail price of the lowest enabled variant.
    expect(feed?.items.map((item) => item.price)).toEqual(["$13.99", "$42.00"]);
    // The picture is the product's default mockup, not the first one Printify lists.
    expect(feed?.items[0]?.image).toBe("https://images-api.printify.com/mockup/mug/1/2/front.jpg?camera_label=front");
    // The link carries the number the shop's own product page uses.
    expect(feed?.items[0]?.href).toBe("https://merch.camethroughaudio.com/product/36054268");
    expect(feed?.items[1]?.href).toBe("https://merch.camethroughaudio.com/product/36021266");
    expect(feed?.items[1]?.category).toBe("tshirt");
  });

  it("shows the lowest enabled retail price, and never a disabled variant's price", async () => {
    // A disabled variant can carry Printify's own default pricing, so it never sets the card's price (founder,
    // 2026-12-14). Printify writes a variant's choice as colour first, then size (`["418","21"]` is Black / 5XL).
    const variants = [
      { price: 499, options: ["Black", "S"], is_enabled: false },
      { price: 2299, options: ["Black", "S"], is_enabled: true },
      { price: 1999, options: ["Black", "XS"], is_enabled: true },
      { price: 2499, options: ["Royal", "XS"], is_enabled: true },
    ];
    // The page names each colour by the variant's own option number: Black is 418, Royal is 425.
    const variantsOnPage = [
      { price: 499, options: ["418", "S"], is_enabled: false },
      { price: 2299, options: ["418", "S"], is_enabled: true },
      { price: 1999, options: ["418", "XS"], is_enabled: true },
      { price: 2499, options: ["425", "XS"], is_enabled: true },
      { price: 1999, options: ["425", "M"], is_enabled: false },
    ];
    const item = printifyItems(
      [{ ...product("eagle", "Eagle", true), variants: variantsOnPage }],
      [{ externalId: "418", label: "Black" }, { externalId: "425", label: "Royal" }],
    )[0];
    expect(item?.price).toBe("$19.99");
    // The quick view shows the exact price of the colour a shopper picks.
    expect(item?.colourPrices).toEqual({ Black: "$19.99", Royal: "$24.99" });
    // A product whose only variant is disabled has no price, so it is not drawn with a wrong one.
    expect(printifyItems([{ ...product("dead", "Dead", true), variants: [{ price: 499, is_enabled: false }] }])).toHaveLength(0);
    // A variant priced between $3.33 and $6.99 is the sticker sheet's own: the disabled $3.33 is skipped, and the enabled
    // price is the store's retail price.
    const sticker = printifyItems([
      {
        ...product("sheet", "Kiss-Cut Sticker Sheet", true),
        variants: [
          { price: 499, options: [2018, 2114], is_enabled: true },
          { price: 333, options: [2019, 2114], is_enabled: false },
          { price: 699, options: [2020, 2114], is_enabled: true },
          { price: 399, options: [2017, 2114], is_enabled: true },
        ],
      },
    ]);
    expect(sticker[0]?.price).toBe("$3.99");
  });

  it("shows Printify's price on the next read, so a price changed there lands by itself", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJprice-${Date.now()}`;
    const start = Date.now();
    const before = printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("eagle", "Eagle Tee", true, [2850], "36069760")] } });
    expect((await currentFeed(before, start))?.items[0]?.price).toBe("$28.50");
    // Later, the founder changes the price in Printify; two hours on, the card reads the new one.
    const after = printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("eagle", "Eagle Tee", true, [3199], "36069760")] } });
    expect((await currentFeed(after, start + MERCH_FEED_TTL_MS))?.items[0]?.price).toBe("$31.99");
  });

  it("keeps every card when a Printify product carries an id the shop's link does not", () => {
    // A Printify id (`6b1de…`) is not the link number (`36054268`). The shelf keeps both, and a new link number must not
    // put a second card beside the shelf's own.
    const shelf = CROWN_KEEPERS_ITEMS.filter((item) => item.id === "coffee-mug");
    const merged = mergeShelf(shelf, printifyItems([product("6b1de049279149d5bf0bbc22", "Coffee Mug", true, [1399], "99999999")]));
    // The shelf card is the one that stays: one card, the shelf's own id and the new price from Printify.
    expect(merged).toHaveLength(1);
    expect(merged[0]?.id).toBe("coffee-mug");
    expect(merged[0]?.price).toBe("$13.99");
  });

  it("leaves out a product with no price, so a half-read product never shows a wrong price", () => {
    expect(printifyItems([product("no-price", "No Price", true, [])])).toHaveLength(0);
    expect(printifyItems([product("hidden", "Hidden", false)])).toHaveLength(0);
    // A product with no picture keeps its card and draws the placeholder.
    const noPicture = { ...product("no-picture", "No Picture"), images: [] };
    expect(printifyItems([noPicture])[0]?.image).toBeUndefined();
    // No default mark keeps the first picture; one price shows no count.
    const first = { ...product("first", "First"), images: [{ src: "https://images-api.printify.com/mockup/first/a.jpg" }, { src: "https://images-api.printify.com/mockup/first/b.jpg" }] };
    expect(printifyItems([first])[0]?.image).toBe("https://images-api.printify.com/mockup/first/a.jpg");
    expect(printifyItems([product("one", "One", true, [1999, 1999])])[0]?.price).toBe("$19.99");
    expect(productPrice(0)).toBe("");
    expect(productPrice(4777)).toBe("$47.77");
    expect(productPrice(4200)).toBe("$42.00");
  });

  it("keeps a card's own place when the shop's product carries the same name", () => {
    // The shop's card for the mug carries /product/36054268?productId=6b1de…, and the shelf's mug is that product, so the
    // shop's price and picture land on the mug's card instead of a second mug beside it.
    const shop = parseFeedText(
      JSON.stringify([{ title: '"Crown Keepers" Coffee Mug "We Keep the Crown"', image: "https://img.test/mug.jpg", url: "https://merch.camethroughaudio.com/product/6b1de049279149d5bf0bbc22" }]),
    );
    const merged = mergeShelf(CROWN_KEEPERS_ITEMS, shop);
    expect(merged.filter((item) => item.image === "https://img.test/mug.jpg")).toHaveLength(1);
    expect(merged.find((item) => item.image === "https://img.test/mug.jpg")?.href).toContain("/product/6b1de049279149d5bf0bbc22");
    expect(merged.filter((item) => item.id === "coffee-mug")).toHaveLength(1);
    expect(CROWN_KEEPERS_ITEMS.map((item) => item.id)).toContain("coffee-mug");
  });

  it("keeps the fixed shelf for a shop with no product, and for a token that reads no storefront", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJempty-${Date.now()}`;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const empty = printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [] } });
    expect(await currentFeed(empty)).toBeNull();

    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJnone-${Date.now()}`;
    const noShop = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 })) as unknown as typeof fetch;
    expect(await currentFeed(noShop)).toBeNull();
    expect(CROWN_KEEPERS_ITEMS).toHaveLength(12);
  });

  it("changes nothing when the shop lists more products than three pages", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJlong-${Date.now()}`;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const long = printify({
      "/shops/3/products.json?limit=50&page=1": { last_page: 9, data: [product("a", "A")] },
      "/shops/3/products.json?limit=50&page=2": { last_page: 9, data: [product("b", "B")] },
      "/shops/3/products.json?limit=50&page=3": { last_page: 9, data: [product("c", "C")] },
    });
    expect(await currentFeed(long)).toBeNull();
  });
});

describe("the colour circles", () => {
  it("puts the shop's colours on a card, in its order and without an out of stock one", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJcircles-${Date.now()}`;
    const shop = withPages(
      printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("tee", "Tee", true, [2000], "36021266")] } }),
      () => swatchPage(),
    );
    const feed = await currentFeed(shop);
    expect(feed?.items[0]?.colors?.map((c) => c.name)).toEqual(["Black", "Royal"]);
    expect(feed?.items[0]?.colors?.map((c) => c.hex)).toEqual(["#000000", "#084f97"]);
    // The price still comes from Printify, and the circles draw no picture.
    expect(feed?.items[0]?.price).toBe("$20.00");
    expect(feed?.items[0]?.colors?.every((c) => !c.image)).toBe(true);
    // A product with no colour choice draws no row.
    expect(feed?.items[0]?.category).toBe("tshirt");
  });

  it("keeps the card when its shop page cannot be read, and drops a colour marked out of stock", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJcircle-b-${Date.now()}`;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const down = withPages(
      printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("mug", "Coffee Mug", true, [1399], "36054268")] } }),
      () => new Response("gone", { status: 500 }),
    );
    const kept = await currentFeed(down);
    expect(kept?.items).toHaveLength(1);
    expect(kept?.items[0]?.colors).toBeUndefined();

    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJcircle-c-${Date.now()}`;
    const escape = String.fromCharCode(92);
    const q = `${escape}"`;
    const stocked = new Response(
      `<html><button style=${q}background-color:#000000${q} title=${q}Black${q} aria-label=${q}Select Black${q}></button>` +
        `<button style=${q}background-color:#093d3d${q} title=${q}Marine Green (Out of stock)${q} aria-label=${q}Select Marine Green${q}></button>` +
        `<button style=${q}background-color:#084f97${q} title=${q}Royal${q} aria-label=${q}Select Royal${q}></button></html>`,
      { status: 200 },
    );
    const some = withPages(printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("tee", "Tee", true, [2000], "36021266")] } }), () => stocked);
    expect((await currentFeed(some))?.items[0]?.colors?.map((c) => c.name)).toEqual(["Black", "Royal"]);
  });
});
