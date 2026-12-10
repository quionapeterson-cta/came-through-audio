/**
 * The first-time workspace tour (founder, 2026-12-10).
 *
 * Two modes: a quick tour that points at each of the nine tabs in nav order without moving the page, and a full tour
 * that walks the tabs in three short chapters and says how the work connects. The rules live here, apart from the
 * screen, so they can be checked without a browser.
 *
 * The tour never touches a write. A full tour opens a tab, which is navigation only; no tour step clicks a button on
 * the page, starts a recording or opens a checkout. A tab the member's plan has not unlocked is previewed where it
 * stands: its nav entry is spotlighted with a note, and the page never opens.
 */
import { hasTier, TIER_LABEL, type Tier } from "./plans";

export type TourMode = "quick" | "full";

/** Where a tour's memory lives beside the account: three fields in the member's own user_metadata. */
export const TOUR_META = {
  mode: "workspace_tour_mode",
  completed: "workspace_tour_completed_at",
  dismissed: "workspace_tour_dismissed_at",
} as const;

/** One field on a tab's page that a stop can point at, and how long to wait for it before the stop gives up. */
export type TourAnchor = { id: string; settleMs: number };

export type TourStop = {
  /** The tab whose nav entry sits in the strip (see `tabs` in workspace.tsx). */
  tab: string;
  title: string;
  body: string;
  /** The plan that unlocks this tab, when a Free account only previews it. */
  lockedFrom?: Tier;
  /** What the member gets once the tab is unlocked, told in one sentence. */
  outcome?: string;
  /** A part of the page to point at while it is open. A stop whose anchor is missing is skipped, never stalled on. */
  anchor?: TourAnchor;
  /** Nav entries to name inside this stop's sentence, because the link between them is the point. */
  links?: string[];
};

export type TourChapter = { title: string; stops: TourStop[] };

/** The quick tour: one stop per tab, in the order the nav row shows them. */
export const QUICK_TOUR: TourStop[] = [
  {
    tab: "embed",
    title: "Embed Metadata",
    body: "Write your credits, codes, lyrics and artwork inside the master file itself, so they travel with it.",
    lockedFrom: "plus",
    outcome: "Since Catalog Plus, every song you upload can carry its own details.",
  },
  {
    tab: "catalog",
    title: "My Catalog",
    body: "Every song you own in one place: masters, artwork, lyrics and the splits you have agreed.",
    lockedFrom: "plus",
    outcome: "My Catalog is where each song's details are checked and fixed.",
  },
  {
    tab: "health",
    title: "Royalties and Registrations",
    body: "See what is missing before a song is distributed, and get it registered with the right society.",
  },
  {
    tab: "journal",
    title: "CTA Studio",
    body: "Your Songwriter's Journal, the producer's Beat Hub and your deals, with a piano and a demo room. An unlicensed idea stays a draft here; licensing a beat is what lets you export.",
  },
  {
    tab: "protect",
    title: "AI Protection Hub",
    body: "Keep timestamped proof of your creative process, so you can show a song is yours and a human wrote it.",
  },
  {
    tab: "splits",
    title: "Split Sheets",
    body: "Lock the writers' shares before a song leaves the studio. Signing a sheet you are sent is free, and a sheet never lands on its own.",
  },
  {
    tab: "learn",
    title: "Contracts & Blueprints",
    body: "Contract templates, legal blueprints and cheat sheets for the business side of your music.",
  },
  {
    tab: "pdf",
    title: "PDF Fill & Sign",
    body: "Fill a PDF, sign it in the brand's signature hand and download it, ready to send.",
    lockedFrom: "management",
    outcome: "PDF Fill & Sign is included in Catalog Management.",
  },
  {
    tab: "support",
    title: "Support",
    body: "Write to the team here, and read the answers to your tickets in one thread.",
  },
];

const find = (tab: string): TourStop => {
  const stop = QUICK_TOUR.find((s) => s.tab === tab);
  if (!stop) throw new Error(`No tour stop for ${tab}`);
  return stop;
};

/**
 * The full tour: four chapters of two or three stops, each keeping the nav order. Chapter 1 shows what the plan opens,
 * chapter 2 walks one song from a beat in the studio to its proof, chapter 3 turns that work into paperwork, and chapter
 * 4 is the way to reach the team, then the split sheet that locks the writers down.
 */
