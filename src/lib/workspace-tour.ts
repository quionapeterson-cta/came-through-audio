/**
 * The first-time workspace tour (founder, 2026-12-10).
 *
 * Two modes: a quick tour that points at each of the nine tabs in nav order without moving the page, and a detailed
 * full tour that walks the tabs in four chapters and says how the work connects. There is a third, wordless mode
 * ("here") that only aims a stop at one part of a tab the member is already on; it backs the Help Desk's guides.
 * The rules live here, apart from the screen, so they can be checked without a browser.
 *
 * The tour never touches a write. A full tour opens a tab, which is navigation only; no tour step clicks a button on
 * the page, starts a recording or opens a checkout. A tab the member's plan has not unlocked is previewed where it
 * stands: its nav entry is spotlighted with a note, and the page never opens. A stop with a box opens the form section
 * it names, because a closing <details> would hide the words the stop points at.
 */
import { hasTier, TIER_LABEL, type Tier } from "./plans";

export type TourMode = "quick" | "full";
/** The modes that walk a plan: "here" is a single stop on the tab the member is on. */
export type TourRun = TourMode | "here";

/** Where a tour's memory lives beside the account: three fields in the member's own user_metadata. */
export const TOUR_META = {
  mode: "workspace_tour_mode",
  completed: "workspace_tour_completed_at",
  dismissed: "workspace_tour_dismissed_at",
} as const;

/** One field on a tab's page that a stop can point at, and how long to wait for it before the stop gives up. */
export type TourAnchor = { id: string; settleMs: number };

/**
 * A part of the page to read: the tour scrolls it into view, keeps it undimmed and rings it. `id` is the element;
 * `open` is a `<details>` that the tour opens first, so the words are on the screen. The ids of the song form's
 * sections come from `sectionId` in MetadataUploader.
 */
export type TourBox = { id: string; open?: string };

/** One useful thing the tour says under a stop: what to do, and what it gives the member. */
export type TourDetail = { label: string; text: string };

export type TourStop = {
  id: string;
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
  /** A part of the page to read: scrolled into view, undimmed and ringed. */
  box?: TourBox;
  /** Nav entries to name inside this stop's sentence, because the link between them is the point. */
  links?: string[];
  /** How to use the tab, in short points. The full tour shows them; the quick tour does not. */
  details?: TourDetail[];
};

export type TourChapter = { title: string; intro: string; stops: TourStop[] };

const stop = (s: TourStop): TourStop => s;

/** The quick tour: one stop per tab, in the order the nav row shows them. */
export const QUICK_TOUR: TourStop[] = [
  stop({
    id: "embed",
    tab: "embed",
    title: "Embed Metadata",
    body: "Write your credits, codes, lyrics and artwork inside the master file itself, so they travel with it.",
    lockedFrom: "plus",
    outcome: "Since Catalog Plus, every song you upload can carry tracking blocks and legal credits inside the file.",
  }),
  stop({
    id: "catalog",
    tab: "catalog",
    title: "My Catalog",
    body: "Every song you own in one place: masters, artwork, lyrics and the splits you have agreed.",
    lockedFrom: "plus",
    outcome: "My Catalog is where each song's details are checked and fixed.",
  }),
  stop({
    id: "health",
    tab: "health",
    title: "Royalties and Registrations",
    body: "See what is missing before a song is distributed, and get it registered with the right society.",
  }),
  stop({
    id: "journal",
    tab: "journal",
    title: "CTA Studio",
    body: "Your Songwriter's Journal, the producer's Beat Hub and your deals, with a piano and a demo room. An unlicensed idea stays a draft here; licensing a beat is what lets you export.",
  }),
  stop({
    id: "protect",
    tab: "protect",
    title: "AI Protection Hub",
    body: "Keep timestamped proof of your creative process, so you can show a song is yours and a human wrote it.",
  }),
  stop({
    id: "splits",
    tab: "splits",
    title: "Split Sheets",
    body: "Lock the writers' shares before a song leaves the studio, and sign a sheet you are sent for free. You make a sheet, or a writer sends you one, so none appears in your account on its own.",
  }),
  stop({
    id: "learn",
    tab: "learn",
    title: "Contracts & Blueprints",
    body: "Contract templates, legal blueprints and cheat sheets for the business side of your music.",
  }),
  stop({
    id: "pdf",
    tab: "pdf",
    title: "PDF Fill & Sign",
    body: "Fill a PDF, sign it in the brand's signature hand and download it, ready to send.",
    lockedFrom: "management",
    outcome: "PDF Fill & Sign is included in Catalog Management.",
  }),
  stop({
    id: "support",
    tab: "support",
    title: "Support",
    body: "Write to the team here, and read the answers to your tickets in one thread.",
  }),
];

