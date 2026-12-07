import { useId } from "react";

/**
 * The preset cover art, drawn (never photographed) in the cover's own ink and accent (founder, 2026-12-07).
 *
 * Every shape is a stroke in `ink`, so the art follows the colour picker: choose a new cover colour and the drawing
 * changes with it instead of sitting on top as a foreign picture. The tile repeats faintly behind the title and one
 * large motif sits at the centre of the cover; both stay under the words and under any sticker.
 */
const TILE = 64;

export function CoverArtMotif({ art }: { art: string }) {
  switch (art) {
    case "trophy":
      return (
        <g>
          <path d="M23 15h18v8a9 9 0 0 1-18 0z" />
          <path d="M23 18h-4a4 4 0 0 0 4 7" />
          <path d="M41 18h4a4 4 0 0 1-4 7" />
          <path d="M32 32v6" />
          <path d="M28 38h8l1 7H27z" />
          <path d="M25 45h14" />
        </g>
      );
    case "laurel":
      return (
        <g>
          <path d="M24 48c-7-7-8-18-2-26" />
          <path d="M40 48c7-7 8-18 2-26" />
          <path d="M23 41l-5-2M21 34l-5-1M21 27l-4-3M24 21l-2-4" />
          <path d="M41 41l5-2M43 34l5-1M43 27l4-3M40 21l2-4" />
          <path d="M32 24l1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z" />
        </g>
      );
    case "medal":
      return (
        <g>
          <path d="M25 12l-6 13M39 12l6 13" />
          <circle cx="32" cy="36" r="11" />
          <circle cx="32" cy="36" r="5.5" />
          <path d="M32 32l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" />
        </g>
      );
    case "spotlight":
      return (
        <g>
          <path d="M32 12l-16 38M32 12l16 38M32 12v38" />
          <path d="M32 4l1.6 4.8 4.8 1.6-4.8 1.6L32 17l-1.6-4.8L25.6 10l4.8-1.6z" />
        </g>
      );
    case "microphone":
      return (
        <g>
          <path d="M32 9a6 6 0 0 1 6 6v10a6 6 0 0 1-12 0V15a6 6 0 0 1 6-6z" />
          <path d="M27 18h10M27 22h10M27 26h10" />
          <path d="M32 31v6" />
          <path d="M25 37a7 7 0 0 0 14 0" />
          <path d="M23 45h18" />
        </g>
      );
    case "faders":
      return (
        <g>
          <path d="M22 11v42M32 11v42M42 11v42" />
          <rect x="18" y="19" width="8" height="5" rx="1" />
          <rect x="28" y="33" width="8" height="5" rx="1" />
          <rect x="38" y="24" width="8" height="5" rx="1" />
        </g>
      );
    case "cables":
      return (
        <g>
          <path d="M11 20c10 0 10 12 20 12s11-12 21-12" />
          <path d="M13 40c8 0 9-8 17-8s9 8 18 8" />
          <circle cx="11" cy="20" r="2.5" />
          <circle cx="52" cy="20" r="2.5" />
          <circle cx="13" cy="40" r="2.5" />
        </g>
      );
    case "headphones":
      return (
        <g>
          <path d="M20 36v-5a12 12 0 0 1 24 0v5" />
          <rect x="16" y="34" width="8" height="13" rx="3" />
          <rect x="40" y="34" width="8" height="13" rx="3" />
        </g>
      );
    case "swirls":
      return (
        <g>
          <path d="M21 44c-9-4-6-16 4-16s12 10 4 12-8-6 0-8" />
          <path d="M45 20c7 3 6 13-2 13s-9-8-2-9" />
        </g>
      );
    case "sparkles":
      return (
        <g>
          <path d="M22 16l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
          <path d="M45 29l1.5 4.5 4.5 1.5-4.5 1.5L45 41l-1.5-4.5L39 35l4.5-1.5z" />
          <path d="M25 48l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
        </g>
      );
    case "hearts":
      return (
        <g>
          <path d="M32 44c-8-5-12-9-12-14a6 6 0 0 1 12-3 6 6 0 0 1 12 3c0 5-4 9-12 14z" />
          <circle cx="18" cy="21" r="1.8" />
          <circle cx="47" cy="19" r="1.8" />
          <circle cx="44" cy="45" r="1.8" />
        </g>
      );
    case "notes":
      return (
        <g>
          <path d="M28 44V24l14-3v17" />
          <ellipse cx="24.5" cy="45.5" rx="4.5" ry="3.6" />
          <ellipse cx="38.5" cy="40" rx="4.5" ry="3.6" />
        </g>
      );
    default:
      return null;
  }
}

type ArtColors = { ink: string; accent: string };

/** The art across the whole cover: a faint repeating tile, one large motif behind the title, and a few accent marks. */
export function CoverArtLayer({ art, ink, accent }: ArtColors & { art: string }) {
  const raw = useId();
  const patternId = `cover-art-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg
      aria-hidden="true"
      data-cover-art={art}
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ color: ink }}
    >
      <defs>
        <pattern id={patternId} width={TILE} height={TILE} patternUnits="userSpaceOnUse">
          <g
            fill="none"
            stroke={ink}
            strokeWidth={1}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.18}
          >
            <CoverArtMotif art={art} />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      <svg
        x="0"
        y="0"
        width="100%"
        height="100%"
        viewBox="0 0 400 540"
        preserveAspectRatio="xMidYMid meet"
      >
        <g
          fill="none"
          stroke={ink}
          strokeWidth={0.7}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.26}
          transform="translate(104 118) scale(3)"
        >
          <CoverArtMotif art={art} />
        </g>
        <g stroke={accent} strokeWidth={1.4} opacity={0.5} fill="none">
          <path d="M40 500h56M304 40h56M40 540v-24M360 540v-24" />
        </g>
      </svg>
    </svg>
  );
}

/** A thumbnail of one preset, in the cover's own colours, so the row proves it follows the picker. */
export function CoverArtPreview({
  art,
  ink,
  accent,
  color,
}: ArtColors & { art: string; color: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className="h-full w-full">
      <rect width="64" height="64" fill={color} />
      <g
        fill="none"
        stroke={ink}
        strokeWidth={1.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.85}
        transform="translate(-16 -12) scale(1.5)"
      >
        <CoverArtMotif art={art} />
      </g>
      <path d={`M6 56h14`} stroke={accent} strokeWidth={1.5} opacity={0.8} />
    </svg>
  );
}
