import { useRef, useState } from "react";
import { Crown } from "lucide-react";
import { MerchQuickView } from "@/components/MerchQuickView";
import {
  CROWN_KEEPERS_MOTTO,
  CROWN_KEEPERS_NAME,
  MERCH_CATEGORIES,
  byCategory,
  crownKeepersHref,
  crownKeepersImage,
  merchCategory,
  type CrownKeepersItem,
  type MerchCategory,
} from "@/lib/crown-keepers";

/** How many colour circles a card shows; the rest are counted in one `+N` circle beside them. */
const COLOR_CIRCLES = 6;

/**
 * The colours under a card's price (founder, 2026-12-13): six circles at most, in the shop's own order, then one circle
 * that counts the rest. Nothing here chooses a colour; the card still opens the shop's product page, where a colour is
 * picked. A product with fewer than two colours has nothing to compare, so it draws no row.
 */
function ColorRow({ colors }: { colors: NonNullable<CrownKeepersItem["colors"]> }) {
  if (colors.length < 2) return null;
  const shown = colors.slice(0, COLOR_CIRCLES);
  const more = colors.length - shown.length;
  // The first colour's own picture is the card's picture, so the card shows a colour the shop still offers.
  const first = colors.find((c) => c.image)?.image;
  return (
    <span
      className="mt-1.5 flex items-center gap-1"
      aria-label={`${colors.length} colours: ${colors.map((c) => c.name).join(", ")}`}
      data-first-image={first}
    >
      {shown.map((color) => (
        <span
          key={color.name}
          title={color.name}
          className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-white/40 shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
          style={{ backgroundColor: color.hex }}
        />
      ))}
      {more > 0 ? (
        <span className="inline-flex h-3.5 min-w-[1.375rem] items-center justify-center rounded-full border border-white/25 px-1 text-[9px] font-bold text-white/60">
          +{more}
        </span>
      ) : null}
    </span>
  );
}

const KIND_LABEL: Record<string, string> = {
  journal: "Journal",
  shirt: "Tee",
  sticker: "Stickers",
  hat: "Hat",
  mug: "Mug",
};

/**
 * Crown Keepers on the CTA Roster Beats shelf (founder, 2026-12-13): a dark banner with the motto and one way out to the
 * live shop, then the published items. Every price and picture comes from the shop's product feed, so a new drop lands by
 * itself, and no item ever joins the beat rows.
 *
 * The banner's button is a normal call to action (founder, 2026-12-13): the site's own white-on-cobalt pill, centred under
 * the motto, because it leads to the shop like any other call to action and is not official gear on a badge.
 */
export function CrownKeepersMerch({ items }: { items: CrownKeepersItem[] }) {
  // The grid leads with clothing: hoodies and sweatshirts, then T-shirts, then hats, then the accessories.
  const ordered = byCategory(items.map((item) => ({ ...item, category: item.category ?? merchCategory(item.title) })));
  const groups = MERCH_CATEGORIES.map((group) => ({
    ...group,
    count: ordered.filter((item) => item.category === group.value).length,
  })).filter((group) => group.count > 0);
  return <MerchGrid items={ordered} groups={groups} />;
}

/**
 * The grid and its filter pills (founder, 2026-12-13): one row of pills, All first and then each group that has a
 * product, so an empty group never draws a pill that leads nowhere. Choosing a pill shows that group only.
 *
 * A card opens on the site first (founder, 2026-12-14): its own quick view shows the picture, price, sizes and colours,
 * and one button there opens the card's product page on the shop in a new tab. The cards, the pills and the bar copy are
 * unchanged.
 */