const find = (tab: string): TourStop => {
  const s = QUICK_TOUR.find((q) => q.tab === tab);
  if (!s) throw new Error(`No tour stop for ${tab}`);
  return s;
};

/**
 * The full tour's stops. Each one says what the tab is for and how to use it. Stops with a `box` open a form section
 * and ring it, so the member reads the real fields on the page.
 */
const FULL_STOP: TourStop = {
  ...find("embed"),
  body: "This is where a song's details are written into the master file itself: credits, song codes, lyrics and the cover. A DJ, a radio station or a streaming service that reads the file finds every name already in it.",
  box: { id: "song-section-song-info", open: "song-section-song-info" },
  details: [
    {
      label: "Your details fill themselves in",
      text: "Title, artist and the rest of your defaults arrive filled, because Embed Defaults are saved in Profile → Edit profile. Change them once there and every new song starts that way.",
    },
    {
      label: "Add the master",
      text: "Drop the mix in at the top. The tour does not touch it; you add the file when you are ready, and nothing is saved until you do.",
    },
    {
      label: "Check each section",
      text: "The sections fold open: song info, release, writers, rights and the rest. A tick on a folded section means it is complete; a warning marks what still needs you.",
    },
    {
      label: "What it gives you",
      text: "The file then carries its own paper trail. SoundExchange, registries and collaborators can read it without asking you for a spreadsheet.",
    },
  ],
};

const CATALOG_STOP: TourStop = {
  ...find("catalog"),
  body: "My Catalog is the record of every song you own: the master, the artwork, the lyrics and the splits. Embed Metadata writes details into a file; My Catalog keeps the same details about every song in one place.",
  box: { id: "song-section-identifiers", open: "song-section-identifiers" },
  details: [
    {
      label: "Your songs",
      text: "Each song you save gets its own card here, from whichever door you add it. Open the card to read or change its details, and the list stays short as you fold songs away.",
    },
    {
      label: "Add a song",
      text: "Add the audio and the catalog builds an entry for it: the same fields as Embed Metadata, kept with your account instead of inside the file.",
    },
    {
      label: "Catalog Defaults",
      text: "Defaults you save in Profile → Edit profile → Catalog Defaults fill each new entry, so you type a label name or a copyright line once, not once per song.",
    },
    {
      label: "Fix what is missing",
      text: "The entries show what still needs you. Open one and fill the gap; Royalties and Registrations reads the same entry, so a fix here counts there too.",
    },
    {
      label: "Where it goes next",
      text: "From an entry you can open a split sheet, ask for AI protection or run a health check. The tour names each of those tables in the chapters ahead.",
    },
  ],
};

const HEALTH_STOP: TourStop = {
  ...find("health"),
  body: "Royalties and Registrations is the check before a song leaves you. It reads an entry from My Catalog and says what a distributor, a society or a payment office will ask for.",
  details: [
    {
      label: "Run the check",
      text: "Pick a song and run the check. You get a short list of what is missing and why each item matters.",
    },
    {
      label: "Fix from here",
      text: "Each gap has a button back to the field in My Catalog, so you fix it where it lives and the check updates.",
    },
    {
      label: "Register",
      text: "When the details are clean, the tab helps you register the song with the right society and start a royalty account request.",
    },
    {
      label: "Before release",
      text: "A song that is not out yet gets a release checklist instead: what to have ready before the release day.",
    },
  ],
};

