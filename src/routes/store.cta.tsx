import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BadgeCheck, Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { BeatStoreSurface } from "@/components/BeatStore";
import { CrownKeepersMerch } from "@/components/CrownKeepersMerch";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { LABEL_STORE_NAME, labelStoreUrl } from "@/lib/beat-store";
import type { StoreBeat } from "@/lib/beat-store";
import { useAuth } from "@/hooks/useAuth";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";
import {
  CROWN_KEEPERS_ITEMS,
  CROWN_KEEPERS_URL,
  merchStorageKey,
  parseMerchList,
  type CrownKeepersItem,
} from "@/lib/crown-keepers";

/**
 * CTA Roster Beats, `/store/cta` (founder, 2026-12-09; two tabs and Crown Keepers 2026-12-13): two tabs and nothing else.
 * *CTA Roster Beats* is the label's signed-producer beats alone, and *Merch* is Crown Keepers official print-on-demand
 * gear on Printify. The old All / Beats / Merch row, the badge and the repeated Sync licensing and All stores pills are
 * gone; one utility row (Home, a store switcher, a copy icon) sits above the tabs.
 *
 * A merch item is a link to Printify, never a store row, so the beat catalog, the license drawer and every Stripe call
 * stay exactly as they were.
 */
export const Route = createFileRoute("/store/cta")({
  validateSearch: (search: Record<string, unknown>): { tab?: "merch" } => (search["tab"] === "merch" ? { tab: "merch" } : {}),
  loader: () => listStoreBeats(),
  head: () => ({
    meta: [
      { title: `CTA Roster Beats — Came Through Audio` },
      {
        name: "description",
        content:
          "CTA Roster Beats. Get beats directly from Came Through Audio's signed producers. Hear a preview, compare the license tiers, and license a beat in your legal name. Crown Keepers official merch in the Merch tab.",
      },
      { property: "og:title", content: "CTA Roster Beats — Came Through Audio" },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LabelStorePage,
});

/** The first tab is strictly beats: label-signed rows, and no merch or pack mixed in (founder, 2026-12-13). */
function labelBeatsOf(beats: StoreBeat[]): StoreBeat[] {
  return beats.filter((b) => b.storeOwnerType === "cta_label" && (b.itemType ?? "beat") === "beat");
}

const TABS = [
  { id: "beats", label: LABEL_STORE_NAME },
  { id: "merch", label: "Merch" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** The one switcher: the two other shelves, so Sync licensing and All stores fit in one control. */
const SWITCHER = [
  { label: "Pick a Beat", href: "/store" },
  { label: "Sync licensing", href: "/sync" },
  { label: "Crown Keepers merch", href: CROWN_KEEPERS_URL, external: true },
];

function LabelStorePage() {
  const { beats } = Route.useLoaderData();
  const labelBeats = labelBeatsOf(beats);
  const search = useSearch({ from: "/store/cta" });
  const [tab, setTab] = useState<Tab>(search.tab === "merch" ? "merch" : "beats");
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(labelStoreUrl());
      setCopied(true);
      toast.success("CTA Roster Beats link copied.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link. Select it and copy by hand.");
    }
  }

  return (
    <main className="min-h-screen bg-[#0B0B0B] px-3 py-4 text-white sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-6xl">
        {/* One utility row (founder, 2026-12-13): Home, the store switcher, and one copy icon. */}
        {/* The utility row is sticky and parks under the TESTER MODE banner's measured height (founder, 2026-12-13), so
            its text never slips behind the banner on scroll. With no banner the variable is 0px. */}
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
              <option value="">Switch store</option>
              {SWITCHER.map((s) => (
                <option key={s.href} value={s.href}>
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
            <Copy className="h-4 w-4" />
          </button>
          <Link to="/store" aria-label="All stores" className="ml-auto hidden text-xs font-semibold text-white/50 hover:text-[#4D8CFF] sm:block">
            All stores
          </Link>
        </div>

        {/* One line under the utility row: the label's name and what this tab sells, so the title row is not repeated. */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <BrandLogo />
          <p className="text-xs text-white/55">
            {tab === "beats" ? "CTA Roster Beats · signed producer beats" : "Crown Keepers · shipped by Printify"}
          </p>
        </div>

        {/* The two tabs (founder, 2026-12-13): CTA Roster Beats is the default, Merch is Crown Keepers. */}
        <div
          role="tablist"
          aria-label="CTA Roster Beats sections"
          className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition ${
                tab === t.id
                  ? "bg-white text-[#004AAD] shadow-[0_0_12px_rgba(77,140,255,0.18)]"
                  : "text-white/70 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              {t.id === "beats" ? <BadgeCheck className="h-3.5 w-3.5" /> : null}
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-3">
          {tab === "beats" ? (
            <BeatStoreSurface
              beats={labelBeats}
              title={LABEL_STORE_NAME}
              subtitle="Get beats directly from Came Through Audio's signed producers."
              hideHeader
              defaultGenres={false}
              defaultSearch={false}
              emptyNote="The roster's first beats are on their way."
              recordToStudio
            />

          ) : (
            <MerchTab />
          )}
        </div>
      </div>
    </main>
  );
}

/**
 * The Merch tab (founder, 2026-12-13): the Crown Keepers banner and the published items, plus a product manager for the
 * founder. A pasted title, price, product link and mockup picture are kept in this browser for this account, because the
 * items are links to Printify and nothing about them is written to the beat catalog.
 */
function MerchTab() {
  const { user } = useAuth();
  const key = merchStorageKey(user?.id);
  const [items, setItems] = useState<CrownKeepersItem[]>(CROWN_KEEPERS_ITEMS);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<CrownKeepersItem[]>(CROWN_KEEPERS_ITEMS);

  useEffect(() => {
    const saved = parseMerchList(window.localStorage.getItem(key));
    if (saved) {
      // An older list had no pictures, so the live mockups fill the gaps and a pasted picture still wins.
      const merged = saved.map((row) => {
        if (row.image) return row;
        const live = CROWN_KEEPERS_ITEMS.find((i) => i.id === row.id)?.image;
        return live ? { ...row, image: live } : row;
      });
      setItems(merged);
      setDraft(merged);
    }
  }, [key]);

  function save(next: CrownKeepersItem[]) {
    const clean = next.filter((item) => item.title.trim());
    setItems(clean.length ? clean : []);
    window.localStorage.setItem(key, JSON.stringify(clean));
    toast.success("Merch list saved in this browser.");
  }

  const change = (id: string, patch: Partial<CrownKeepersItem>) =>
    setDraft((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <div className="space-y-4">
      <CrownKeepersMerch items={items} onEdit={() => setEditing((v) => !v)} />
      {editing ? (
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3" aria-label="Merch product manager">
          <h3 className="text-sm font-bold text-white">Product manager</h3>
          <p className="mt-1 text-xs text-white/55">
            Paste each item&apos;s Printify link and mockup picture, then Save. An empty link opens the shop.
          </p>
          <ul className="mt-3 space-y-2">
            {draft.map((row) => (
              <li key={row.id} className="grid gap-1.5 rounded-xl border border-white/10 p-2 sm:grid-cols-2">
                <input
                  value={row.title}
                  onChange={(e) => change(row.id, { title: e.target.value })}
                  aria-label="Item title"
                  placeholder="Title"
                  className="h-9 min-w-0 rounded-lg border border-white/10 bg-[#0B0B0B] px-2 text-sm text-white placeholder:text-white/35"
                />
                <input
                  value={row.price}
                  onChange={(e) => change(row.id, { price: e.target.value })}
                  aria-label="Item price"
                  placeholder="$0.00"
                  className="h-9 min-w-0 rounded-lg border border-white/10 bg-[#0B0B0B] px-2 text-sm text-white placeholder:text-white/35"
                />
                <input
                  value={row.href}
                  onChange={(e) => change(row.id, { href: e.target.value })}
                  aria-label="Item link"
                  placeholder="https://came-through-audio.printify.me/…"
                  className="h-9 min-w-0 rounded-lg border border-white/10 bg-[#0B0B0B] px-2 text-sm text-white placeholder:text-white/35"
                />
                <input
                  value={row.image ?? ""}
                  onChange={(e) => change(row.id, { image: e.target.value })}
                  aria-label="Mockup image link"
                  placeholder="https://…/mockup.jpg"
                  className="h-9 min-w-0 rounded-lg border border-white/10 bg-[#0B0B0B] px-2 text-sm text-white placeholder:text-white/35"
                />
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    aria-label={`Remove ${row.title || "item"}`}
                    onClick={() => setDraft((rows) => rows.filter((r) => r.id !== row.id))}
                    className={`${PILL_IDLE} h-9 px-2`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className={PILL_IDLE}
              onClick={() =>
                setDraft((rows) => [...rows, { id: `item-${Date.now()}`, title: "", price: "", href: "", image: "" }])
              }
            >
              <Plus className="h-3.5 w-3.5" /> Add an item
            </button>
            <button type="button" className={PILL} onClick={() => save(draft)}>
              Save list
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
