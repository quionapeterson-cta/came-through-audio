import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Download, Loader2, LogIn, Minus, Pause, Play, ShoppingBag, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useSoundPackBasket } from "@/hooks/useSoundPackBasket";
import { CTA, PILL, PILL_IDLE } from "@/lib/cta-store-ui";
import {
  DEMO_SECONDS,
  PACK_AUTHOR,
  PACK_FILTERS,
  PACK_NOTICE,
  packsFromParam,
  packsIn,
  packPrice,
  usdCents,
  type PackFilter,
  type SoundPack,
} from "@/lib/sound-packs";
import { SoundPackCover } from "@/lib/sound-pack-covers";
import { playPackDemo, type DemoHandle } from "@/lib/sound-pack-audio";
import { downloadPack } from "@/lib/sound-pack-files";
import { openSoundPackCheckout } from "@/lib/sound-packs.functions";

/**
 * Sound Packs, the label store's paid shelf (founder, 2026-12-13): a gold-bordered direct-purchase notice, five cover
 * cards with four 15-second studio demos each, and a basket every card feeds.
 *
 * "Add to cart" keeps the pack in this browser's basket and the bar under the top shows what is in it; "Buy now" buys
 * that one pack at once; "Checkout" buys the whole basket in one Stripe payment. The demo is made in the browser, so each
 * card plays its own example. Nothing here is free, and the page never mentions a free tier or a QR unlock.
 */
export function SoundPacksSection({ search }: { search?: string }) {
  const [filter, setFilter] = useState<PackFilter>("all");
  const basket = useSoundPackBasket();
  const shown = packsIn(filter);

  return (
    <div className="space-y-4">
      {search ? <PackReturn ids={search} onDone={basket.clear} /> : null}

      <section
        aria-label="Direct purchase notice"
        className="rounded-2xl border border-[#FFD700]/55 bg-[#FFD700]/[0.06] p-4 shadow-[0_0_24px_rgba(255,215,0,0.10)]"
      >
        <h1 className="flex items-center gap-2 text-sm font-black uppercase leading-tight tracking-[0.04em] text-[#FFD700] sm:text-base">
          <Zap className="h-4 w-4 shrink-0" aria-hidden />
          {PACK_NOTICE.headline}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-white/75 sm:text-sm">{PACK_NOTICE.subtext}</p>
      </section>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Sound pack filters">
        {PACK_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={filter === f.id ? PILL : PILL_IDLE}
          >
            {f.label}
          </button>
        ))}
      </div>

      {shown.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((pack) => (
            <li key={pack.id}>
              <SoundPackCard
                pack={pack}
                inBasket={basket.ids.includes(pack.id)}
                onAdd={() => basket.add(pack.id)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-white/10 bg-white/[0.04] p-6 text-center text-sm text-white/60">
          No packs in that shelf yet.
        </p>
      )}

      <BasketBar basket={basket} />
    </div>
  );
}

/**
 * The page Stripe comes back to. Every pack in the order is downloaded once, each with its own click, so the browser sees
 * a direct download and not one blocked pop-up. A reload downloads nothing again: `sessionStorage` remembers the order.
 */
