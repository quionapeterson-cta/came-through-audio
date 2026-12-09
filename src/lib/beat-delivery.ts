/**
 * What a beat licence actually hands over (founder, 2026-12-07): each tier delivers its own files from
 * `BEAT_TIER_FILES` in `beat-sales.ts` — MP3 for Non-Exclusive, the WAV for Limited Non-Exclusive, and the WAV with the
 * trackout ZIP for Limited Exclusive and Exclusive. Every sale keeps one tag in its files (founder, 2026-12-09).
 *
 * The rules are pure so the server and the tests agree, and the browser is never the authority on which files a tier
 * buys: the server reads the order's own tier and the beat's own keys.
 */
import { filesForTier } from "./beat-sales";

export type BeatFileKind = "mp3" | "wav" | "trackout";

export type BeatFileDef = {
  kind: BeatFileKind;
  /** The producer_beats column that holds its storage key. */
  column: "master_mp3_key" | "master_wav_key" | "trackout_zip_key";
  label: string;
  /** What the buyer receives, in the download list and the email. */
  detail: string;
};

export const BEAT_FILES: Record<BeatFileKind, BeatFileDef> = {
  mp3: {
    kind: "mp3",
    column: "master_mp3_key",
    label: "MP3 master",
    detail: "The MP3, with one producer tag, ready to release or upload.",
  },
  wav: {
    kind: "wav",
    column: "master_wav_key",
    label: "WAV master",
    detail: "The full-quality WAV master of the instrumental.",
  },
  trackout: {
    kind: "trackout",
    column: "trackout_zip_key",
    label: "Trackout stems",
    detail: "The separate instrumental tracks, zipped for your DAW.",
  },
};

export const BEAT_FILE_KINDS: BeatFileKind[] = ["mp3", "wav", "trackout"];

/** The files a licence tier delivers. An exclusive licence buys everything that exists for the beat. */
export function beatDownloadFiles(tier: string): BeatFileKind[] {
  // The four tiers (founder, 2026-12-09): Limited Non-Exclusive is WAV only, Limited Exclusive and Exclusive carry the
  // stems, and the old `trackout` name reads as Limited Exclusive.
  return filesForTier(tier);
}

export function beatFileKind(value: string): BeatFileKind | null {
  return (BEAT_FILE_KINDS as string[]).includes(value) ? (value as BeatFileKind) : null;
}

/** A master and a WAV are full songs; a trackout ZIP holds one file per instrument. */
export const BEAT_FILE_MAX_BYTES: Record<BeatFileKind, number> = {
  mp3: 200 * 1024 * 1024,
  wav: 200 * 1024 * 1024,
  trackout: 500 * 1024 * 1024,
};

const MIME_BY_KIND: Record<BeatFileKind, string[]> = {
  mp3: ["audio/mpeg", "audio/mp3", "audio/x-mpeg"],
  wav: ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"],
  trackout: [
    "application/zip",
    "application/x-zip-compressed",
    "application/octet-stream",
    "audio/zip",
  ],
};

/** The bucket's own list has to accept the type too; this is the app's earlier, friendlier refusal. */
export function beatFileTypeAllowed(kind: BeatFileKind, type: string): boolean {
  const clean = type.trim().toLowerCase();
  if (!clean) return false;
  return MIME_BY_KIND[kind].includes(clean);
}

/**
 * A file must sit in its owner's own folder and under this beat, so a key can never point at another producer's audio.
 */
export function beatFileKeyAllowed(key: string, userId: string, beatId: string): boolean {
  return !!key && key.startsWith(`${userId}/beats/${beatId}/`) && !key.includes("..");
}

/** The parked (tagged) preview a limited or exclusive copy plays, when the beat has one (founder, 2026-12-09). */
export const TAGGED_DELIVERY_FILE: Omit<BeatFileDef, "column"> & { column: "preview_r2_key" } = {
  kind: "mp3",
  column: "preview_r2_key",
  label: "Tagged MP3",
  detail: "The tagged MP3 the store played.",
};
