import { useEffect, useLayoutEffect, useState, type ComponentPropsWithRef, type ImgHTMLAttributes } from "react";
import { artCandidates, artUrl } from "@/lib/art-url";

/**
 * Badge and clinic art that always shows the right picture (founder, 2026-12-09).
 *
 * A saved avatar keeps the address it was drawn from, so it can point at the bucket when this page is served from
 * anywhere else — a preview, another domain — and a plain `<img>` then shows nothing. This asks every address the
 * picture has, in order (`artCandidates`), and draws the first one that loads. Use it for every badge picture, the
 * avatar and the status eagles; a raw `<img src={...}>` for art is what broke the share card.
 */
export function ArtImage({
  src,
  ...rest
}: { src: string } & Omit<ComponentPropsWithRef<"img">, "src">) {
  const [chosen, setChosen] = useState({ src, at: 0 });
  const options = artCandidates(src);
  if (chosen.src !== src) setChosen({ src, at: 0 });
  const current = options[Math.min(chosen.at, options.length - 1)] ?? src;
  return (
    <img
      {...rest}
      src={current}
      data-art-url={current}
      onError={(e) => {
        // Ask the next address, and the plaque after the last one, so a missing file never leaves a broken picture.
        if (chosen.at < options.length) setChosen({ src, at: chosen.at + 1 });
        rest.onError?.(e);
      }}
    />
  );
}

/** The clean plaque after every address of a picture has failed, read once the list runs out. */
export const artPlaque = () => artUrl("/icons/__art_missing__.png");

/**
 * Loads a picture for a canvas, from the first of its addresses that answers (share cards draw it, not render it).
 * It asks for the file in CORS mode, so the canvas stays clean and the card can be saved as a picture: an image drawn
 * without it taints the canvas and `toBlob` refuses (founder, 2026-12-09 — the card came out blank).
 */
export function loadArt(src: string): Promise<HTMLImageElement> {
  const options = artCandidates(src);
  return new Promise((ok, fail) => {
    const tryAt = (i: number) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => ok(img);
      img.onerror = () => (options[i + 1] ? tryAt(i + 1) : fail(new Error(`Could not load ${src}`)));
      img.src = options[i]!;
    };
    tryAt(0);
  });
}

export function useArtLoaded(...sources: string[]) {
  const [done, setDone] = useState(false);
  useLayoutEffect(() => {
    setDone(false);
    let live = true;
    Promise.all(sources.map((s) => (s ? loadArt(s).catch(() => undefined) : undefined))).then(() => {
      if (live) setDone(true);
    });
    return () => {
      live = false;
    };
  }, [sources.join("\n")]); // eslint-disable-line react-hooks/exhaustive-deps
  return done;
}