function PackReturn({ ids, onDone }: { ids: string; onDone: () => void }) {
  const { user, loading } = useAuth();
  const [ready, setReady] = useState(false);
  const done = useRef(false);
  // Read once, so a new array on each render does not restart the download check.
  const [packs] = useState(() => packsFromParam(ids));

  useEffect(() => {
    if (!packs.length || loading || !user || done.current) return;
    const key = `cta.packs.given.${user.id}.${ids}`;
    if (window.sessionStorage.getItem(key)) return;
    done.current = true;
    window.sessionStorage.setItem(key, "1");
    packs.forEach((pack, i) => window.setTimeout(() => downloadPack(pack), i * 700));
    onDone();
    toast.success(packs.length === 1 ? `${packs[0]!.title} is downloading.` : "Your packs are downloading.");
    setReady(true);
  }, [ids, loading, user, onDone, packs.length]);

  if (!packs.length) return null;
  const names = packs.map((pack) => pack.title).join(", ");
  return (
    <section
      aria-label="Sound pack download"
      className="rounded-2xl border border-[#4D8CFF]/45 bg-white/[0.04] p-3 sm:flex sm:items-center sm:justify-between sm:gap-3"
    >
      <p className="text-sm text-white/80">
        {user || loading ? (
          <>
            <span className="font-bold text-white">{names}</span> — if you just paid, the ZIP
            {packs.length === 1 ? " starts" : "s start"} on {packs.length === 1 ? "its" : "their"} own. If not, use Download
            below.
          </>
        ) : (
          <>
            <span className="font-bold text-white">{names}</span> — sign in with the address you paid with to download.
          </>
        )}
      </p>
      {!(user || loading) ? (
        <Link
          to="/login"
          search={{ next: `/store?tab=packs&packs=${ids}` }}
          className={`${PILL} mt-2 sm:mt-0`}
        >
          <LogIn className="h-4 w-4" /> Sign in
        </Link>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2 sm:mt-0">
        {packs.map((pack) => (
          <button key={pack.id} type="button" className={PILL} onClick={() => downloadPack(pack)}>
            <Download className="h-4 w-4" /> {pack.title.split(":")[0]}
          </button>
        ))}
      </div>
      <span className="sr-only">{ready ? "Downloaded" : ""}</span>
    </section>
  );
}

function SoundPackCard({
  pack,
  inBasket,
  onAdd,
}: {
  pack: SoundPack;
  inBasket: boolean;
  onAdd: () => void;
}) {
  const [playing, setPlaying] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [buying, setBuying] = useState(false);
  const handle = useRef<DemoHandle | null>(null);
  const timer = useRef<number | null>(null);

  const stopTimer = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };
  const stop = () => {
    stopTimer();
    handle.current?.stop();
    handle.current = null;
    setPlaying(null);
    setElapsed(0);
  };
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearInterval(timer.current);
      handle.current?.stop();
    },
    [],
  );

  function play(index: number) {
    if (playing === index) {
      stop();
      return;
    }
    stop();
    try {
      const take = playPackDemo(pack, index);
      handle.current = take;
      setPlaying(index);
      setElapsed(0);
      timer.current = window.setInterval(() => setElapsed(take.elapsed()), 100);
      void take.ended.then(() => {
        if (handle.current === take) {
          handle.current = null;
          stopTimer();
          setPlaying(null);
          setElapsed(0);
        }
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The demo could not play in this browser.");
    }
  }

  async function buyNow() {
    setBuying(true);
    try {
      await openSoundPackCheckout([pack.id]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Checkout could not open. Try again.");
    } finally {
      setBuying(false);
    }
  }

  const clock = (s: number) => `0:${String(Math.floor(s)).padStart(2, "0")}`;

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-2.5 transition hover:border-[#4D8CFF]/35">
      <SoundPackCover pack={pack} className="aspect-[4/3]" />

      <h2 className="mt-2.5 text-base font-black leading-tight text-white">{pack.title}</h2>
      <p className="mt-1 text-xs leading-snug text-white/65">{pack.blurb}</p>
      <p className="mt-1 text-[11px] leading-snug text-white/45">{pack.specs}</p>

      <div className="mt-2 flex flex-wrap gap-1">
        {[pack.key, `${pack.bpm} BPM`, pack.formats].map((fact) => (
          <span
            key={fact}
            className="rounded border border-white/12 bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-white/70"
          >
            {fact}
          </span>
        ))}
      </div>

      {/* Four demo pills, directly above the waveform bar. */}
      <div className="mt-2.5 flex gap-1" role="group" aria-label={`${pack.title} demos`}>
        {pack.demos.map((demo, i) => {
          const on = playing === i;
          return (
            <button
              key={demo.label}
              type="button"
              aria-pressed={on}
              onClick={() => play(i)}
              className={`inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border text-[11px] font-bold transition ${
                on
                  ? "border-[#4D8CFF] bg-white text-[#004AAD]"
                  : "border-white/12 bg-white/[0.05] text-white/80 hover:border-[#4D8CFF]/45 hover:text-white"
              }`}
            >
              {on ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {demo.label}
            </button>
          );
        })}
      </div>

      <div className="mt-1.5 flex items-center gap-2">
        <DemoWave pack={pack} on={playing !== null} />
        <span className="shrink-0 font-mono text-[10px] text-white/55">
          {clock(elapsed)} / 0:{DEMO_SECONDS}
        </span>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
        <div className="min-w-0">
          <p className="truncate text-[11px] text-white/55">Prod. by {PACK_AUTHOR}</p>
          <p className="text-lg font-black leading-tight text-white">{packPrice(pack)}</p>
        </div>
        <span className="rounded border border-[#FFD700]/55 bg-[#FFD700]/10 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.08em] text-[#FFD700]">
          Direct purchase
        </span>
      </div>

      <div className="mt-2 grid grid-cols-[1fr_1fr] gap-1.5">
        <button
          type="button"
          onClick={onAdd}
          disabled={inBasket}
          aria-label={inBasket ? `${pack.title} is in your basket` : `Add ${pack.title} to cart`}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#004AAD] text-xs font-black uppercase tracking-wide text-white transition hover:bg-[#0056c8] disabled:opacity-70"
        >
          {inBasket ? <Check className="h-3.5 w-3.5" /> : <ShoppingBag className="h-3.5 w-3.5" />}
          {inBasket ? "In cart" : "Add to cart"}
        </button>
        <button type="button" onClick={() => void buyNow()} disabled={buying} className={`${PILL} h-10`}>
          {buying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Buy now
        </button>
      </div>
    </article>
  );
}

type Basket = ReturnType<typeof useSoundPackBasket>;

/** The basket bar: what is in it, what it costs, and one Stripe checkout for the whole order. */
function BasketBar({ basket }: { basket: Basket }) {
  const [open, setOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  if (!basket.count) return null;

  async function pay() {
    setPaying(true);
    try {
      await openSoundPackCheckout(basket.ids);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Checkout could not open. Try again.");
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="sticky bottom-2 z-20 rounded-2xl border border-[#4D8CFF]/45 bg-[#0B0B0B]/95 p-2.5 shadow-[0_0_24px_rgba(77,140,255,0.22)] backdrop-blur">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`${PILL_IDLE} min-w-0 flex-1 justify-between`}
        >
          <span className="truncate">
            Your cart · {basket.count} pack{basket.count === 1 ? "" : "s"}
          </span>
          <span className="font-black text-white">{usdCents(basket.total)}</span>
        </button>
        <button type="button" className={`${PILL} h-9`} onClick={() => void pay()} disabled={paying}>
          {paying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShoppingBag className="h-3.5 w-3.5" />} Checkout
        </button>
        <button type="button" className={`${PILL_IDLE} h-9 px-2`} onClick={basket.clear} aria-label="Empty the cart">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {open ? (
        <ul className="mt-2 space-y-1 border-t border-white/10 pt-2">
          {basket.packs.map((pack) => (
            <li key={pack.id} className="flex items-center gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate text-white/85">{pack.title}</span>
              <span className="shrink-0 font-semibold text-white">{packPrice(pack)}</span>
              <button
                type="button"
                onClick={() => basket.remove(pack.id)}
                aria-label={`Remove ${pack.title}`}
                className="shrink-0 rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** The waveform bar under the demos: bars grow while a demo plays, and the bar is one still strip when it rests. */
function DemoWave({ pack, on }: { pack: SoundPack; on: boolean }) {
  const peaks = PACK_PEAKS[pack.id] ?? PACK_PEAKS["late-night-soul"]!;
  return (
    <div
      aria-hidden
      className="flex h-7 min-w-0 flex-1 items-center gap-[2px] overflow-hidden rounded-md border border-white/10 bg-[#0B0B0B] px-1.5"
    >
      {peaks.map((h, i) => (
        <span
          key={i}
          className={`w-[3px] shrink-0 rounded-sm transition-all ${on ? "animate-pulse" : ""}`}
          style={{
            height: `${Math.max(10, h * 100)}%`,
            backgroundColor: i % 5 === 0 ? CTA.gold : CTA.cobaltLight,
            opacity: on ? 0.95 : 0.45,
            animationDelay: `${(i % 8) * 60}ms`,
          }}
        />
      ))}
    </div>
  );
}

/** A fixed shape per pack, so the bar is the same strip on every load and never jumps while it plays. */
const PACK_PEAKS: Record<string, number[]> = {
  "late-night-soul": [0.25, 0.5, 0.35, 0.8, 0.45, 0.65, 0.3, 0.9, 0.55, 0.4, 0.75, 0.5, 0.35, 0.85, 0.45, 0.6, 0.3, 0.7, 0.5, 0.4, 0.65, 0.35, 0.8, 0.5, 0.3, 0.6],
  "neo-soul-velvet": [0.4, 0.6, 0.35, 0.75, 0.5, 0.85, 0.4, 0.65, 0.3, 0.7, 0.45, 0.8, 0.55, 0.35, 0.7, 0.5, 0.4, 0.75, 0.3, 0.6, 0.45, 0.8, 0.5, 0.35, 0.65, 0.4],
  "melodic-midwest": [0.3, 0.7, 0.45, 0.9, 0.35, 0.6, 0.8, 0.4, 0.65, 0.5, 0.75, 0.3, 0.85, 0.45, 0.6, 0.35, 0.8, 0.5, 0.4, 0.7, 0.55, 0.3, 0.75, 0.45, 0.6, 0.35],
  "collective-02": [0.35, 0.55, 0.45, 0.8, 0.4, 0.7, 0.5, 0.9, 0.35, 0.6, 0.75, 0.45, 0.65, 0.3, 0.85, 0.5, 0.4, 0.7, 0.55, 0.35, 0.8, 0.45, 0.6, 0.3, 0.75, 0.5],
  "collective-03": [0.6, 0.95, 0.45, 0.8, 0.55, 0.9, 0.4, 0.85, 0.7, 0.5, 0.95, 0.6, 0.75, 0.45, 0.9, 0.55, 0.8, 0.4, 0.85, 0.65, 0.5, 0.9, 0.6, 0.75, 0.45, 0.85],
};
