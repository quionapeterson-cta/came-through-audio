/**
 * B2B sync licensing, the rules (founder, 2026-12-09).
 *
 * A sync deal settles to Came Through Audio, and an outside producer's share of the net is 50/50 (`syncSplit` in
 * `beat-sales.ts`). An outside producer's beat reaches `active_in_sync` only when the producer has signed the separate
 * 50/50 net schedule AND CTA has countersigned it. A label-signed producer uses the beat's own `sync_enabled` and never
 * re-applies.
 *
 * The catalog sorts label-signed sync beats first, always, and curated outside beats second.
 */
import type { StoreBeat } from "./beat-store";

export const SYNC_STATUSES = [
  "none",
  "submitted",
  "in_review",
  "approved_pending_terms",
  "active_in_sync",
  "rejected",
] as const;
export type SyncStatus = (typeof SYNC_STATUSES)[number];

export const SYNC_STATUS_LABEL: Record<SyncStatus, string> = {
  none: "Not in sync",
  submitted: "Submitted",
  in_review: "In review",
  approved_pending_terms: "Approved · waiting for signatures",
  active_in_sync: "Live in sync",
  rejected: "Not accepted",
};

export function syncStatusLabel(status: string | null | undefined): string {
  return SYNC_STATUS_LABEL[(status ?? "none") as SyncStatus] ?? "Not in sync";
}

/** The one move each status allows. A rejected submission may be sent again from `submitted`. */
const NEXT: Record<SyncStatus, readonly SyncStatus[]> = {
  none: ["submitted"],
  submitted: ["in_review", "rejected"],
  in_review: ["approved_pending_terms", "rejected"],
  approved_pending_terms: ["active_in_sync", "rejected"],
  active_in_sync: ["rejected"],
  rejected: ["submitted"],
};

export function canMoveSync(from: string, to: string): boolean {
  return (NEXT[(from ?? "none") as SyncStatus] ?? []).includes(to as SyncStatus);
}

export type SyncTerms = {
  producer_signed_at: string | null;
  cta_signed_at: string | null;
};

/** Both signatures, or the beat stays where it is. */
export function termsFullySigned(terms: SyncTerms | null | undefined): boolean {
  return !!terms?.producer_signed_at && !!terms?.cta_signed_at;
}

/**
 * Whether a beat may go live in sync. A label-signed beat needs only its own switch; an outside beat needs the approved
 * submission and both signatures on the schedule.
 */
export function canActivateSync(input: {
  signed: boolean;
  syncEnabled: boolean;
  status: string;
  terms: SyncTerms | null | undefined;
}): boolean {
  if (input.signed) return input.syncEnabled;
  return input.status === "approved_pending_terms" && termsFullySigned(input.terms);
}

/** What a submission must carry before it can be sent: the declaration, and an IPI for the producer. */
export function submissionProblems(input: {
  noUnclearedSamples: boolean;
  ipi: string;
  coProducers: { name: string; share: string }[];
}): string[] {
  const problems: string[] = [];
  if (!input.noUnclearedSamples) problems.push("Confirm the beat has no uncleared samples.");
  if (!input.ipi.trim()) problems.push("Add your IPI name number.");
  const named = input.coProducers.filter((c) => c.name.trim());
  if (named.some((c) => !c.share.trim())) problems.push("Give every co-producer their share.");
  return problems;
}

/**
 * Whether a beat is open in the sync catalog (founder, 2026-12-10). A label-signed beat is cleared by the label itself,
 * so its own trackout files are the switch: Karma Came's beat with stems appears in the sync area by itself, with no
 * submission and no review. An outside beat still needs the review that ends in `active_in_sync`.
 */
export function syncLive(beat: {
  storeOwnerType?: string | undefined;
  syncStatus?: string | undefined;
  availableFiles?: { trackout?: boolean } | undefined;
  isExclusiveSold?: boolean | undefined;
}): boolean {
  if (beat.isExclusiveSold) return false;
  if (beat.syncStatus === "active_in_sync") return true;
  return beat.storeOwnerType === "cta_label" && !!beat.availableFiles?.trackout;
}

/** A beat's "One-Stop Ready" mark: the master and the writing are cleared in one place. */
export function oneStopReady(beat: {
  storeOwnerType?: string | undefined;
  syncStatus?: string | undefined;
  availableFiles?: { trackout?: boolean } | undefined;
  isExclusiveSold?: boolean | undefined;
}): boolean {
  return beat.storeOwnerType === "cta_label" && syncLive(beat);
}

export type SyncFilters = {
  genre?: string;
  mood?: string;
  bpmMin?: number | null;
  bpmMax?: number | null;
  durationMaxSec?: number | null;
  stemsOnly?: boolean;
};

/** The /sync catalog: label-signed sync beats first, then curated outside beats, each newest first. */
export function syncCatalog<T extends StoreBeat & { syncStatus?: string; isExclusiveSold?: boolean }>(
  beats: T[],
  filters: SyncFilters = {},
): T[] {
  const live = beats.filter((b) => {
    if (!syncLive(b)) return false;
    if (filters.genre && filters.genre !== "All" && b.genre !== filters.genre) return false;
    if (filters.mood && filters.mood !== "All" && (b.mood ?? "") !== filters.mood) return false;
    if (filters.bpmMin != null && (b.bpm ?? 0) < filters.bpmMin) return false;
    if (filters.bpmMax != null && (b.bpm ?? 0) > filters.bpmMax) return false;
    if (filters.durationMaxSec != null && (b.durationSec ?? 0) > filters.durationMaxSec) return false;
    if (filters.stemsOnly && !b.availableFiles?.trackout) return false;
    return true;
  });
  const rank = (b: T) => (b.storeOwnerType === "cta_label" ? 0 : 1);
  return [...live].sort((a, b) => rank(a) - rank(b));
}
