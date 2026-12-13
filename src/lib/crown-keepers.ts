/**
 * Crown Keepers official merch (founder, 2026-12-13): the label's own print-on-demand line on Printify, sold beside CTA
 * Roster Beats on `/store/cta` -> Merch. A beat upload stays a beat, so the merch is a list here, not a store row.
 *
 * The shop address is the Printify store's public page, each item opens its own product page with its own mockup, and
 * the founder can replace either with a paste in the product manager. Nothing here is a beat, a price tier or a checkout:
 * "Shop Official Gear" leaves the site in a new tab, so no licensing or Stripe code is touched.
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
  /** The item's own Printify link; empty shows the store until the founder pastes the product link. */
  href: string;
  /** A mockup picture's address; empty draws the item's initials instead. */
  image?: string;
  /** Larger pictures are not needed on a thumb, so the card can crop the mockup itself. */
  kind?: "journal" | "shirt" | "sticker" | "hat";
};

/**
 * The live products on the Crown Keepers store, read at https://merch.camethroughaudio.com on 2026-12-13. Each
 * item opens its own product page, and the picture is that product's own mockup, so a click lands on the item and not the
 * shop front. Prices are the shop's own until the founder changes them in the product manager.
 */
export const CROWN_KEEPERS_ITEMS: CrownKeepersItem[] = [
  {
    id: "hardcover-journal",
    title: "Hardcover Journal",
    price: "$19.99",
    href: productUrl("36021266"),
    image: mockupUrl("6b1dc78d1ce7b0e3020d44bf/65223/7338/graffiti-crown-keepers-hardcover-journal-bold-urban-street-art-notebook"),
    kind: "journal",
  },
  {
    id: "graphic-tee",
    // Youth sizes only (founder, 2026-12-13), so the card says so and nobody buys it expecting adult sizes.
    title: "Youth Graphic T-Shirt",
    price: "$53.55",
    href: productUrl("36021252"),
    image: mockupUrl("6b1dc7871ce7b0e3020d44bd/114267/107995/youth-crown-keepers-graphic-tshirt-we-keep-the-crown-street-art-crown-design"),
    kind: "shirt",
  },
  {
    id: "vinyl-sticker-sheet",
    title: "Vinyl Sticker Sheet",
    price: "$4.99",
    href: productUrl("36021244"),
    image: mockupUrl("6b1dc78d1ce7b0e3020d44c0/45750/16655/kiss-cut-sticker-sheet-dont-let-em-knock-you-out-your-crown-motivational-vinyl-stickers-flame-crown-diamond-nah"),
    kind: "sticker",
  },
  {
    id: "snapback-hat",
    title: "Snapback Hat",
    price: "$60.00",
    href: productUrl("36021283"),
    image: mockupUrl("6b1dc78d1ce7b0e3020d44c1/118985/110262/snapback-hat-crown-keepers-we-keep-the-crown-embroidered-streetwear-cap"),
    kind: "hat",
  },
];

/** One product's own page on the store, by the id the store's product links carry. */
export function productUrl(id: string): string {
  return `${CROWN_KEEPERS_URL}/product/${id}`;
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

/**
 * Where the editable product manager keeps its list: this browser, for this account. It is a draft shelf, never a
 * published one, so a paste shows at once and a broken paste is dropped instead of blanking the grid.
 */
export function merchStorageKey(userId?: string | null): string {
  return `cta.merch.${userId || "anon"}`;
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

/**
 * The manager's saved list, read defensively: a value that is not an item list returns the published items, and each
 * row keeps only the four fields the card draws.
 */
export function parseMerchList(raw: string | null): CrownKeepersItem[] | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return null;
    const out: CrownKeepersItem[] = [];
    value.forEach((row, i) => {
      if (!row || typeof row !== "object") return;
      const item = row as Record<string, unknown>;
      const text = (key: string, max: number) => {
        const value = item[key];
        return typeof value === "string" ? value.trim().slice(0, max) : "";
      };
      const title = text("title", 80);
      if (!title) return;
      const id = text("id", 60);
      out.push({
        id: id || `item-${i}`,
        title,
        price: text("price", 20),
        href: text("href", 500),
        image: text("image", 500),
      });
    });
    return out.length ? out : null;
  } catch {
    return null;
  }
}