const JOURNAL_STOP: TourStop = {
  ...find("journal"),
  body: "CTA Studio is one house with three rooms: the Songwriter's Journal, the Beat Hub and your deals. Write an idea, try a beat, and keep every version under one song.",
  details: [
    {
      label: "Pick a Beat",
      text: "Choose a beat from the store and press Record on it. The beat locks as the reference lane, and your voice records on the lane under it.",
    },
    {
      label: "The Songwriter's Journal",
      text: "Write lyrics, notes and takes. Every entry is dated, so the order of the work is on the record.",
    },
    {
      label: "The Beat Hub",
      text: "Browse and license beats. A licensed beat can be exported with your song; an idea on an unlicensed beat stays a draft until you license it.",
    },
    {
      label: "The piano and demo room",
      text: "Record a quick demo or play a part on the piano. The demo stays with the song, so the words and the melody travel together.",
    },
    {
      label: "Into the catalog",
      text: "When a song is ready, its words and credits go to Embed Metadata and My Catalog, so you type them once.",
    },
  ],
};

const PROTECT_STOP: TourStop = {
  ...find("protect"),
  body: "AI Protection Hub keeps proof of the work: when you wrote it, who worked on it, and that a person, not a machine, made it.",
  details: [
    {
      label: "Timestamp the work",
      text: "Add the song or the idea and the hub records the date and time and keeps them with you.",
    },
    {
      label: "Protect a song from the catalog",
      text: "A song in My Catalog can be sent here in one click, so the proof and the catalog entry name the same song.",
    },
    {
      label: "Show it when asked",
      text: "If a platform or a label asks, open the record and share the proof of the process.",
    },
  ],
};

const LEARN_STOP: TourStop = {
  ...find("learn"),
  body: "Contracts & Blueprints holds the paperwork for the business side of music: contract templates, legal blueprints and plain cheat sheets.",
  details: [
    {
      label: "Find the right paper",
      text: "Sort by the deal you are doing, from a producer agreement to a license, and open the one that fits.",
    },
    {
      label: "Fill it",
      text: "A template opens with the blanks you fill, using the details you already saved.",
    },
    {
      label: "Sign it",
      text: "Fill the paper as a PDF and sign it as the brand does, in the signature hand.",
    },
    {
      label: "Keep it",
      text: "Download the signed paper and keep it with the song's split sheet.",
    },
  ],
};

const PDF_STOP: TourStop = {
  ...find("pdf"),
  body: "PDF Fill & Sign fills any PDF you already have, whatever produced it, and adds the brand's signature.",
  details: [
    {
      label: "Add the PDF",
      text: "Drop the file in. It stays on your device until you choose to download the signed copy.",
    },
    {
      label: "Fill the blanks",
      text: "Type into the form, and the values stay where you put them.",
    },
    {
      label: "Sign and download",
      text: "Place the brand's signature and download the finished file, ready to send.",
    },
  ],
};

const SPLITS_STOP: TourStop = {
  ...find("splits"),
  body: "Split Sheets sets the writers' shares before a song leaves the studio, so every writer agrees on the numbers in one place.",
  details: [
    {
      label: "Start from a song",
      text: "Open the sheet from a catalog entry and the writers you already named arrive with their parts.",
    },
    {
      label: "Set the shares",
      text: "Give each writer their percent. The sheet shows when the shares add up to 100.",
    },
    {
      label: "Send and sign",
      text: "Send the sheet to each writer. Signing a sheet they send you is free.",
    },
    {
      label: "You make the sheet",
      text: "A sheet is created by you, or sent to you by a writer. It never appears in your account on its own.",
    },
  ],
};

const SUPPORT_STOP: TourStop = {
  ...find("support"),
  body: "Support is the way to reach the team. Write here and the answers stay in one thread, on your account.",
  details: [
    {
      label: "Ask",
      text: "Write what you need, in your own words. A ticket opens for the team.",
    },
    {
      label: "Follow the thread",
      text: "Replies arrive in the same thread, so the whole story stays in one place.",
    },
    {
      label: "Help Desk",
      text: "The Help Desk answers questions about plans, embedding, codes, registrations and splits without a ticket, and offers the tours again.",
    },
  ],
};

