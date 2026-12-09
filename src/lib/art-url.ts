/**
 * Where the art is served from (founder, 2026-11-04).
 *
 * Badge and clinic art lives in the Cloudflare R2 bucket: the 512px web-ready copies mirror the repo's `/icons/...`
 * and `/art/...` paths at the bucket root, and the original 4K masters sit in the bucket's separate `4k/` folder,
 * which the app never asks for. Set `VITE_ART_BASE` to the bucket's public address and every picture points there.
 *
 * With `VITE_ART_BASE` unset — local dev, tests, a fresh clone — the same paths load from `public/`, so no page ever
 * breaks for want of a bucket. Paths stay literal in the data; this is the only place that knows the bucket exists.
 */

/** The bucket's public address, without a trailing slash. Empty means "serve from public/". */
const BASE = bucketBase();

function bucketBase() {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  return (env?.["VITE_ART_BASE"] ?? "").trim().replace(/\/+$/, "");
}

/** The chat this page is served from, when it is a preview and not the real site. Null on the site and in local dev. */
export function previewOrigin(): string | null {
  const location = (globalThis as { location?: Location | undefined }).location;
  if (!location) return null;
  return previewAddress(location.protocol, location.hostname, location.port);
}

/** The rule itself, so a test can pin it without a window: a chat preview's address, never the site's or local dev. */
export function previewAddress(protocol: string, hostname: string, port: string): string | null {
  if (protocol !== "https:" && protocol !== "http:") return null;
  if (port) return null;
  if (hostname === "localhost" || hostname === "127.0.0.1") return null;
  if (!/^[a-z0-9.-]+$/i.test(hostname)) return null;
  const parts = hostname.toLowerCase().split(".");
  // A chat preview is `pv-<chat>-<machine>.freebuff.site`; the site itself is `camethroughaudio.com`.
  if (parts.length !== 3 || parts[1] !== "freebuff" || parts[2] !== "site") return null;
  if (!parts[0]!.startsWith("pv-") || parts[0]!.length < 4) return null;
  return `${protocol}//${hostname}`;
}

/** The bucket holds .webp for every picture; the repo holds the original .png/.jpg. */
const PICTURE = /\.(png|jpe?g)$/i;

/** Already absolute (an address, a data: URL, a signed link): leave it exactly as it is. */
function isAbsolute(path: string) {
  return !path.startsWith("/");
}

/**
 * One art path, pointed at the bucket and at its web-ready copy. Pure, so the rule is testable. An address that is
 * already absolute is returned unchanged, whatever base it was drawn with.
 */
export function resolveArt(path: string, base: string): string {
  if (isAbsolute(path)) return path;
  if (!base) return path;
  return `${base.replace(/\/+$/, "")}${path.replace(PICTURE, ".webp")}`;
}

/**
 * A saved address that points at the bucket brought back to the path form, so it can be served fresh. An address on
 * any other host is someone's own upload and stays as it is.
 */
export function artPath(path: string, base: string): string {
  if (!base) return path;
  if (path.startsWith(`${base}/`)) return path.slice(base.length);
  if (isAbsolute(path)) return path;
  return path.replace(PICTURE, ".webp");
}

/**
 * On a preview the bucket's copies go through the page's own address (`/art-cdn/...`), because the bucket only
 * answers the site's and the founder's addresses: a badge drawn on a canvas there is refused, and the share card
 * comes out with no badge on it (founder, 2026-12-09). The preview server fetches the file from the bucket, so the
 * picture is the same one the site shows.
 */
export function sameOriginArt(url: string, origin: string | null): string {
  if (!BASE || !origin || !url.startsWith(`${BASE}/`)) return url;
  // The preview's own copy of that file (`/art-cdn/...`), which it fetches from the bucket.
  return `${origin}/art-cdn${url.slice(BASE.length)}`;
}

/** A path from `badges.ts`, `eagle-status.ts` or `ClinicArt.tsx` as the browser should request it. */
export const artUrl = (path: string) => sameOriginArt(resolveArt(artPath(path, BASE), BASE), previewOrigin());

/**
 * Every address a picture may load from, nearest first: the bucket copy, the preview copy and the repo's originals.
 * A badge saved as an avatar keeps the address it was drawn from, so it opens on any page even when that address is
 * not the one this page serves (founder, 2026-12-09).
 */
export function artCandidates(path: string): string[] {
  const p = artPath(path, BASE);
  if (isAbsolute(p)) return [p];
  const out = [artUrl(p)];
  const origin = previewOrigin();
  if (BASE && origin) out.push(sameOriginArt(resolveArt(p, BASE), null));
  for (const local of localFallbacks(resolveArt(p, BASE), BASE)) if (!out.includes(local)) out.push(local);
  if (!out.includes(p)) out.push(p);
  if (PICTURE.test(p)) out.push(p.replace(PICTURE, ".webp"));
  return [...new Set(out)];
}

/**
 * The copies in `public/` a failed bucket address can fall back to, nearest first: the same path, then the original
 * `.png`/`.jpg` the bucket's `.webp` copy was made from. Empty when the address isn't ours to fix.
 */
export function localFallbacks(url: string, base = BASE): string[] {
  if (!base || !url.startsWith(base)) return [];
  const path = url.slice(base.length);
  if (!/^\//.test(path)) return [];
  if (!/\.webp$/i.test(path)) return [path];
  // The repo keeps the original picture; the bucket holds the .webp made from it, so try the originals first.
  return [path.replace(/\.webp$/i, ".png"), path.replace(/\.webp$/i, ".jpg"), path];
}
