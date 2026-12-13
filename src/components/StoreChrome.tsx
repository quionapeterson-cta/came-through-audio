import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { LABEL_STORE_PATH } from "@/lib/beat-store";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";


/**
 * One top layout for every store view (founder, 2026-12-13): Pick a Beat, the Label Store, Sound Packs, Sync licensing
 * and Crown Keepers merch all draw the same utility row, brand header and segmented pill bar, so a visitor never loses
 * the way around. The beats, licensing and checkout underneath are untouched.
 *
 * The Label Store is `/store/cta` (founder, 2026-12-13): the label's beats, its sound packs and its Merch tab together.
 * Merch is the Label Store's own Merch tab (founder, 2026-12-13), where the shop's products draw natively. The shop on
 * merch.camethroughaudio.com holds the product pages only, so nothing here opens it except a product's own page.
 */

export type StoreView = "beats" | "label" | "packs" | "merch" | "sync";

/** The Label Store's Merch tab, where the shop's products draw on the site itself. */
const MERCH_TAB = `${LABEL_STORE_PATH}?tab=merch#merch`;

/** The switcher's shelves, in this order, with the checkmark on the view that is open. */
const SWITCHER: { view: StoreView; label: string; href: string }[] = [
  { view: "beats", label: "Pick a Beat", href: "/store" },
  { view: "label", label: "Label Store", href: LABEL_STORE_PATH },
  { view: "packs", label: "Sound Packs", href: "/store?tab=packs" },
  { view: "sync", label: "Sync licensing", href: "/sync" },
  { view: "merch", label: "Crown Keepers merch", href: MERCH_TAB },
];

/**
 * The one segmented bar and the address each pill opens (founder, 2026-12-13): three pills, and Merch opens the Label
 * Store's own Merch tab, not the shop.
 */
const SEGMENTS: { id: StoreView; label: string; href: string }[] = [
  { id: "beats", label: "Pick a Beat", href: "/store" },
  { id: "packs", label: "Sound Packs", href: "/store?tab=packs" },
  { id: "merch", label: "Merch", href: MERCH_TAB },
];

/**
 * The utility row every store view carries: Home, the store switcher with a checkmark on the open view, and one copy
 * icon. It parks under the TESTER MODE banner's measured height (`--cta-banner-h`), so its text never slips behind the
 * banner on scroll; with no banner the variable is 0px.
 */
export function StoreUtilityBar({ view, link }: { view: StoreView; link: string }) {
  const [copied, setCopied] = useState(false);
  const current = SWITCHER.find((s) => s.view === view)?.label;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Store link copied.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link. Select it and copy by hand.");
    }
  }

  return (
    <div className="sticky top-[var(--cta-banner-h,0px)] z-30 -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-2 border-b border-white/10 bg-[#0B0B0B] px-3 py-2 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6">
      <Link to="/" className={`${PILL_IDLE} px-3`}>
        Home
      </Link>
      <label className="relative min-w-0 flex-1">
        <span className="sr-only">Switch store</span>
        <select
          value=""
          onChange={(e) => {
            const next = e.target.value;
            if (!next) return;
            if (next.startsWith("http")) window.open(next, "_blank", "noopener,noreferrer");
            else window.location.assign(next);
            e.currentTarget.value = "";
          }}
          className={`${PILL_IDLE} w-full appearance-none pr-8 text-white [&>option]:text-black`}
        >
          <option value="" disabled>
            {current ? `Switch store · ${current}` : "Switch store"}
          </option>
          {SWITCHER.map((s) => (
            <option key={s.view} value={s.href}>
              {s.view === view ? "✓ " : ""}
              {s.label}
            </option>
          ))}
        </select>
        <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/50">
          ⌄
        </span>
      </label>
      <button
        type="button"
        onClick={() => void copyLink()}
        aria-label="Copy store link"
        title={copied ? "Copied" : "Copy store link"}
        className={`${copied ? PILL : PILL_IDLE} w-11 shrink-0 px-0`}
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}

/**
 * The brand header and the segmented bar, directly under the utility row on every store view: Pick a Beat, Sound Packs and
 * Merch. The Label Store `/store/cta` lights Pick a Beat in the bar, because its own Merch tab is one of the three pills;
 * its utility row still names the Label Store as the open shelf.
 */
export function StoreBrandHeader({ view }: { view: StoreView }) {
  const note =
    view === "sync"
      ? "Sync licensing · cleared beats, stems and a quote in writing"
      : view === "packs"
        ? "Sound Packs · studio MIDI, drum vaults and melody loops"
        : view === "merch"
          ? "Crown Keepers · the label's own merch"
          : "Pick a Beat · beats, sound packs and official merch";
  const open: StoreView = view === "merch" ? "merch" : view === "packs" ? "packs" : view === "sync" ? "sync" : "beats";
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <BrandLogo />
        <p className="text-xs text-white/55">{note}</p>
      </div>
      <div
        role="tablist"
        aria-label="Store sections"
        className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1"
      >
        {SEGMENTS.map((t) => (
          <Link
            key={t.id}
            to={t.href}
            role="tab"
            aria-selected={open === t.id}
            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-1 text-xs font-bold transition sm:text-sm ${
              open === t.id
                ? "bg-white text-[#004AAD] shadow-[0_0_12px_rgba(77,140,255,0.18)]"
                : "text-white/70 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            <span className="truncate">{t.label}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