/**
 * The full tour: four chapters, each keeping the nav order where it can. Chapter 1 shows what the plan opens and how
 * to use Embed Metadata and My Catalog. Chapter 2 walks one song from the studio to its proof. Chapter 3 turns that
 * work into paperwork. Chapter 4 is the way to reach the team, then the split sheet that locks the writers down.
 */
export const FULL_TOUR: TourChapter[] = [
  {
    title: "What your plan opens",
    intro: "Start with the three tabs that carry a song from a file to a registration.",
    stops: [FULL_STOP, CATALOG_STOP, HEALTH_STOP],
  },
  {
    title: "A beat, a studio, a song",
    intro: "Where the idea becomes a song, and where you keep the proof of it.",
    stops: [JOURNAL_STOP, PROTECT_STOP],
  },
  {
    title: "Paperwork from that song",
    intro: "Contracts to read, and PDFs to fill and sign.",
    stops: [LEARN_STOP, PDF_STOP],
  },
  {
    title: "Help, and locking the splits",
    intro: "The way to reach the team, and the sheet that settles the writers' shares.",
    stops: [SUPPORT_STOP, SPLITS_STOP],
  },
];

/** One stop on the tab the member is already on. The Help Desk uses it to aim at a part of a guide's tab. */
export function hereStops(): TourStop[] {
  return FULL_TOUR.flatMap((c) => c.stops);
}

/** A stop as this member will meet it: locked tabs become a preview, and the plan that unlocks it is named. */
export type PlannedStop = {
  id: string;
  tab: string;
  title: string;
  body: string;
  locked: boolean;
  /** "Included in Catalog Management", or undefined on a tab the member can open. */
  includedIn?: string | undefined;
  precondition: "included" | "when-written" | "when-sent";
  anchor?: TourAnchor | undefined;
  box?: TourBox | undefined;
  links?: string[] | undefined;
  details: TourDetail[];
  counter: string;
};

function preconditionOf(s: TourStop): PlannedStop["precondition"] {
  if (s.tab === "splits") return "when-sent";
  // A beat's public page and its share link: the step only exists once someone published a beat.
  if (s.tab === "journal") return "when-written";
  return "included";
}

function plan(s: TourStop, counter: string, tier: Tier, details: boolean): PlannedStop {
  const locked = !!s.lockedFrom && !hasTier(tier, s.lockedFrom);
  return {
    id: s.id,
    tab: s.tab,
    title: s.title,
    body: locked ? s.outcome ?? s.body : s.body,
    locked,
    ...(locked && s.lockedFrom ? { includedIn: `Included in ${TIER_LABEL[s.lockedFrom]}` } : {}),
    precondition: preconditionOf(s),
    ...(s.anchor ? { anchor: s.anchor } : {}),
    ...(s.box ? { box: s.box } : {}),
    ...(s.links ? { links: s.links } : {}),
    details: details && !locked ? s.details ?? [] : [],
    counter,
  };
}

/** Quick stops, ready to show in order. `counter` reads "Step 2 of 9". */
export function quickStops(tier: Tier): PlannedStop[] {
  return QUICK_TOUR.map((s, i) => plan(s, `Step ${i + 1} of ${QUICK_TOUR.length}`, tier, false));
}

/** Full stops, chapter by chapter. `counter` reads "Chapter 2 of 4 · Step 1 of 4". */
export function fullChapters(tier: Tier): { title: string; intro: string; stops: PlannedStop[] }[] {
  return FULL_TOUR.map((chapter, c) => ({
    title: chapter.title,
    intro: chapter.intro,
    stops: chapter.stops.map((s, i) =>
      plan(
        s,
        `Chapter ${c + 1} of ${FULL_TOUR.length} · Step ${i + 1} of ${chapter.stops.length}`,
        tier,
        true,
      ),
    ),
  }));
}

/** The one stop a guide's "Show me" button aims at, on the tab it names. */
export function hereStop(tab: string, tier: Tier): PlannedStop | null {
  const s = hereStops().find((x) => x.tab === tab);
  return s ? { ...plan(s, "Just this part", tier, false), details: [] } : null;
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
