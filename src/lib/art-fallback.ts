import { localFallbacks } from "@/lib/art-url";

/**
 * The plaque that stands in when no copy of a picture can load (founder, 2026-12-09): a soft grey shield with a star,
 * drawn as an inline SVG so it costs no request and can never fail in turn. A missing badge picture reads as "no art
 * yet", never as the browser's broken-picture question mark.
 */
const PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect x="24" y="24" width="464" height="464" rx="88" fill="#F4F5F7" stroke="#C9CDD4" stroke-width="10"/><path d="M256 132l36 96 100 8-78 66 26 98-84-54-84 54 26-98-78-66 100-8z" fill="#C9CDD4"/></svg>',
)}`;

/**
 * Badge and clinic art comes from the R2 bucket, and the repo keeps the original as the fallback copy (AGENTS.md).
 * When a bucket picture is missing — the upload hasn't finished, a file was renamed, a bad deploy — the browser fires
 * an `error` event that never bubbles, so a capture-phase listener on the document swaps in the local copy instead of
 * leaving a broken image on the shelf. If the local copy fails too, the clean plaque above takes its place.
 *
 * The pictures in the server-rendered HTML start loading before this script runs, so anything already broken is swept
 * as soon as the listener is installed; that is the common case on a cold page load, not the exception.
 *
 * Sections in `VITE_ART_BASE` are fine here: with it unset the local copies are what was asked for, so a picture that
 * fails falls straight to the plaque.
 */
export function installArtFallback(): () => void {
  if (typeof document === "undefined") return () => {};
  const tried = new WeakMap<HTMLImageElement, number>();

  const fix = (img: HTMLImageElement) => {
    const options = localFallbacks(img.src);
    const next = tried.get(img) ?? 0;
    if (next < options.length) {
      tried.set(img, next + 1);
      img.dataset["artFallback"] = "local";
      img.src = options[next]!;
      return;
    }
    // Every copy has failed (or there was never one to try): show the plaque, and never swap it again.
    if (img.dataset["artFallback"] === "placeholder") return;
    img.dataset["artFallback"] = "placeholder";
    img.src = PLACEHOLDER;
  };

  const onError = (event: Event) => {
    if (event.target instanceof HTMLImageElement) fix(event.target);
  };

  document.addEventListener("error", onError, true);
  for (const img of Array.from(document.images)) {
    if (img.complete && img.naturalWidth === 0) fix(img);
  }
  return () => document.removeEventListener("error", onError, true);
}
