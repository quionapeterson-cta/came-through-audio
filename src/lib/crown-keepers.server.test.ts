import { afterEach, describe, expect, it, vi } from "vitest";
import { currentFeed, feedFromText, feedUrl, MERCH_FEED_TTL_MS } from "./crown-keepers.server";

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
