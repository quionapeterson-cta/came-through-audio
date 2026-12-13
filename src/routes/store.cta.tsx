import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BadgeCheck, Plus, Trash2 } from "lucide-react";import { toast } from "sonner";
import { BeatStoreSurface } from "@/components/BeatStore";
import { CrownKeepersMerch } from "@/components/CrownKeepersMerch";
import { StoreBrandHeader, StoreUtilityBar } from "@/components/StoreChrome";
import { listStoreBeats } from "@/lib/beat-store.functions";
import { LABEL_STORE_NAME, labelStoreUrl } from "@/lib/beat-store";
import type { StoreBeat } from "@/lib/beat-store";
import { useAuth } from "@/hooks/useAuth";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";
import {
  CROWN_KEEPERS_ITEMS,
  merchStorageKey,
  parseMerchList,
  type CrownKeepersItem,
} from "@/lib/crown-keepers";

/**
 * CTA Roster Beats, `/store/cta` (founder, 2026-12-09; two tabs and Crown Keepers 2026-12-13): two tabs and nothing else.
 * *CTA Roster Beats* is the label's signed-producer beats alone, and *Merch* is Crown Keepers official print-on-demand
 * gear on the label's own shop, merch.camethroughaudio.com. The old All / Beats / Merch row, the badge and the repeated
 * Sync licensing and All stores pills are gone; one utility row (Home, a store switcher, a copy icon) sits above the
 * segmented bar. That row, the brand line and the bar are `StoreChrome`, shared with Pick a Beat, Sound Packs and Sync
 * licensing (founder, 2026-12-13); the bar has no second beats pill, so this page lights Pick a Beat.
 *
 * A merch item is a link to the shop, never a store row, so the beat catalog, the license drawer and every Stripe call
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

function LabelStorePage() {
  const { beats } = Route.useLoaderData();
  const labelBeats = labelBeatsOf(beats);
  const search = useSearch({ from: "/store/cta" });
  const [tab, setTab] = useState<Tab>(search.tab === "merch" ? "merch" : "beats");

  return (
    <main className="min-h-screen bg-[#0B0B0B] px-3 py-4 text-white sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-6xl">
        {/* The one utility row, brand line and segmented bar every store view shares (founder, 2026-12-13). */}
        <StoreUtilityBar view={tab} link={labelStoreUrl()} />
        <StoreBrandHeader view={tab} />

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
 * items are links to the merch shop and nothing about them is written to the beat catalog.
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
            Paste each item&apos;s product link and mockup picture, then Save. An empty link opens the shop.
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
                  placeholder="https://merch.camethroughaudio.com/…"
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
