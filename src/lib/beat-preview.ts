import { SITE_URL } from "./email-layout";
import { formatCents } from "./journal";

/**
 * What a pasted beat link says before anyone clicks it (founder, 2026-12-07).
 *
 * A producer shares `/beat/<slug>` in a DM or a post, so the page's own title, description and cover picture are the
 * advertisement: the preview card is built from the beat, never from a generic line about licensing. These are pure
 * functions so the wording can be tested without a browser, and the values they read are exactly what `publicBeat`
 * already returns — a title, a producer, the musical facts and the three prices.
 */
export type BeatShareFacts = {
  title: string;
  producerName: string;
  musicalKey: string;
  bpm: number | null;
  genre: string;
  nonExclusiveCents: number;
  trackoutCents: number;
  exclusiveCents: number;
};

/** One line, no control characters: a preview card has no room for a title's line breaks. */
function clean(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** "Night Drive · Karma Came" — the beat first, because that is what was shared. */
export function beatShareTitle(beat: BeatShareFacts): string {
  const title = clean(beat.title) || "Untitled beat";
  const producer = clean(beat.producerName);
  return producer ? `${title} · ${producer}` : title;
}

/**
 * The facts a buyer wants before the tap: what it sounds like, and what it costs. Only the beats' own values are
 * written here — no promise, no allowance and no price that the producer did not set.
 */
export function beatShareDescription(beat: BeatShareFacts): string {
  const title = clean(beat.title) || "this beat";
  const producer = clean(beat.producerName);
  const facts = [
    clean(beat.musicalKey),
    beat.bpm ? `${beat.bpm} BPM` : "",
    clean(beat.genre),
  ].filter(Boolean);
  const listen = `Listen to “${title}”${producer ? ` by ${producer}` : ""}${
    facts.length ? ` — ${facts.join(", ")}` : ""
  }.`;
  return `${listen} Lease ${formatCents(beat.nonExclusiveCents)} · Trackout ${formatCents(
    beat.trackoutCents,
  )} · Exclusive ${formatCents(beat.exclusiveCents)}.`;
}

/**
 * The preview picture: the beat's own cover art, served from our own address rather than a signed storage link that
 * would expire and leave a broken card behind. No cover art means no picture at all — a made-up card would not be the
 * beat the producer shared.
 */
export function beatCoverUrl(slug: string, hasCover: boolean, siteUrl: string = SITE_URL): string {
  const clean = slug.trim();
  if (!hasCover || !clean) return "";
  return `${siteUrl.replace(/\/+$/, "")}/beat/${encodeURIComponent(clean)}/cover`;
}

/** The address the card points at, on the published site, whatever host answered the request. */
export function beatShareUrlFor(slug: string, siteUrl: string = SITE_URL): string {
  return `${siteUrl.replace(/\/+$/, "")}/beat/${encodeURIComponent(slug.trim())}`;
}

/** A beat that is not public says so plainly and promises nothing. */
export const BEAT_PREVIEW_MISSING_TITLE = "This beat isn't public — Came Through Audio";
export const BEAT_PREVIEW_MISSING_DESCRIPTION =
  "The producer hasn't shared this beat, or the link is older than the listing. Hear beats and license them on Came Through Audio.";
