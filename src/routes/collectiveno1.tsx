import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BadgeCheck, CheckCircle2, Download, Lock } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  COLLECTIVE_NO1_IG,
  COLLECTIVE_NO1_IG_CHANNEL,
  COLLECTIVE_NO1_NAME,
  VOCAL_CHAINS,
  type VocalChainFile,
} from "@/lib/collective-no1";
import { downloadVocalChain } from "@/lib/vc-templates";

/**
 * Collective No. 01 Studio Gift, `/collectiveno1` (founder, 2026-12-13). An unlisted page a verified Crown Keeper is sent
 * to by hand: it is never linked from the public navigation or the Sound Packs page, and it carries `noindex` so a search
 * engine never adds it.
 *
 * The two buttons download a real Pro Tools package (a ZIP made in the browser) for the male and the female vocal chain.
 * They are the only free items anywhere on the site; nothing here is a beat, a price or a checkout.
 */
export const Route = createFileRoute("/collectiveno1")({
  head: () => ({
    meta: [
      { title: `Collective No. 01 Studio Gift — Came Through Audio` },
      {
        name: "description",
        content: "Your Collective No. 01 studio gift: the male and female Pro Tools vocal chain templates.",
      },
      { property: "og:title", content: `Collective No. 01 Studio Gift — Came Through Audio` },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: CollectiveNo1Page,
});

function CollectiveNo1Page() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0B0B0B] text-white">
      {/* The vault's own grid, in the brand's faint cobalt and gold. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(77,140,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,215,0,0.18) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
        }}
      />
      <div aria-hidden className="pointer-events-none absolute -left-24 top-40 h-72 w-72 rounded-full bg-[#004AAD]/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-20 top-10 h-64 w-64 rounded-full bg-[#FFD700]/10 blur-3xl" />

      <header className="relative flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <BrandLogo showName={false} />
          <p className="min-w-0 text-[10px] font-black uppercase leading-tight tracking-[0.1em] text-white sm:text-xs sm:tracking-[0.14em]">
            Came Through Audio <span className="text-[#4D8CFF]">//</span>{" "}
            <span className="text-[#FFD700]">COLLECTIVE NO. 01 VAULT</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FFD700]/55 bg-[#FFD700]/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.1em] text-[#FFD700] sm:text-[10px]">
            <BadgeCheck className="h-3 w-3" aria-hidden /> Verified Crown Keeper
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#4D8CFF]/55 bg-[#4D8CFF]/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.1em] text-[#4D8CFF] sm:text-[10px]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#4D8CFF]" aria-hidden />
            Collective status: Active
          </span>
        </div>
      </header>

      <div className="relative mx-auto w-full max-w-5xl px-3 py-8 sm:px-6 sm:py-12">
        <section className="text-center">
          <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#FFD700] sm:text-xs">
            Exclusive member reward / {COLLECTIVE_NO1_NAME}
          </p>
          <h1 className="mt-2 text-2xl font-black uppercase leading-tight tracking-tight sm:text-4xl">
            Unlock your {COLLECTIVE_NO1_NAME} studio gift
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-white/70">
            As a verified Crown Keeper, claim your Pro Tools vocal template below.
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#FFD700]/50 bg-[#FFD700]/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-[#FFD700]">
            <Lock className="h-3 w-3" aria-hidden /> {COLLECTIVE_NO1_NAME} • Verified access
          </span>
        </section>

        <section className="mt-8 text-center">
          <h2 className="text-base font-black uppercase tracking-[0.04em] sm:text-xl">Choose your Pro Tools vocal chain template</h2>
          <p className="mt-1 text-xs text-white/60 sm:text-sm">
            Clean Forward Rap / Pop Template · 100% Stock Plugins · Pro Tools Template
          </p>
        </section>

        <div className="mx-auto mt-4 grid max-w-2xl gap-3">
          {VOCAL_CHAINS.map((chain) => (
            <ChainCard key={chain.id} chain={chain} />
          ))}
        </div>

        <p className="mt-6 text-center text-[11px] leading-relaxed text-white/45">
          Both packages are stock-plugin templates: every setting, track colour and I/O route is printed inside the ZIP, so
          they open in any Pro Tools session without a third-party download.
        </p>
      </div>

      <footer className="relative border-t border-white/10 px-3 py-5 text-center text-[10px] uppercase tracking-[0.08em] text-white/50 sm:px-6">
        <p>Came Through Audio © 2026 • Official Crown Keepers Collective</p>
        <p className="mt-1 normal-case tracking-normal">
          IG:{" "}
          <a href="https://www.instagram.com/camethroughaudio" target="_blank" rel="noopener noreferrer" className="text-[#4D8CFF] hover:text-white">
            {COLLECTIVE_NO1_IG}
          </a>{" "}
          <span className="text-white/30">|</span> Community:{" "}
          <a href={COLLECTIVE_NO1_IG_CHANNEL} target="_blank" rel="noopener noreferrer" className="text-[#FFD700] hover:text-white">
            Join the Crown Keepers broadcast channel
          </a>
        </p>
      </footer>
    </main>
  );
}

const TONES = {
  cobalt: {
    ring: "#4D8CFF",
    glow: "rgba(77,140,255,0.45)",
    text: "#4D8CFF",
    fill: "rgba(0,74,173,0.22)",
  },
  gold: {
    ring: "#FFD700",
    glow: "rgba(255,215,0,0.42)",
    text: "#FFD700",
    fill: "rgba(255,215,0,0.14)",
  },
} as const;

function ChainCard({ chain }: { chain: VocalChainFile }) {
  const [ready, setReady] = useState(false);
  const tone = TONES[chain.tone];

  function download() {
    downloadVocalChain(chain.id);
    setReady(true);
  }

  return (
    <article className="flex h-full flex-col rounded-2xl border border-white/12 bg-white/[0.04] p-4 text-center backdrop-blur-sm">
      <div className="mx-auto w-full max-w-[220px]">
        <Silhouette tone={chain.tone} />
      </div>
      <h3 className="mt-3 text-lg font-black uppercase tracking-wide">{chain.title}</h3>
      <p className="text-xs text-white/60">Clean Forward Rap / Pop Template</p>
      <ul className="mt-3 space-y-1.5 text-left text-xs leading-snug text-white/80">
        {chain.specs.map((spec) => (
          <li key={spec} className="flex gap-1.5">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: tone.text }} aria-hidden />
            <span>{spec}</span>
          </li>
        ))}
      </ul>
      <span className="mx-auto mt-3 inline-flex items-center gap-1 rounded-full border border-[#FFD700]/55 bg-[#FFD700]/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.1em] text-[#FFD700]">
        <BadgeCheck className="h-3 w-3" aria-hidden /> Included with {COLLECTIVE_NO1_NAME}
      </span>
      <button
        type="button"
        onClick={download}
        className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white text-sm font-black uppercase tracking-wide text-[#0B0B0B] transition hover:bg-white/90"
      >
        <Download className="h-4 w-4" aria-hidden />
        {ready ? `Downloaded · get it again` : `Download ${chain.id} template (free)`}
      </button>
      <span className="sr-only">{ready ? `${chain.fileName} downloaded` : chain.fileName}</span>
    </article>
  );
}

/** The glowing studio profile: a head turned to a waveform, drawn in the card's own ink. */
function Silhouette({ tone }: { tone: VocalChainFile["tone"] }) {
  const colors = TONES[tone];
  const hair =
    tone === "gold"
      ? "M112 34 c-20 0 -32 14 -33 32 -1 9 -5 12 -9 15 8 2 12 3 18 2 -2 6 -1 10 0 14 3 12 12 20 24 22 10 2 20 -2 26 -9 9 -10 10 -25 6 -39 -3 -12 -11 -21 -22 -25 -2 -1 -5 -2 -10 -2 z"
      : "M106 30 c-16 0 -28 9 -30 24 -2 12 2 22 10 27 l-4 8 c5 3 11 4 16 2 4 8 6 14 5 21 -1 6 -4 9 -2 13 9 1 20 -2 28 -9 11 -10 14 -26 10 -40 -4 -16 -14 -26 -21 -30 -2 -1 -6 -4 -12 -6 z";
  return (
    <svg viewBox="0 0 220 180" role="img" aria-label={tone === "gold" ? "Female studio profile" : "Male studio profile"} className="h-auto w-full">
      <defs>
        <radialGradient id={`halo-${tone}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="40%" stopColor={colors.ring} stopOpacity="0.35" />
          <stop offset="100%" stopColor={colors.ring} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="220" height="180" rx="18" fill={`url(#halo-${tone})`} />
      <rect x="18" y="8" width="184" height="164" rx="14" fill="none" stroke={colors.ring} strokeWidth="2" opacity="0.85" />
      <path d={hair} fill={colors.fill} stroke={colors.ring} strokeWidth="2.2" strokeLinejoin="round" />
      {/* The waveform the profile sings into. */}
      <path
        d="M150 96 h4 l3 -12 4 26 5 -36 5 30 4 -18 4 10 3 -6"
        fill="none"
        stroke={colors.ring}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="110" cy="90" r="58" fill={colors.glow} opacity="0.18" />
    </svg>
  );
}
