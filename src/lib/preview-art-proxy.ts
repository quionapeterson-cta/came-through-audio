/**
 * The preview's copy of the art bucket (founder, 2026-12-09).
 *
 * The bucket answers the site's address and the founder's, and nobody else. A chat preview is served from its own
 * address, so a badge drawn on a canvas there is refused and the share card comes out with no badge on it. The page
 * asks its own address instead (`/art-cdn/...`, see `artUrl`), and this route fetches the file from the bucket and
 * hands it back as the page's own picture, so the art can be drawn and saved.
 *
 * It runs in the preview alone: with no preview host and no bucket set there is no path to serve, and the route
 * answers 404.
 */

export const ART_CDN_PREFIX = "/art-cdn";

/** The bucket's public address, without a trailing slash; empty when the build serves art from public/. */
const BASE = ((import.meta as { env?: Record<string, string | undefined> }).env?.["VITE_ART_BASE"] ?? "")
  .trim()
  .replace(/\/+$/, "");

/** A chat preview's host, or null on the site and on the founder's own machine (the bucket answers there anyway). */
export function previewHost(host: string | undefined): string | null {
  if (!host) return null;
  const h = host.split(":")[0]!.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1") return null;
  return /^pv-[a-z0-9]+(?:-[a-z0-9]+)*\.freebuff\.site$/.test(h) ? h : null;
}

/** The one URL this request asks for, or null when it is not a preview, not art, or not the bucket's file. */
export function previewArtTarget(pathname: string, host: string | undefined): string | null {
  if (!BASE || !previewHost(host) || !pathname.startsWith(`${ART_CDN_PREFIX}/`)) return null;
  const rest = pathname.slice(ART_CDN_PREFIX.length);
  // Only a plain path to a picture, never a query, a `..` or another host.
  if (!rest.startsWith("/") || rest.includes("..") || rest.includes("//")) return null;
  if (!/\.(webp|png|jpe?g|svg)$/i.test(rest)) return null;
  return `${BASE}${rest}`;
}

