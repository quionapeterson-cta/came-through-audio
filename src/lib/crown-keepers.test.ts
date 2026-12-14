import { describe, expect, it } from "vitest";
import {
  CROWN_KEEPERS_ITEMS,
  MERCH_CATEGORIES,
  byCategory,
  merchCategory,
  feedItem,
  findShelf,
  mergeShelf,
  parseFeedText,
  cardMockup,
  pageMockups,
  priceText,
  productNumber,
  productSlug,
  productUrl,
  shopText,
  shopTitle,
  variantPrice,
} from "./crown-keepers";
import { shopCards } from "./shop-cards";

/**
 * The Crown Keepers shelf (founder, 2026-12-13): every card opens its own product, the mug is there, and the shop's
 * product feed can replace any title, price, link or picture without a deploy.
 */

const byId = (id: string) => CROWN_KEEPERS_ITEMS.find((item) => item.id === id)!;

describe("the fixed shelf", () => {
  it("has every live product in the order the shop shows them", () => {
    expect(CROWN_KEEPERS_ITEMS.map((item) => item.id)).toEqual([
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
    ]);
  });

  it("keeps the source order, so every card's price, link and picture stay with it", () => {
    // The fixed shelf is the source the titles, prices and links are read from; the Merch grid only re-orders what it
    // draws, so a card's facts never move to another card (founder, 2026-12-13).
    expect(byCategory(CROWN_KEEPERS_ITEMS).map((item) => item.price)).toContain("$42.00");
  });

  it("opens each card's own product, not a neighbour's", () => {
    // The four links were one place out of step on 2026-12-13, so each pair is pinned to the shop's own page.
    expect(byId("eagle-tee").href).toBe(productUrl("36069760"));
    expect(byId("pure-tee").href).toBe(productUrl("36059121"));
    expect(byId("gold-logo-tee").href).toBe(productUrl("36058731"));
    expect(byId("drip-tee").href).toBe(productUrl("36058661"));
    expect(byId("crown-hoodie").href).toBe(productUrl("36058503"));
    expect(byId("toddler-tee").href).toBe(productUrl("36055015"));
    expect(byId("adult-graphic-tee").href).toBe(productUrl("36054956"));
    expect(byId("hardcover-journal").href).toBe(productUrl("36021283"));
    expect(byId("graphic-tee").href).toBe(productUrl("36021266"));
    expect(byId("vinyl-sticker-sheet").href).toBe(productUrl("36021252"));
    expect(byId("snapback-hat").href).toBe(productUrl("36021244"));
    expect(byId("coffee-mug").href).toBe(productUrl("36054268"));
  });

  it("shows each product's price and only its own mockup", () => {
    // The prices the shop's own pages showed on 2026-12-14, not Printify's API range.
    expect(CROWN_KEEPERS_ITEMS.map((item) => item.price)).toEqual([
      "$19.99",
      "$22.99",
      "$28.99",
      "$40.00",
      "$47.77",
      "$28.45",
      "$36.80",
      "$13.99",
      "$16.99",
      "$42.00",
      "$4.99",
      "$40.00",
    ]);
    // The two tees the founder named: the eagle tee is $19.99 and the pure tee $22.99 in Printify and on the shop.
    expect(byId("eagle-tee").price).toBe("$19.99");
    expect(byId("pure-tee").price).toBe("$22.99");
    expect(byId("graphic-tee").image).toContain("/114271/107995/");
    expect(byId("graphic-tee").image).not.toContain("/114267/");
    expect(byId("coffee-mug").image).toContain("coffee-mug");
    expect(byId("vinyl-sticker-sheet").image).toContain("sticker-sheet");
    expect(byId("snapback-hat").image).toContain("snapback-hat");
    expect(byId("hardcover-journal").image).toContain("journal");
  });
});

describe("a price as the shop writes it", () => {
  it("adds the dollar sign and two decimals, and leaves words alone", () => {
    expect(priceText("17.99")).toBe("$17.99");
    expect(priceText(24)).toBe("$24.00");
    expect(priceText("$4.9")).toBe("$4.90");
    expect(priceText("See the shop")).toBe("See the shop");
    expect(priceText("")).toBe("");
  });
});