function MerchGrid({
  items,
  groups,
}: {
  items: CrownKeepersItem[];
  groups: { value: MerchCategory; label: string; count: number }[];
}) {
  const [only, setOnly] = useState<MerchCategory | "all">("all");
  const [open, setOpen] = useState<CrownKeepersItem | null>(null);
  // The page behind the quick view is left exactly where the card was tapped.
  const frozen = useRef(0);
  const grid = useRef<HTMLDivElement | null>(null);
  const shown = only === "all" ? items : items.filter((item) => item.category === only);

  function openCard(item: CrownKeepersItem) {
    frozen.current = window.scrollY;
    setOpen(item);
    // The overlay itself scrolls (it covers the page and its own scrollbar), so the page behind it keeps its place.
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-merch-quickview]")?.scrollTo({ top: 0 }));
  }

  function closeCard() {
    setOpen(null);
    // The page is put back exactly where the card was tapped, after the page has its scroll back.
    window.requestAnimationFrame(() => {
      const keep = frozen.current;
      if (grid.current) grid.current.style.overflowAnchor = "none";
      window.scrollTo({ top: keep });
    });
  }
  return (
    <div className="space-y-4">
      <section
        data-merch-start
        aria-label={`${CROWN_KEEPERS_NAME} official merch`}
        className="relative overflow-hidden rounded-2xl border border-[#004AAD]/60 bg-[#0B0B0B] p-5 text-center shadow-[0_0_28px_rgba(0,74,173,0.28)] sm:p-7"
      >
        {/* Cobalt and gold light behind the wordmark, never cobalt as a fill the text sits on. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#004AAD]/30 blur-3xl"
        />
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-[#FFD700]/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD700]/60 bg-[#FFD700]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FFD700]">
            <Crown className="h-3 w-3" aria-hidden /> {CROWN_KEEPERS_NAME}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">Official merch</span>
        </div>
        <h2 className="relative mt-3 text-lg font-black leading-tight text-white sm:text-2xl">
          Crown Keepers Official Merch
        </h2>
        <p className="relative mx-auto mt-2 max-w-xl text-sm italic leading-relaxed text-[#FFD700]">
          &ldquo;{CROWN_KEEPERS_MOTTO}&rdquo;
        </p>
        <div className="relative mt-5 flex justify-center">
          {/* The banner starts the products below it; it never leaves for the shop (founder, 2026-12-13). */}
          <a
            href="#merch-grid"
            onClick={() => {
              // The browser parks the grid under the two bars that stay on screen; this lands it just below them instead
              // (founder, 2026-12-13). The landing waits until the frame after the browser's own jump, so that jump is the
              // last word on the page's scroll and the grid stays where it was put.
              const grid = document.getElementById("merch-grid");
              if (!grid) return;
              // The bars are the lowest edges that cover the top of the page; the product grid's own tall box is no bar.
              const covered = [".cta-launch-banner", "main > div > .sticky"]
                .map((selector) => document.querySelector<HTMLElement>(selector)?.getBoundingClientRect().bottom ?? 0)
                .reduce((lowest, bottom) => Math.max(lowest, bottom), 0);
              const top = Math.max(0, grid.getBoundingClientRect().top + window.scrollY - covered - 12);
              window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.scrollTo({ top })));
            }}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#004AAD] px-6 text-sm font-black text-white ring-1 ring-[#4D8CFF]/45 shadow-[0_0_18px_rgba(77,140,255,0.28)] transition hover:bg-[#004AAD]/90 hover:ring-[#FFD700]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
          >
            <Crown className="h-4 w-4 text-[#FFD700]" aria-hidden />
            Shop Crown Keepers
          </a>
        </div>
      </section>

      <div id="merch-grid" ref={grid} className="flex flex-wrap items-center justify-between gap-2">
        {/* One row of pills, in the grid's own order; a group with no product draws no pill. */}
        <div className="-mx-1 flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto px-1 pb-1 sm:w-auto sm:flex-wrap sm:overflow-visible">
          {[{ value: "all" as const, label: "All", count: items.length }, ...groups].map((group) => {
            const active = only === group.value;
            return (
              <button
                key={group.value}
                type="button"
                onClick={() => setOnly(group.value)}
                aria-pressed={active}
                className={
                  active
                    ? "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#FFD700]/60 bg-[#FFD700]/15 px-3 text-[11px] font-bold uppercase tracking-[0.1em] text-[#FFD700]"
                    : "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 text-[11px] font-bold uppercase tracking-[0.1em] text-white/60 transition hover:border-[#4D8CFF]/40 hover:text-white"
                }
              >
                {group.label}
                <span className={active ? "text-[10px] font-semibold text-[#FFD700]/70" : "text-[10px] font-semibold text-white/35"}>
                  {group.count}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-white/55">
          {shown.length} item{shown.length === 1 ? "" : "s"}
        </p>
      </div>

      {shown.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {shown.map((item) => {
            const image = crownKeepersImage(item);
            return (
              <li key={item.id}>
                <a
                  href={crownKeepersHref(item)}
                  onClick={(event) => {
                    // A plain tap opens the quick view; a new-tab click, a middle click or a held modifier still opens the
                    // product page, as the link did before.
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                    event.preventDefault();
                    openCard(item);
                  }}
                  className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] transition hover:border-[#4D8CFF]/35 hover:bg-white/[0.07]"
                >
                  <span className="relative block aspect-square w-full overflow-hidden bg-[#0B0B0B]">
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={image}
                        alt={item.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        // A picture the shop no longer serves swaps to the moved copy, so a card never goes blank.
                        onError={(event) => {
                          const stale = /revision=\d+/.test(event.currentTarget.src);
                          if (!stale) return;
                          event.currentTarget.src = image.replace(/&revision=\d+/, "");
                        }}
                      />
                    ) : (
                      <span className="flex h-full w-full flex-col items-center justify-center gap-1 border-b border-[#004AAD]/40 bg-[radial-gradient(circle_at_50%_35%,rgba(0,74,173,0.35),rgba(11,11,11,1)_70%)]">
                        <Crown className="h-6 w-6 text-[#FFD700]" aria-hidden />
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#FFD700]">
                          {KIND_LABEL[item.kind ?? ""] ?? "Crown Keepers"}
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="flex flex-1 flex-col gap-0.5 p-2.5">
                    <span className="text-sm font-bold leading-tight text-white">{item.title}</span>
                    <span className="text-xs font-semibold text-[#FFD700]">{item.price || "See the shop"}</span>
                    {item.colors ? <ColorRow colors={item.colors} /> : null}
                    <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/45 group-hover:text-[#4D8CFF]">
                      Shop Merch →
                    </span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl border border-white/10 bg-white/[0.04] p-6 text-center text-sm text-white/60">
          The first Crown Keepers drop is on its way.
        </p>
      )}

      {open ? <MerchQuickView key={open.id} item={open} onClose={closeCard} /> : null}
    </div>
  );
}
