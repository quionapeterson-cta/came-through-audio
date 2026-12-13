import { mockupFace } from "./crown-keepers";

/**
 * The products the shop's own first page lists (founder, 2026-12-13). The Came Through Audio shop serves its whole
 * catalogue inside that one page, and each product carries the facts a card needs: its own page path, the price it shows
 * and its first mockup. Reading that page is the whole read, so the site shows the price the shop takes, not a range
 * from Printify's API, and a new price, mockup or product lands by itself.
 *
 * The page's own data travels escaped, with backslashes before its quotes (`\"id\":36021266`). This reader walks that text
 * itself instead of matching it with a pattern, so one backslash or two, and a name with its own unescaped quotes, read
 * the same. One product's block runs from its own `id` to the next product's, so a product can never borrow a
 * neighbour's price or picture.
 */

/** One product as the shop's own page lists it. */
export type ShopCard = {
  /** The product's Printify id, which is the id the shop's page carries. */
  id: string;
  /** The name the shop lists it under, empty when the shop gives none. */
  title: string;
  /** The shop's own page for it, `/product/36021266/crown-keepers-youth-t-shirt`. */
  path: string;
  /** The price the shop shows, in cents (`4200` is $42.00). */
  price: number;
  /** The first mockup of the product, the face its card shows; empty when it has none. */
  image: string;
};

/**
 * The text with its escapes read as letters, so it can be searched plainly: `\u0026` is an ampersand, `\u003d` an equals
 * sign, and one backslash or two before a quote or a slash is none. HTML entities become the letters they stand for.
 */
function plain(raw: string): string {
  return raw
    .replace(/\\u0026/g, "&")
    .replace(/\\u003d/g, "=")
    .replace(/\\{1,2}(?=["\\/])/g, "")
    .replace(/\\{2,}/g, "\\")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'");
}

/**
 * Where each product starts: its own numbered `"id":<number>`, and the `"title":` that follows. The shop numbers every
 * product; its name for the product is not needed to draw a card.
 */
const START = /"id":(\d{6,}),"title":/g;

/** One text field's value from a product's block: everything after `"name":"` up to the closing quote. */
function field(block: string, name: string): string | null {
  const marker = `"${name}":"`;
  const at = block.indexOf(marker);
  if (at < 0) return null;
  const rest = block.slice(at + marker.length);
  const end = rest.indexOf('"');
  return (end < 0 ? rest : rest.slice(0, end)).trim();
}

/** A number field (`retailPrice` is written with no quotes around it). */
function numeric(block: string, name: string): number {
  const marker = `"${name}":`;
  const at = block.indexOf(marker);
  if (at < 0) return 0;
  return Number(/^\d+/.exec(block.slice(at + marker.length))?.[0] ?? 0);
}

/**
 * The name the shop lists. The shop writes the quotes inside a name without a backslash, so the name ends at the last
 * quote before the next field — `","` or `\`",` — rather than at its first quote.
 */
export function cardName(block: string): string {
  const marker = '"title":"';
  const at = block.indexOf(marker);
  if (at < 0) return "";
  const rest = block.slice(at + marker.length);
  const end = rest.search(/\\{0,2}(?:",\\{0,2}"|\\",)/);
  return (end < 0 ? rest : rest.slice(0, end)).replace(/\\?"/g, '"').trim();
}

/**
 * The shop's product list from its own page. A product with no page path or no price is left out, because no card can
 * be drawn from it; a product with no picture keeps its card and draws the placeholder.
 */
export function shopCards(html: string): ShopCard[] {
  const page = plain(html);
  const starts = [...page.matchAll(START)].map((m) => ({ id: m[1] as string, at: m.index ?? 0 }));
  const cards: ShopCard[] = [];
  for (let i = 0; i < starts.length; i += 1) {
    const start = starts[i] as { id: string; at: number };
    const block = page.slice(start.at, starts[i + 1]?.at ?? page.length);
    const path = field(block, "path") ?? "";
    const price = numeric(block, "retailPrice");
    if (!path.startsWith("/product/") || !(price > 0)) continue;
    cards.push({
      id: start.id,
      title: cardName(block),
      path,
      price,
      image: mockupFace(field(block, "image") ?? ""),
    });
  }
  return cards;
}