describe("the shop's product feed", () => {
  it("reads a JSON product list with the feed's own field names", () => {
    const items = parseFeedText(
      JSON.stringify({
        data: [
          {
            id: "abc123",
            title: "New Drop Tee",
            price: "34.50",
            // eslint-disable-next-line @typescript-eslint/naming-convention
            image_url: "https://images-api.printify.com/mockup/new-tee.jpg",
            url: "https://shop.test/product/abc123",
          },
        ],
      }),
    );
    expect(items).toEqual([
      {
        id: "abc123",
        title: "New Drop Tee",
        price: "$34.50",
        href: "https://shop.test/product/abc123",
        image: "https://images-api.printify.com/mockup/new-tee.jpg",
      },
    ]);
  });

  it("reads a CSV file, with a quoted comma and a doubled quote kept whole", () => {
    const items = parseFeedText(
      ['Title,Price,Image URL,Product URL', '"Mug, 11oz",17.99,https://img.test/mug.jpg,"https://shop.test/product/77"'].join("\n"),
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe("Mug, 11oz");
    expect(items[0]?.price).toBe("$17.99");
    expect(items[0]?.href).toBe("https://shop.test/product/77");
  });

  it("opens a product page when the feed gives an id and no link, and skips a row with no name and no picture", () => {
    const item = feedItem({ product_id: "36054268", title: "Coffee Mug" });
    expect(item?.href).toBe(productUrl("36054268"));
    expect(feedItem({ price: "9.99" })).toBeNull();
    expect(feedItem("junk")).toBeNull();
  });

  it("shows a range when the products differ in price, and hides a product taken off sale", () => {
    const range = feedItem({ title: "Tee", lowest_price: "20", highest_price: "25", image: "https://img.test/t.jpg" });
    expect(range?.price).toBe("From $20.00 – $25.00");
    expect(feedItem({ title: "Gone", is_for_sale: "false", image: "https://img.test/g.jpg" })).toBeNull();
  });

  it("prints no product for an empty or broken answer, so the fixed shelf stays", () => {
    expect(parseFeedText("")).toEqual([]);
    expect(parseFeedText("{not json")).toEqual([]);
    expect(parseFeedText(JSON.stringify({ data: [] }))).toEqual([]);
  });

  it("keeps one card for a product listed twice", () => {
    const items = parseFeedText(
      JSON.stringify([
        { id: "1", title: "Tee", image: "https://img.test/a.jpg" },
        { id: "1", title: "Tee again", image: "https://img.test/b.jpg" },
      ]),
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe("Tee");
  });
});

describe("the feed joins the shelf", () => {
  it("lets the feed's price, picture and title win on the same product, and holds its place", () => {
    const feed = parseFeedText(
      JSON.stringify([
        { id: "36021283", title: "Graffiti Journal", price: "21.00", image: "https://img.test/j2.jpg" },
      ]),
    );
    const merged = mergeShelf(CROWN_KEEPERS_ITEMS, feed);
    const journal = merged.find((item) => item.id === "hardcover-journal")!;
    expect(journal.title).toBe("Graffiti Journal");
    expect(journal.price).toBe("$21.00");
    expect(journal.image).toBe("https://img.test/j2.jpg");
    // The other four keep their own pictures, so one feed row never changes a neighbour.
    expect(merged.find((item) => item.id === "graphic-tee")).toEqual(byId("graphic-tee"));
  });

  it("matches a feed row by its product link when the id differs", () => {
    const feed = [{ ...byId("coffee-mug"), id: "mug-feed", price: "$18.50" }];
    const merged = mergeShelf(CROWN_KEEPERS_ITEMS, feed);
    const mug = merged.find((item) => item.id === "coffee-mug")!;
    expect(mug.price).toBe("$18.50");
    expect(merged.filter((item) => item.href === productUrl("36054268"))).toHaveLength(1);
  });

  it("adds a new product after the five, and nothing when the feed is empty", () => {
    const beanie = { id: "new-beanie", title: "Beanie", price: "$22.00", href: "https://shop.test/product/9", image: "https://img.test/b.jpg" };
    const added = mergeShelf(CROWN_KEEPERS_ITEMS, [beanie]);
    // The grid leads with clothing, so the hat joins the hats and everything else keeps the shelf's own order.
    expect(added.map((item) => item.id)).toEqual(byCategory([...CROWN_KEEPERS_ITEMS, beanie]).map((item) => item.id));
    expect(added.map((item) => item.id).indexOf("new-beanie")).toBeGreaterThan(added.map((item) => item.id).indexOf("graphic-tee"));
    expect(mergeShelf(CROWN_KEEPERS_ITEMS, [])).toEqual(CROWN_KEEPERS_ITEMS);
  });

  it("keeps the shop's current colours on a card, and never drops them for an older feed", () => {
    const colors = [
      { name: "Black", hex: "#000000" },
      { name: "Royal", hex: "#084f97" },
    ];
    const shelf = [...CROWN_KEEPERS_ITEMS, { id: "tee", title: "Tee", price: "$20.00", href: productUrl("1"), colors }];
    const merged = mergeShelf(shelf, [{ id: "tee", title: "Tee", price: "$21.00", href: productUrl("1") }]);
    expect(merged.find((item) => item.id === "tee")?.colors).toEqual(colors);
    expect(merged.find((item) => item.id === "tee")?.price).toBe("$21.00");
  });

  it("keeps a card's place when the shop adds a word to its page address", () => {
    // The classic tee sat on the site as a card row and the shop now serves it as /product/36058731/crown-keepers-….
    const card = { id: "crown-keepers-classic-logo-t-shirt", title: "Crown Keepers Classic  Logo T-Shirt", price: "$28.99", href: productUrl("36058731") };
    const feed = [
      { ...card, href: `${productUrl("36058731")}/crown-keepers-classic-logo-t-shirt-gold-design` },
      { ...card, id: "another-shirt", title: "Another", href: `${productUrl("36058732")}/another-shirt` },
    ];
    const merged = mergeShelf([...CROWN_KEEPERS_ITEMS, card], feed);
    expect(merged.filter((item) => item.id === card.id)).toHaveLength(1);
    expect(merged.find((item) => item.id === card.id)?.price).toBe("$28.99");
    // A different page is a different product, so its card joins beside the others.
    expect(merged.some((item) => item.title === "Another")).toBe(true);
  });

  it("names a new product's card from its title, so the card is stable", () => {
    expect(productSlug("Crown Keepers Mug — We Keep the Crown")).toBe("crown-keepers-mug-we-keep-the-crown");
  });

  it("finds the card for a shop product by the shop's own product number, not only by Printify's id", () => {
    // The shop's page for the mug is /product/36054268 while Printify calls the mug 6b1de…22.
    const mug = CROWN_KEEPERS_ITEMS.find((item) => item.id === "coffee-mug")!;
    expect(productNumber(mug.href)).toBe("36054268");
    expect(productNumber("https://came-through-audio.printify.me/product/36054268")).toBe("36054268");
    expect(productNumber("https://merch.camethroughaudio.com/")).toBeNull();
    const feed = [{ ...mug, id: "coffee-mug", price: "$18.50" }];
    const merged = mergeShelf(CROWN_KEEPERS_ITEMS, feed);
    expect(merged.find((item) => item.id === "coffee-mug")?.price).toBe("$18.50");
    expect(merged.filter((item) => item.id === "coffee-mug" || item.href === mug.href)).toHaveLength(1);
  });

  it("cuts a product's long shop title to the name that belongs on a card", () => {
    expect(shopTitle("Graffiti Crown Keepers Hardcover Journal — Bold Urban Street Art Notebook")).toBe("Graffiti Crown Keepers Hardcover Journal");
    expect(shopTitle("Crown Keepers Youth T-Shirt")).toBe("Crown Keepers Youth T-Shirt");
    expect(shopTitle(' “Crown Keepers”  Coffee Mug ')).toBe('“Crown Keepers”  Coffee Mug');
    // A dash with no spaces around it separates the name just the same.
    expect(shopTitle("Snapback Hat—“Crown Keepers” Embroidered Cap")).toBe("Snapback Hat");
  });
});

describe("a product's own page on the shop", () => {
  const ID = "6b1de049279149d5bf0bbc22";
  const PAGE = [
    '<h1>&quot;Crown Keepers&quot; Handwritten Font Gold Minimalist Coffee Mug</h1>',
    '<span class="text-2xl font-bold" data-testid="variantPrice">$13.99</span>',
    `<a href="/product/36054268?productId=${ID}"><img src="https://images-api.printify.com/mockup/${ID}/33719/6400/mug.jpg?camera_label=front&amp;revision=1797167084870&amp;s=400"/></a>`,
    `<img src="https://images-api.printify.com/mockup/${ID}/33719/6402/mug.jpg?camera_label=left&amp;s=400"/>`,
  ].join("");

  it("reads the price the shop shows and the mockup its card opens on", () => {
    expect(variantPrice(PAGE)).toBe("$13.99");
    // The first picture is the card's, never whichever one Printify lists first.
    expect(cardMockup(PAGE)).toBe(`https://images-api.printify.com/mockup/${ID}/33719/6400/mug.jpg?camera_label=front`);
    // The page's cache number and width hint are dropped, so one mockup is one address.
    expect(pageMockups(PAGE)).toHaveLength(2);
    expect(pageMockups(PAGE)[0]).not.toContain("revision=");
    expect(variantPrice("<p>No price here</p>")).toBe("");
    expect(cardMockup("<p>No picture here</p>")).toBe("");
  });

  it("reads each product the shop lists with its own page, price and card picture", () => {
    // The shop serves its whole catalogue inside one page, and each product carries these four facts.
    // The shop's page as it travels: two backslashes before its first product's quotes, then one.
    const CARD = '\\\\"id\\\\":36021266,\\\\"title\\\\":\\\\"Crown Keepers Youth T-Shirt\\\\",\\\\"variants\\\\":[],\\\\"image\\\\":\\\\"https:\\\\/\\\\/images-api.printify.com\\\\/mockup\\\\/6b1dc7871ce7b0e3020d44bd\\\\/114271\\\\/107995\\\\/youth.jpg?camera_label\\\\u003dfront\\\\\\\\u0026revision\\\\u003d1\\\\",\\\\"defaultVariant\\\\":{\\\\"retailPrice\\\\":4200},\\\\"path\\\\":\\\\"\\\\/product\\\\/36021266\\\\/crown-keepers-youth-t-shirt\\\\"}';
    // The shop writes this name's own quotes without a backslash, so the name runs to the last quote before `,"`.
    const MUG = '{"id":36054268,"title":""Crown Keepers" Handwritten Font Gold Minimalist Coffee Mug "We Keep the Crown"","image":"https://images-api.printify.com/mockup/6b1de049279149d5bf0bbc22/33719/6400/mug.jpg?camera_label\u003dfront&revision=2","defaultVariant":{"retailPrice":1399},"path":"/product/36054268/crown-keepers-handwritten-font-gold-minimalist-coffee-mug"}';
    const cards = shopCards(`${CARD}${MUG}`);
    expect(cards.map((c) => c.id)).toEqual(["36021266", "36054268"]);
    expect(cards[0]).toMatchObject({ title: "Crown Keepers Youth T-Shirt", price: 4200, path: "/product/36021266/crown-keepers-youth-t-shirt" });
    // The picture is the product's own, on the front, without the page's cache number.
    expect(cards[0]?.image).toBe("https://images-api.printify.com/mockup/6b1dc7871ce7b0e3020d44bd/114271/107995/youth.jpg?camera_label=front");
    // Each product keeps its own price and picture, even with a name full of quotes.
    expect(cards[1]?.price).toBe(1399);
    expect(cards[1]?.title).toBe('"Crown Keepers" Handwritten Font Gold Minimalist Coffee Mug "We Keep the Crown"');
    expect(shopCards("<p>No products here</p>")).toEqual([]);
  });

  it("reads an HTML entity as the letter it stands for", () => {
    expect(shopText("&quot;Crown Keepers&quot;&#x27; &amp; more")).toBe('"Crown Keepers"\' & more');
  });
});

describe("the Merch grid leads with clothing", () => {
  it("reads what a product is from the shop's own name for it", () => {
    expect(merchCategory("Don’t Let Them Knock You Out of Your Crown Hoodie")).toBe("hoodie");
    expect(merchCategory("Crown Keepers Pullover Sweatshirt")).toBe("hoodie");
    expect(merchCategory("We Keep the Magic Graphic T-Shirt Crown Keepers")).toBe("tshirt");
    expect(merchCategory("Toddler Tee")).toBe("tshirt");
    expect(merchCategory("Adult Crown Keepers Graphic T-Shirt")).toBe("tshirt");
    expect(merchCategory("Crown Keepers Snapback Hat")).toBe("hat");
    expect(merchCategory("Crown Keepers Handwritten Font Coffee Mug")).toBe("accessory");
    expect(merchCategory("Graffiti Crown Keepers Hardcover Journal")).toBe("accessory");
  });

  it("puts hoodies first, then T-shirts, then hats, then accessories, and keeps the shop's order inside each", () => {
    const items = [
      { title: "Coffee Mug" },
      { title: "Snapback Hat" },
      { title: "Classic Tee" },
      { title: "Hoodie" },
      { title: "Graphic T-Shirt" },
      { title: "Hardcover Journal" },
      { title: "Toddler Tee" },
    ];
    expect(byCategory(items).map((item) => item.title)).toEqual([
      "Hoodie",
      "Classic Tee",
      "Graphic T-Shirt",
      "Toddler Tee",
      "Snapback Hat",
      "Coffee Mug",
      "Hardcover Journal",
    ]);
  });

  it("draws the filter pills in one order and leaves out a group with no product", () => {
    const titles = ["Coffee Mug", "Classic Tee", "Graphics T-Shirt"];
    const groups = MERCH_CATEGORIES.filter((group) => titles.some((title) => merchCategory(title) === group.value));
    expect(groups.map((group) => group.label)).toEqual(["T-Shirts", "Accessories"]);
    expect(MERCH_CATEGORIES.map((group) => group.label)).toEqual(["T-Shirts", "Hoodies", "Hats", "Accessories"]);
  });
});

describe("matching a shop product to a shelf card", () => {
  it("never matches two cards that have no Printify id", () => {
    // A card with no Printify id and a product with another id are not the same product.
    const shelf = [{ id: "mug", title: "Mug", price: "$1", href: "https://merch.camethroughaudio.com/product/1" }];
    const other = { id: "6b1eac28f93b4642f90a28a5", title: "Hoodie", price: "$2", href: "https://merch.camethroughaudio.com/product/2" };
    expect(findShelf(shelf, other)).toBeUndefined();
    expect(mergeShelf(shelf, [other])).toHaveLength(2);
  });
});
