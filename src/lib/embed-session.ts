import { readMetadata, type Metadata } from "@/lib/metadata";

/**
 * Embed Metadata helpers (PLAN-master-notes 3.1): the unsaved form survives leaving the tab or reloading, and an
 * album dropped in all at once lines up first song first.
 */

const draftKey = (userId?: string) => `cta-embed-draft:${userId ?? "guest"}`;

/** The details typed into Embed Metadata, kept in this browser until the song is submitted to the catalog. */
export function loadEmbedDraft(userId?: string): Metadata | undefined {
  try {
    const raw = localStorage.getItem(draftKey(userId));
    const m = raw ? (JSON.parse(raw) as Metadata) : undefined;
    return m && typeof m === "object" && typeof m.title === "string" ? m : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether the form holds anything a member typed. A form that only repeats the profile's defaults is not a draft: the
 * effect that saves it also runs on the first render, so saving that state made every visit announce unsaved details
 * (founder, 2026-12-10). The title, the album and the contributors are the fields that carry a song.
 */
export function embedDraftTyped(m: Metadata, defaults: Metadata): boolean {
  const typed = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  if (typed(m.title) && m.title.trim() !== (defaults.title ?? "").trim()) return true;
  if (typed(m.album) && m.album.trim() !== (defaults.album ?? "").trim()) return true;
  if (typed(m.trackNumber) || typed(m.trackTotal) || typed(m.releaseDate)) return true;
  // A contributor row that is still blank is not something somebody typed.
  const people = (list: { name?: string }[] | undefined) =>
    JSON.stringify((list ?? []).filter((c) => (c.name ?? "").trim()));
  const featured = (x: Metadata) => JSON.stringify((x.featured ?? []).filter((f) => f.trim()));
  return (
    people(m.writers) !== people(defaults.writers) ||
    people(m.producers) !== people(defaults.producers) ||
    people(m.composers) !== people(defaults.composers) ||
    featured(m) !== featured(defaults)
  );
}

/** Saves the draft, or clears it when the form only holds the profile's defaults (nothing typed yet). */
export function saveEmbedDraft(userId: string | undefined, m: Metadata, defaults: Metadata) {
  try {
    if (JSON.stringify(m) === JSON.stringify(defaults)) localStorage.removeItem(draftKey(userId));
    else localStorage.setItem(draftKey(userId), JSON.stringify(m));
  } catch {
    /* storage full or blocked: the form still works, it just won't survive a reload */
  }
}

const coverKey = (userId?: string) => `cta-embed-cover:${userId ?? "guest"}`;

/**
 * The cover the member picked, kept beside the draft (founder, 2026-11-09). The catalog tile holds a 160px thumbnail: blown
 * up in the preview it looked blurry, and it was never what went into a file. A restored session gets this copy instead, so
 * the preview is sharp and the master is tagged with the artwork the member actually chose.
 */
export async function coverForDraft(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.9);
}
export function saveEmbedCover(userId: string | undefined, dataUrl: string) {
  try {
    localStorage.setItem(coverKey(userId), dataUrl);
  } catch {
    /* storage full: the session still works, the cover just won't return */
  }
}
export function loadEmbedCover(userId?: string): string | undefined {
  try {
    const v = localStorage.getItem(coverKey(userId));
    return v?.startsWith("data:image/") ? v : undefined;
  } catch {
    return undefined;
  }
}
export function clearEmbedCover(userId?: string) {
  try {
    localStorage.removeItem(coverKey(userId));
  } catch {
    /* storage blocked */
  }
}

export function clearEmbedDraft(userId?: string) {
  try {
    localStorage.removeItem(draftKey(userId));
  } catch {
    /* storage blocked */
  }
}

/** The first number in a file name ("03 - Bloodline.mp3" → 3), or Infinity when there isn't one. */
export function fileNumber(name: string): number {
  const m = /\d+/.exec(name.replace(/\.[a-z0-9]+$/i, ""));
  return m ? Number(m[0]) : Infinity;
}

/** Album order: track number in the tags, then the number in the file name, then the name. */
export function orderFiles<T extends { name: string }>(
  files: T[],
  tagTrack: (f: T) => number,
): T[] {
  return files
    .map((f) => ({ f, tag: tagTrack(f), num: fileNumber(f.name) }))
    .sort(
      (a, b) =>
        a.tag - b.tag ||
        a.num - b.num ||
        a.f.name.localeCompare(b.f.name, undefined, { numeric: true }),
    )
    .map((x) => x.f);
}

/** Reads the track number from an MP3's tags (the first megabyte holds the text frames), or Infinity. */
async function tagTrack(file: File): Promise<number> {
  if (!/\.mp3$/i.test(file.name)) return Infinity; // WAV tags sit at the end of large files; the file name decides.
  try {
    const n = Number(readMetadata(await file.slice(0, 1024 * 1024).arrayBuffer()).trackNumber);
    return n > 0 ? n : Infinity;
  } catch {
    return Infinity;
  }
}

/** Sorts dropped audio files into album order, first song first. */
export async function orderAudioFiles(files: File[]): Promise<File[]> {
  if (files.length < 2) return files;
  const tags = new Map(await Promise.all(files.map(async (f) => [f, await tagTrack(f)] as const)));
  return orderFiles(files, (f) => tags.get(f) ?? Infinity);
}
