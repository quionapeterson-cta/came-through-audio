import { TIER_LABEL, type Tier } from "./plans";

/**
 * A lifetime membership is a comped plan a super admin gives someone (founder, 2026-12-07): no price, no renewal and no
 * end date. The rules live here so the panel and the server agree on what is ready to send; the table and the tier
 * itself are the database's (public.lifetime_memberships, read by public.paid_tier).
 */
export const LIFETIME_TIERS = ["plus", "collaborate", "management"] as const;
export type LifetimeTier = (typeof LIFETIME_TIERS)[number];

export const LIFETIME_NOTE_MAX = 280;

/** The address a grant is keyed by, the same normalized form the account lookup uses. */
export function lifetimeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** What is wrong with a grant's fields, in words the admin can act on, or null when it is ready. */
export function lifetimeGrantProblem(input: {
  email: string;
  tier: string;
  note?: string | null;
}): string | null {
  const email = lifetimeEmail(input.email);
  if (!email) return "Type the member's email.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "That doesn't look like an email address.";
  if (!(LIFETIME_TIERS as readonly string[]).includes(input.tier))
    return "Choose the plan to give.";
  if ((input.note ?? "").trim().length > LIFETIME_NOTE_MAX)
    return `Keep the note under ${LIFETIME_NOTE_MAX} characters.`;
  return null;
}

export const lifetimeTierLabel = (tier: string): string => TIER_LABEL[tier as Tier] ?? tier;
