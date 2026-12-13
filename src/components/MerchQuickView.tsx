import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { crownKeepersHref, crownKeepersImage, sizedMockup, type CrownKeepersItem } from "@/lib/crown-keepers";

/**
 * A card's quick view (founder, 2026-12-14): a tap on a merch card opens the product on this page first, so a visitor sees
 * its picture, price, sizes and colours before it hands them to merch.camethroughaudio.com. Only one button leaves the
 * site, and it opens the card's own product page in a new tab; there is no cart and no payment here.
 *
 * Every word and picture is the card's own data. A colour with no picture of its own keeps the card's picture, so a swatch
 * never shows a wrong colour.
 *
 * The picked colour owns the picture and the thumbnails (founder, 2026-12-14): a new colour opens on its own picture, and
 * the row under it shows that colour's angles only, five of them at most. A colour with no pictures of its own shows the
 * card's picture and no row, so a thumbnail never shows a colour the shop is not offering.
 */
export function MerchQuickView({ item, onClose }: { item: CrownKeepersItem; onClose: () => void }) {
  const href = crownKeepersHref(item);
  const card = crownKeepersImage(item);
  const colours = item.colors ?? [];
  // The opening picture is the colour whose own picture the card shows, so the picture and the picked swatch agree.
  const openOn = Math.max(
    0,
    colours.findIndex((color) => color.image && color.image === card),
  );
  const [picked, setPicked] = useState({ id: item.id, at: openOn, shot: 0 });
  // The modal is drawn once per card, so a second card opens on its own colours.
  const pick = (next: Partial<typeof picked>) => setPicked({ id: item.id, at: openOn, shot: 0, ...next });
  const state = picked.id === item.id ? picked : { id: item.id, at: openOn, shot: 0 };
  // The picked colour's own pictures, its card picture first, five at most and none twice.
  const cap = item.thumbnails ?? 5;
  const own = colours[state.at]?.images;
  const pictures = useMemo(() => [...new Set((own ?? []).map(sizedMockup).filter(Boolean))].slice(0, cap), [own, cap]);
  const shot: string | undefined = pictures[Math.min(state.shot, pictures.length - 1)];
  const shown = shot ?? (card || undefined);
  // A picture the shop no longer serves swaps to its moved copy (the link without its cache number), and the swap is
  // kept, so a colour never shows a broken picture.
  const [swapped, setSwapped] = useState<Record<string, string>>({});
  const moved = (url: string | undefined) => (url ? (swapped[url] ?? url) : undefined);
  const onPictureError = (url: string | undefined) =>
    setSwapped((seen) => {
      if (!url || seen[url] || !/&revision=\d+/.test(url)) return seen;
      return { ...seen, [url]: url.replace(/&revision=\d+/, "") };
    });

  // Escape closes it, like the × button; the page behind stays where it was scrolled.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      data-merch-quickview
      className="fixed inset-0 z-[80] flex flex-col overflow-y-auto bg-black/85 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div
        className="relative mx-auto my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-[#262626] bg-[#0A0A0A] text-white shadow-[0_20px_60px_rgba(0,0,0,0.7)]"
      >
        <div className="flex items-center justify-between px-3 py-2">
          <button type="button" onClick={onClose} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-white hover:bg-white/10">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </button>
          <button type="button" aria-label="Close" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="aspect-square w-full overflow-hidden bg-[#0B0B0B]">
          {moved(shown) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={moved(shown)} alt={item.title} className="h-full w-full object-cover" onError={() => onPictureError(shown)} />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-white/50">No picture</div>
          )}
        </div>

        {pictures.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto px-3 pt-3">
            {pictures.map((url, at) => (
              <button
                key={url}
                type="button"
                // A tap on any angle puts that angle in the big picture, and marks it with the gold border.
                onClick={() => pick({ shot: at })}
                aria-label={`${colours[state.at]?.name ?? "Colour"} picture ${at + 1}`}
                aria-pressed={at === state.shot}
                className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border ${at === state.shot ? "border-[#EAB308]" : "border-[#262626]"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={moved(url)} alt="" className="h-full w-full object-cover" onError={() => onPictureError(url)} />
              </button>
            ))}
          </div>
        ) : null}

        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base font-bold leading-tight">{item.title}</h3>
            {item.price ? <span className="shrink-0 text-sm font-semibold text-[#EAB308]">{item.price}</span> : null}
          </div>

          {colours.length > 1 ? (
            <div className="flex flex-wrap items-center gap-2" aria-label="Colours">
              {colours.map((swatch, at) => (
                <button
                  key={swatch.name}
                  type="button"
                  title={swatch.name}
                  aria-label={swatch.name}
                  aria-pressed={at === state.at}
                  // A colour opens on its own picture and lists only its own angles; one without keeps the card's.
                  onClick={() => pick({ at, shot: 0 })}
                  className={`h-6 w-6 rounded-full border-2 ${at === state.at ? "border-[#EAB308]" : "border-white/30"}`}
                  style={{ backgroundColor: swatch.hex }}
                />
              ))}
              <span className="text-xs text-white/55">{colours[state.at]?.name}</span>
            </div>
          ) : null}

          {item.sizes?.length ? <Line label="Sizes">{item.sizes.join(" · ")}</Line> : null}
          {item.description ? <p className="text-sm leading-relaxed text-white/70">{item.description}</p> : null}
        </div>

        <div className="p-4 pt-0">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-12 w-full items-center justify-center rounded-xl bg-[#EAB308] px-4 text-sm font-bold text-black transition hover:bg-[#f5c11c]"
          >
            Select Size &amp; Checkout →
          </a>
        </div>
      </div>
    </div>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="text-sm text-white/70">
      <span className="font-semibold text-white">{label}: </span>
      {children}
    </p>
  );
}
