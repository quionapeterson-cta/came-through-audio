import { mockupFace } from "./crown-keepers";
import { inkOf, readJpeg } from "./tiny-jpeg";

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
 * The colour a picture is printed on, read from its own pixels: the shop shows each face at 400 pixels, so the read is a
 * small picture and never the full one. Null when the picture cannot be read, and the colour then keeps no picture.
 */

export async function colourInk(url: string, fetcher: typeof fetch = fetch): Promise<[number, number, number] | null> {
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    const image = readJpeg(await res.arrayBuffer());
    return image ? inkOf(image) : null;
  } catch {
    return null;
  }
}

/** The middle of two colours, each its full red, green and blue. */
function meanRgb(hexes: string[]): [number, number, number] | null {
  const read = hexes.map((hex) => /^#([0-9a-f]{6})$/i.exec(hex.trim())).filter((m): m is RegExpExecArray => Boolean(m));
  if (!read.length) return null;
  const sum = read.reduce<[number, number, number]>(
    (acc, m) => {
      const n = parseInt(m[1] as string, 16);
      return [acc[0] + ((n >> 16) & 255), acc[1] + ((n >> 8) & 255), acc[2] + (n & 255)];
    },
    [0, 0, 0],
  );
  return [sum[0] / read.length, sum[1] / read.length, sum[2] / read.length];
}

/** A colour as lightness, how green or red it is, and how blue or yellow it is, so two colours can be compared by eye. */
function lab(rgb: number[]): [number, number, number] {
  const f = (v: number) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
  const [r, g, b] = [f((rgb[0] ?? 0) / 255), f((rgb[1] ?? 0) / 255), f((rgb[2] ?? 0) / 255)];
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const t = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const [fx, fy, fz] = [t(x), t(y), t(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** How far apart two colours look, on a scale where about 2 is the smallest difference an eye can see. */
function colourGap(a: number[], b: number[]): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.sqrt((l1 - l2) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2);
}

/**
 * The colours the page names, with each picture kept only when it shows that colour. A colour's faces are one garment,
 * so the faces' colour is blended first and read as one; the picture then belongs to a colour when it is nearer that
 * colour's swatch than any other colour's, on a scale where about 2 is the smallest difference an eye can see. A
 * picture that fits no colour is dropped, so a circle never shows another colour's picture, and with no two colours to
 * compare a picture stands as the shop gives it.
 */
export function coloursWithInk(
  colors: { name: string; hex: string; image?: string }[],
  inks: ([number, number, number] | null)[],
): { name: string; hex: string; image?: string }[] {
  const swatches = colors.map((c) => meanRgb([c.hex]));
  const usable = swatches.filter((s): s is [number, number, number] => Boolean(s));
  if (usable.length < 2) return colors;
  return colors.map((c, i) => {
    const ink = inks[i];
    const own = swatches[i];
    if (!c.image || !ink || !own) return { name: c.name, hex: c.hex };
    const nearest = Math.min(...usable.map((s) => colourGap(ink, s)));
    return colourGap(ink, own) <= nearest ? c : { name: c.name, hex: c.hex };
  });
}

/**
 * The page's colours, each checked against its own picture: every face is read, blended, and compared with the page's
 * swatches, so a picture that shows a different colour is dropped rather than shown. Read on the server, beside the
 * page itself.
 */
export async function matchColours(
  colors: { name: string; hex: string; image?: string }[],
  fetcher: typeof fetch = fetch,
): Promise<{ name: string; hex: string; image?: string }[]> {
  if (colors.length < 2 || !colors.some((c) => c.image)) return colors;
  const inks = await Promise.all(colors.map((c) => (c.image ? colourInk(c.image, fetcher) : Promise.resolve(null))));
  return coloursWithInk(colors, inks);
}

/**
 * One product's colour choices, as its own page lists them: each colour's name and the colour it is drawn in, in the
 * page's own order, with the picture of its own variants. `matchColours` then keeps that picture only when it is the
 * colour the shop names.
 */
export function swatches(html: string): { name: string; hex: string; image?: string }[] {
  const page = plain(html);
  const out: { name: string; hex: string; image?: string }[] = [];
  const attr = (tag: string, name: string): string => {
    const at = tag.indexOf(`${name}="`);
    if (at < 0) return "";
    const rest = tag.slice(at + name.length + 2);
    const end = rest.indexOf('"');
    return (end < 0 ? rest : rest.slice(0, end)).trim();
  };
  for (const [tag] of page.matchAll(/<button\b[^>]*>/g)) {
    if (!tag || !/aria-label="Select [^"]*"/.test(tag)) continue;
    const name = attr(tag, "title");
    const hex = attr(tag, "style").match(/background-color:\s*(#[0-9a-f]{3,8})/i)?.[1] ?? "";
    if (!name || !hex) continue;
    // Some pages print the swatches twice (one row per place); each colour is listed once.
    if (out.some((s) => s.name === name)) continue;
    out.push({ name, hex });
  }
  if (!out.length) return out;
  // The colour's number, from the page's own options: `"externalId":"418",…"label":"Black"`.
  const numbers = new Map<string, string>();
  for (const m of page.matchAll(/"externalId":"(\d+)"[\s\S]{0,80}?"label":"([^"]+)"/g)) numbers.set(m[2] as string, m[1] as string);
  if (!numbers.size) for (const m of page.matchAll(/"label":"([^"]+)"[\s\S]{0,80}?"externalId":"(\d+)"/g)) numbers.set(m[1] as string, m[2] as string);
  // Every variant's own options and pictures. The page names each colour by its own number, and a variant carries that
  // number as its first option, so the pictures behind it are that colour's.
  const faces = new Map<string, string[]>();
  for (const m of page.matchAll(/"externalId":"(\d+)"[\s\S]{0,200}?"options":\[(\d+),\d+\][\s\S]{0,200}?"mockups":\[([\s\S]{0,2000}?)\](?=,)/g)) {
    const colourNumber = m[2] as string;
    const urls = [...(m[3] as string).matchAll(/"url":"(https?:\/\/[^"]+)"/g)].map((x) => (x[1] as string).replace(/&amp;/g, "&"));
    // A colour's variants all share its pictures. If two of them name different pictures, the colour draws no picture
    // rather than a wrong one.
    const seen = faces.get(colourNumber);
    if (seen === undefined) faces.set(colourNumber, urls);
    else if (urls.length && seen.length && seen[0] !== urls[0]) faces.set(colourNumber, []);
  }
  return out.map((s) => {
    const own = faces.get(numbers.get(s.name) ?? "") ?? [];
    // The face first, then a person's picture; a colour whose variants hold no face draws no picture.
    const face =
      own.find((u) => /camera_label=front\b/.test(u)) ??
      own.find((u) => /camera_label=person-\d-front\b/.test(u));
    return face ? { ...s, image: face } : s;
  });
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
