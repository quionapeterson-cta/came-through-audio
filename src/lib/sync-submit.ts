/**
 * Which beat the sync submission opens on (founder, 2026-12-12).
 *
 * Beat Hub's "Submit for Sync" carries the beat in the link, and the form used to read that value as an id alone: the
 * hub sends the beat's public slug, so the beat was never picked and the form fell back to its first row. The pick now
 * matches the asking value against the id, the public slug and the share link, and a value it cannot match is said out
 * loud instead of being ignored.
 */

/** Just the fields a beat needs to be picked and offered. */
type PickableBeat = {
  id: string;
  slug?: string | null;
  shareUrl?: string | null;
  isPublished?: boolean;
  isPublic?: boolean;
  hasTrackout?: boolean;
};

/** A beat the form can offer: published, public, and carrying its trackout ZIP. */
export function submittable(beat: PickableBeat): boolean {
  return !!beat.isPublished && !!beat.isPublic && !!beat.hasTrackout;
}

/** The last part of a shared link (`/beat/<slug>`) as the slug, or "" for anything else. */
function slugFromLink(value: string): string {
  const hit = /\/beat\/([^/?#]+)\/?$/i.exec(value.trim());
  return hit?.[1] ? decodeURIComponent(hit[1]) : "";
}

/**
 * The beat the form opens on: the asked beat when it can be sent, else the first ready beat, else "".
 *
 * `asked` is what the link carried (`?beat=`). It is compared with the id, the slug and the share link, and the slug is
 * compared without case or stray spaces, because a link may arrive copied with either.
 */
export function startingBeatId(ready: PickableBeat[], asked: string | null | undefined): string {
  const want = (asked ?? "").trim();
  const first = ready[0]?.id ?? "";
  if (!want) return first;
  const wanted = normalize(want);
  const hit = ready.find(
    (b) =>
      normalize(b.id) === wanted ||
      normalize(b.slug) === wanted ||
      (!!b.shareUrl && normalize(b.shareUrl) === wanted),
  );
  return hit?.id ?? first;
}

/** The asked beat that is not on the offerable list, for the page to name it. Null when it is there or nothing was asked. */
export function unmatchedAsk(ready: PickableBeat[], asked: string | null | undefined): string | null {
  const want = (asked ?? "").trim();
  if (!want) return null;
  const wanted = normalize(want);
  const hit = ready.some(
    (b) =>
      normalize(b.id) === wanted ||
      normalize(b.slug) === wanted ||
      (!!b.shareUrl && normalize(b.shareUrl) === wanted),
  );
  return hit ? null : want;
}

/**
 * The slug a link may carry where the id was expected: a public slug is not a uuid, so this tells the two apart and
 * keeps the mismatch honest.
 */
export function looksLikeUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

function normalize(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  return (looksLikeUuid(v) ? v : slugFromLink(v) || v).toLowerCase();
}
