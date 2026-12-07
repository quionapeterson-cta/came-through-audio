/**
 * What a beat licence actually hands over (founder, 2026-12-07): every purchase delivers the untagged MP3; a trackout or
 * exclusive licence also delivers the WAV master and the trackout ZIP when the producer uploaded one.
 *
 * The rules are pure so the server and the tests agree, and the browser is never the authority on which files a tier
 * buys: the server reads the order's own tier and the beat's own keys.
 */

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
    detail: "The untagged MP3, ready to release or upload.",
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
  if (tier === "trackout" || tier === "exclusive") return ["mp3", "wav", "trackout"];
  return ["mp3"];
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
