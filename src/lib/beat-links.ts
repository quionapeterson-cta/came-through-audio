import { SITE_URL } from "./email-layout";

/**
 * A public beat's own address (founder, 2026-12-07): every beat in the store carries a readable slug, so a producer can
 * paste one link — never their whole store — into a DM, a post or a beat tape. The slug is made once, when the beat is
 * listed, and never regenerated: a shared link keeps working when the title is edited.
 */
export const BEAT_SHARE_PREFIX = "/beat/";

/** Lowercase, punctuation to single hyphens, 48 characters of title, then six characters that keep two beats apart. */
export function beatSlugFrom(title: string, seed: string): string {
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  const suffix =
    seed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 6) || "beat01";
  return `${words || "beat"}-${suffix}`;
}

export function beatSharePath(slug: string): string {
  return `${BEAT_SHARE_PREFIX}${encodeURIComponent(slug.trim())}`;
}

export function beatShareUrl(slug: string, siteUrl: string = SITE_URL): string {
  return `${siteUrl.replace(/\/+$/, "")}${beatSharePath(slug)}`;
}