export const FULL_TOUR: TourChapter[] = [
  {
    title: "What your plan opens",
    stops: [find("embed"), find("catalog"), find("health")],
  },
  {
    title: "A beat, a studio, a song",
    stops: [find("journal"), find("protect")],
  },
  {
    title: "Paperwork from that song",
    stops: [find("learn"), find("pdf")],
  },
  {
    title: "Help, and locking the splits",
    stops: [find("support"), find("splits")],
  },
];

/** A stop as this member will meet it: locked tabs become a preview, and the plan that unlocks it is named. */
export type PlannedStop = {
  tab: string;
  title: string;
  body: string;
  locked: boolean;
  /** "Included in Catalog Management", or undefined on a tab the member can open. */
  includedIn?: string | undefined;
  precondition: "included" | "when-written" | "when-sent";
  anchor?: TourAnchor | undefined;
  links?: string[] | undefined;
  counter: string;
};

function preconditionOf(stop: TourStop): PlannedStop["precondition"] {
  if (stop.tab === "splits") return "when-sent";
  // A beat's public page and its share link: the step only exists once someone published a beat.
  if (stop.tab === "journal") return "when-written";
  return "included";
}

function plan(stop: TourStop, counter: string, tier: Tier): PlannedStop {
  const locked = !!stop.lockedFrom && !hasTier(tier, stop.lockedFrom);
  return {
    tab: stop.tab,
    title: stop.title,
    body: locked ? stop.outcome ?? stop.body : stop.body,
    locked,
    ...(locked && stop.lockedFrom ? { includedIn: `Included in ${TIER_LABEL[stop.lockedFrom]}` } : {}),
    precondition: preconditionOf(stop),
    ...(stop.anchor ? { anchor: stop.anchor } : {}),
    ...(stop.links ? { links: stop.links } : {}),
    counter,
  };
}

/** Quick stops, ready to show in order. `counter` reads "Step 2 of 9". */
export function quickStops(tier: Tier): PlannedStop[] {
  return QUICK_TOUR.map((s, i) =>
    plan(s, `Step ${i + 1} of ${QUICK_TOUR.length}`, tier),
  );
}

/** Full stops, chapter by chapter. `counter` reads "Chapter 2 of 3 · Step 1 of 4". */
export function fullChapters(tier: Tier): { title: string; stops: PlannedStop[] }[] {
  return FULL_TOUR.map((chapter, c) => ({
    title: chapter.title,
    stops: chapter.stops.map((s, i) =>
      plan(s, `Chapter ${c + 1} of ${FULL_TOUR.length} · Step ${i + 1} of ${chapter.stops.length}`, tier),
    ),
  }));
}

/** First paint before the account's stored answer has loaded: nothing is shown, nothing is marked. */
export type TourMemory = {
  mode: TourMode | null;
  completedAt: string | null;
  dismissedAt: string | null;
};

const stamp = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const mode = (v: unknown): TourMode | null => (v === "quick" || v === "full" ? v : null);

/**
 * What the account has saved about the tour, read defensively: an odd value reads as never started, and a missing
 * field reads as empty. A `null` saved over an answer means "not answered" (founder, 2026-12-10: `updateUser` keeps a
 * null instead of dropping the key, so a replay left `workspace_tour_mode: null` behind and nothing broke).
 */
export function readTourMemory(meta: Record<string, unknown> | undefined | null): TourMemory {
  return {
    mode: mode(meta?.[TOUR_META.mode]),
    completedAt: stamp(meta?.[TOUR_META.completed]),
    dismissedAt: stamp(meta?.[TOUR_META.dismissed]),
  };
}

/** Every field to write when the launcher or the tour is answered. A cleared answer is written as "", never null. */
export function tourFields(w: {
  mode?: TourMode | null;
  completedAt?: string | null;
  dismissedAt?: string | null;
}): Record<string, string> {
  const fields: Record<string, string> = {};
  if (w.mode !== undefined) fields[TOUR_META.mode] = w.mode ?? "";
  if (w.completedAt !== undefined) fields[TOUR_META.completed] = w.completedAt ?? "";
  if (w.dismissedAt !== undefined) fields[TOUR_META.dismissed] = w.dismissedAt ?? "";
  return fields;
}

/**
 * Does the launcher still need to open? Only on a member who has never finished it and never skipped it. The skip
 * counts, so "Skip for now" is answered once: the tour then lives in Help and the top bar, and never opens by itself.
 */
export function tourWanted(memory: TourMemory): boolean {
  return !memory.completedAt && !memory.dismissedAt;
}
