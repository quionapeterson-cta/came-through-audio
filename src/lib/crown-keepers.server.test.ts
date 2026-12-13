import { afterEach, describe, expect, it, vi } from "vitest";
import { currentFeed, feedFromText, feedToken, feedUrl, MERCH_FEED_TTL_MS, shopFromList } from "./crown-keepers.server";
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

const product = (id: string, title: string, visible = true) => ({ id, title, visible, images: [{ src: `https://img.test/${id}.jpg` }] });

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

  it("reads every product of the storefront across its pages, and takes price and picture from the shop's own page", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJshop-${Date.now()}`;
    const shop = withPages(
      printify({
        "/shops/3/products.json?limit=50&page=1": {
          last_page: 2,
          data: [product("36054268", "Coffee Mug — Gold"), product("hidden", "Hidden", false)],
        },
        "/shops/3/products.json?limit=50&page=2": { last_page: 2, data: [product("36021266", "Crown Keepers Youth T-Shirt")] },
      }),
      shopPage([
        { id: "36054268", title: "Coffee Mug — Gold", link: "36054268/coffee-mug", price: 1399 },
        { id: "36021266", title: "Crown Keepers Youth T-Shirt", link: "36021266/crown-keepers-youth-t-shirt", price: 4200 },
      ]),
    );
    const feed = await currentFeed(shop);
    expect(feed?.items.map((item) => item.title)).toEqual(["Coffee Mug", "Crown Keepers Youth T-Shirt"]);
    // The price is the one the shop shows, not the one Printify's API lists.
    expect(feed?.items.map((item) => item.price)).toEqual(["$13.99", "$42.00"]);
    expect(feed?.items[0]?.image).toBe("https://images-api.printify.com/mockup/36054268/1/2/x.jpg?camera_label=front");
    expect(feed?.items[0]?.href).toBe("https://merch.camethroughaudio.com/product/36054268/coffee-mug");
  });

  it("shows the colours of each product from its own page, and none when the page lists no swatch", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = "eyJcolor-a";
    const shop = withPages(
      printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("36021266", "Crown Keepers Youth T-Shirt")] } }),
      (url) =>
        String(url).includes("/product/")
          ? swatchPage()
          : shopPage([{ id: "36021266", title: "Crown Keepers Youth T-Shirt", link: "36021266/crown-keepers-youth-t-shirt", price: 4200 }])(),
    );
    const feed = await currentFeed(shop);
    // The colours are the page's own swatches, each with the picture the shop keeps for that colour.
    expect(feed?.items[0]?.colors?.map((c) => c.name)).toEqual(["Black", "Royal"]);
    expect(feed?.items[0]?.colors?.map((c) => c.hex)).toEqual(["#000000", "#084f97"]);
    // The shop's own picture is kept for each colour, and a picture from a colour the page does not list is not.
    expect(feed?.items[0]?.colors?.[0]?.image).toContain("/6b1dc7871ce7b0e3020d44bd/114279/98424/");
    expect(feed?.items[0]?.colors?.[1]?.image).toContain("/6b1dc7871ce7b0e3020d44bd/114280/98424/");

    // A page with no swatch leaves the card without colours, so a mug draws no row.
    process.env["PRINTIFY_PRODUCT_FEED"] = "eyJcolor-b";
    const plain = withPages(
      printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("36054268", "Coffee Mug")] } }),
      (url) =>
        String(url).includes("/product/")
          ? new Response("<html>no colours</html>", { status: 500 })
          : shopPage([{ id: "36054268", title: "Coffee Mug", link: "36054268/coffee-mug", price: 1399 }])(),
    );
    expect((await currentFeed(plain))?.items[0]?.colors).toBeUndefined();
  });

  it("keeps the fixed shelf when the shop's own page cannot be read", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJhalf-${Date.now()}`;
    const shop = withPages(
      printify({ "/shops/3/products.json?limit=50&page=1": { last_page: 1, data: [product("mug", "Coffee Mug")] } }),
      () => new Response("gone", { status: 500 }),
    );
    expect(await currentFeed(shop)).toBeNull();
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
    expect(CROWN_KEEPERS_ITEMS).toHaveLength(5);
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
