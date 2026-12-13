import { CTA } from "@/lib/cta-store-ui";
import type { SoundPack } from "@/lib/sound-packs";

/**
 * The five Sound Pack covers (founder, 2026-12-13): each is its own studio picture in `public/sound-packs/<id>.jpg`,
 * measured to the cover art the founder approved — the keys under a gold-and-cobalt wave, the velvet console with cobalt
 * and lavender-gold bars, the midwest keys under gold and blue spikes, the obsidian-and-cobalt vinyl with a gold rim, and
 * the lit drum pads. The CTA badge is stamped over the picture here, so the art itself never has to carry it.
 *
 * No cover carries a FREE badge, a producer's name or a repeated "CTA" prefix.
 */

/** The cover picture's address, by pack. */
export function coverImage(pack: SoundPack): string {
  return `/sound-packs/${pack.id}.jpg`;
}

/** The official CTA mark: a wave inside a ring, with the cobalt arrow climbing through it. */
export function CtaBadge({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-label="Came Through Audio" role="img">
      <circle cx="32" cy="32" r="29" fill="rgba(11,11,11,0.82)" stroke={CTA.white} strokeWidth="2.4" />
      <path
        d="M12 34 h4 l3 -9 4 18 5 -26 5 22 4 -14 3 8"
        fill="none"
        stroke={CTA.white}
        strokeWidth="2.8"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M37 40 l6 -8 4 6 7 -12" fill="none" stroke={CTA.cobaltLight} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** One pack's square cover: the studio picture, the CTA badge in the corner, the pill and the cover text. */
export function SoundPackCover({ pack, className = "" }: { pack: SoundPack; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-xl bg-[#0B0B0B] ${className}`}>
      {/* The box keeps its size before the picture arrives, so a lazy cover never collapses or pushes the card around. */}
      <img
        src={coverImage(pack)}
        alt={`${pack.title} cover art`}
        loading="lazy"
        decoding="async"
        width={800}
        height={600}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <span className="absolute left-2.5 top-2.5 rounded bg-white/90 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.1em] text-[#004AAD]">
        {pack.pill}
      </span>
      <span className="absolute right-2 top-2 rounded-full shadow-[0_0_14px_rgba(0,0,0,0.55)]">
        <CtaBadge size={30} />
      </span>
      {pack.coverText ? (
        <span className="absolute bottom-2.5 left-2.5 max-w-[72%] text-[10px] font-black uppercase leading-tight tracking-[0.06em] text-white drop-shadow">
          {pack.coverText}
        </span>
      ) : null}
    </div>
  );
}
