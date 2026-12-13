import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { crownKeepersHref, crownKeepersImage, sizedMockup, type CrownKeepersItem } from "@/lib/crown-keepers";

/**
 * A card's quick view (founder, 2026-12-14): a tap on a merch card opens the product on this page first, so a visitor sees
 * its picture, price, sizes and colours before it hands them to merch.camethroughaudio.com. Only one button leaves the
 * site, and it opens the card's own product page in a new tab; there is no cart and no payment here.
 *
 * Every word and picture is the card's own data. A colour with no picture of its own keeps the picture that is showing, so
 * a swatch never shows a wrong colour and never a blank one.
 *
 * The strip shows every picture of the product, the picked colour's own first (founder, 2026-12-15), so every angle is
 * clickable from the moment the modal opens. A tap on a picture sets it as the main picture, and it stays until another
 * tap, because the main picture is the picture itself.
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
  const [picked, setPicked] = useState({ id: item.id, at: openOn, main: card });
  // The modal is drawn once per card, so a second card opens on its own colours.
  const pick = (next: Partial<typeof picked>) => setPicked({ id: item.id, at: openOn, main: card, ...next });
  const state = picked.id === item.id ? picked : { id: item.id, at: openOn, main: card };

  // Every picture of the product, read at once: the picked colour's own first, then the rest, and the card's picture is
  // one of them. The shop's pictures change only when the shop's data does.
  const strip = (() => {
    const own = colours.flatMap((color) => color.images ?? []);
    const all = [...own, ...(item.images ?? []), card].map((url) => (url ? sizedMockup(url) : "")).filter(Boolean);
    return [...new Set(all)];
  })();

  // A picture the shop no longer serves swaps to its moved copy (the link without its cache number), and the swap is
  // kept, so a picture is never left broken.
  const [swapped, setSwapped] = useState<Record<string, string>>({});
  const moved = (url: string | undefined) => (url ? (swapped[url] ?? url) : undefined);
  const onPictureError = (url: string | undefined) => {
    // A picture that does not load never stays as the main picture: the card's own picture takes its place.
    if (url && url !== card) pick({ main: card });
    setSwapped((seen) => {
      if (!url || seen[url] || !/&revision=\d+/.test(url)) return seen;
      return { ...seen, [url]: url.replace(/&revision=\d+/, "") };
    });
  };

  // A colour sets its own first picture as the main picture. A colour with no picture of its own keeps the picture that
  // is showing, so the main picture is never blank and never another product's.
  function chooseColour(at: number) {
    const first = (colours[at]?.images ?? [])[0];
    pick({ at, ...(first ? { main: sizedMockup(first) || first } : {}) });
  }

  // Escape closes it, like the × button; the page behind stays where it was scrolled.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const shown = state.main || card || strip[0] || undefined;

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

        {strip.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto px-3 pt-3">
            {strip.map((url) => (
              <button
                key={url}
                type="button"
                // A tap on any picture puts that picture in the big view, and marks it with the gold border.
                onClick={() => pick({ main: url })}
                aria-label={`Picture ${strip.indexOf(url) + 1}`}
                aria-pressed={sizedMockup(shown ?? "") === url}
                className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border ${sizedMockup(shown ?? "") === url ? "border-[#EAB308]" : "border-[#262626]"}`}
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
                  // A colour opens on its own first picture; one with no picture keeps the picture that is showing.
                  onClick={() => chooseColour(at)}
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
