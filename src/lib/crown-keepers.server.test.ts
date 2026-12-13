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

describe("reading the shop through the Printify token", () => {
  it("keeps the token off the page, and reads only the storefront shop", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = "  eyJtoken  ";
    expect(feedToken()).toBe("eyJtoken");
    expect(feedUrl()).toBeNull();
    // A pasted link is read as a link; the token path is not taken.
    process.env["PRINTIFY_PRODUCT_FEED"] = "https://shop.test/feed.json";
    expect(feedToken()).toBeNull();
    expect(shopFromList(SHOPS)?.id).toBe(3);
    expect(shopFromList([{ id: 2, sales_channel: "tiktok" }])).toBeNull();
  });

  it("reads every product of the storefront across its pages and skips a hidden one", async () => {
    process.env["PRINTIFY_PRODUCT_FEED"] = `eyJshop-${Date.now()}`;
    const shop = printify({
      "/shops/3/products.json?limit=50&page=1": {
        last_page: 2,
        data: [product("mug", "Coffee Mug"), product("hidden", "Hidden", false)],
      },
      "/shops/3/products.json?limit=50&page=2": { last_page: 2, data: [product("6b1dc7871ce7b0e3020d44bd", "Crown Keepers Youth T-Shirt")] },
    });
    const feed = await currentFeed(shop);
    expect(feed?.items.map((item) => item.title)).toEqual(["Coffee Mug", "Crown Keepers Youth T-Shirt"]);
    expect(feed?.items[0]?.image).toBe("https://img.test/mug.jpg");
  });

  it("keeps a card's own place when the shop's product carries the same name", () => {
    // The shop sells a mug on /product/36054268 that Printify calls a long "Crown Keepers" coffee mug, and the card is the
    // mug's, so its picture and the card's link are one card.
    const shop = parseFeedText(
      JSON.stringify([{ title: '"Crown Keepers" Coffee Mug "We Keep the Crown"', image: "https://img.test/mug.jpg", url: "https://merch.camethroughaudio.com/product/6b1de049279149d5bf0bbc22" }]),
    );
    const merged = mergeShelf(CROWN_KEEPERS_ITEMS, shop);
    expect(merged.filter((item) => item.image === "https://img.test/mug.jpg")).toHaveLength(1);
    expect(merged.find((item) => item.image === "https://img.test/mug.jpg")?.href).toContain("/product/6b1de049279149d5bf0bbc22");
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
