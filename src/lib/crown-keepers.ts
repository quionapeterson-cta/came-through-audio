/**
 * Crown Keepers official merch (founder, 2026-12-13): the label's own print-on-demand line on Printify, sold beside CTA
 * Roster Beats on `/store/cta` -> Merch. A beat upload stays a beat, so the merch is a list here, not a store row.
 *
 * The shop address is the Printify store's public page, and every item opens the store until the founder pastes that
 * item's own product link (`href`) and its mockup picture (`image`). Nothing here is a beat, a price tier or a checkout:
 * "Shop Official Gear" leaves the site in a new tab, so no licensing or Stripe code is touched.
 */
export const CROWN_KEEPERS_NAME = "Crown Keepers";

/** The live Crown Keepers Printify store. */
export const CROWN_KEEPERS_URL = "https://printify.me";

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

/** The items the founder listed (2026-12-13). More come as they publish. */
export const CROWN_KEEPERS_ITEMS: CrownKeepersItem[] = [
  { id: "hardcover-journal", title: "Hardcover Journal", price: "$19.99", href: CROWN_KEEPERS_URL, kind: "journal" },
  { id: "graphic-tee", title: "Graphic T-Shirt", price: "$53.55", href: CROWN_KEEPERS_URL, kind: "shirt" },
  { id: "vinyl-sticker-sheet", title: "Vinyl Sticker Sheet", price: "$4.99", href: CROWN_KEEPERS_URL, kind: "sticker" },
  { id: "snapback-hat", title: "Snapback Hat", price: "$60.00", href: CROWN_KEEPERS_URL, kind: "hat" },
];

/**
 * Where the editable product manager keeps its list: this browser, for this account. It is a draft shelf, never a
 * published one, so a paste shows at once and a broken paste is dropped instead of blanking the grid.
 */
export function merchStorageKey(userId?: string | null): string {
  return `cta.merch.${userId || "anon"}`;
}

/** One pasted link may be the store itself, so anything that is not http(s) falls back to the shop. */
export function crownKeepersHref(item: Partial<CrownKeepersItem> | null | undefined): string {
  const href = (item?.href ?? "").trim();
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
