/**
 * Every badge in one list (PLAN-badges-roles-app.md). The profile shelf, unlock pop-ups, progress hints, the admin
 * switchboard and the server award check all read from here. What counts toward each `metric` lives in badge-rules.ts.
 * Voice (BRANDING.md §4): lead with "Came Through"; crowns only now and then; no gendered words or fixed names.
 */

import { hasTier, type Tier as PlanTier } from "@/lib/plans";

/**
 * Badges are awarded from Catalog Plus up (founder, 2026-12-09). A Free account may still wear a badge as its profile
 * picture, and it keeps every badge it earned on a paid plan; it just is not awarded a new one while it is Free.
 */
export const BADGE_MIN_TIER: PlanTier = "plus";

/** Is this tier awarded badges? Read by the server check and by the shelf that explains the rule. */
export const badgesAwarded = (tier: PlanTier | null | undefined) =>
  hasTier(tier ?? "free", BADGE_MIN_TIER);

export type Tier = "standard" | "instant" | "mega" | "ultimate";
export const TIER_LABEL: Record<Tier, string> = {
  standard: "",
  instant: "Instant Win",
  mega: "MEGA",
  ultimate: "Ultimate",
};
/** MEGA and Ultimate get the full celebration even when a user picks "Big moments only". */
export const isBigTier = (t: Tier) => t === "mega" || t === "ultimate";

export type CollectionId =
  | "core"
  | "health"
  | "ai"
  | "night"
  | "lyrics"
  | "splits"
  | "contracts"
  | "producer"
  | "live"
  | "hiphop"
  | "spiritual"
  | "founders";
/** `always`: locked badges show even before any progress. The rest appear once the user starts that kind of work. */
export const COLLECTIONS: { id: CollectionId; title: string; always?: boolean }[] = [
  { id: "core", title: "Came Through", always: true },
  { id: "lyrics", title: "Lyrics", always: true },
  { id: "splits", title: "Split Sheets", always: true },
  { id: "contracts", title: "Contracts & Blueprints", always: true },
  { id: "health", title: "Royalty Health" },
  { id: "ai", title: "AI Protection" },
  { id: "producer", title: "Producer" },
  { id: "live", title: "Live Musicians" },
  { id: "hiphop", title: "Hip-Hop/Rap" },
  { id: "spiritual", title: "Spiritual Hip-Hop" },
  { id: "night", title: "Night Shift" },
];

export type BadgeDef = {
  id: string;
  title: string;
  collection: CollectionId;
  tier: Tier;
  /** Plain-language milestone, shown on locked badges. */
  milestone: string;
  /** Short action that earns it ("Embed 5 lyrics"), on the next-badge card; the milestone and description show on hover. */
  action: string;
  description: string;
  /** Short unlock message; "{artist}" becomes the user's artist name. */
  popup: string;
  src: string;
  /** Count from badge-rules.ts; the badge unlocks when it reaches `goal`. */
  metric: string;
  goal: number;
  /**
   * Earned again every `every` more after the first time: Positive Vibes (goal 1, every 1) comes with each spiritual
   * track; Lyrical Legacy (goal 100, every 100) comes again at 200, 300…
   */
  every?: number;
  /**
   * A real ceiling on the count, for the rare badge the product genuinely caps ("3/5 seats"). A goal is not a limit
   * (founder, 2026-11-21): only a badge that declares one prints a fraction anywhere in the product.
   */
  limit?: number;
  /**
   * Plain language for a member who has never done the thing behind the badge (founder, 2026-11-21). It sits before
   * the action so a first-timer's preview explains itself instead of assuming they know the jargon.
   */
  intro?: string;
  /** Art the user picks from each time it's earned (Self-Produced lets producers choose a Beat Machine). */
  choices?: string[];
  /** Art isn't uploaded yet: the badge stays out of checks and shelves until this flag is removed. */
  artPending?: boolean;
  /** The picture lives only in the R2 bucket, uploaded by hand, so the repo keeps no fallback copy of it. */
  artInBucket?: boolean;
  /**
   * A founder's own badge (founder, 2026-11-28): only a super admin sees it on the shelf or can claim it, and it is
   * never awarded by a metric. The report phrases below are the only way in.
   */
  founderOnly?: boolean;
  /** What the badge itself says, in the words a founder may report to claim it (punctuation and case ignored). */
  report?: string[];
  /**
   * Every-time task badges (founder, 2026-10-25): after each 10 earnings the next badge's art in this list takes over
   * (11th–20th uses the first, and so on, then it cycles). The count and dates keep growing as ×N.
   */
  rotation?: string[];
  /**
   * `rotation` changes the art on every earning instead of after ten (founder, 2026-11-08): the badge's own `src` comes
   * first, then each rotation art in turn, and the cycle starts again.
   */
  alternate?: boolean;
  /** Pop-up for the 2nd time on: "{nth}" becomes "12th". The first earning uses `popup`. */
  repeatPopup?: string;
  /** Already celebrated elsewhere (Genesis is claimed in onboarding), so it lands on the shelf without a pop-up. */
  preSeen?: boolean;
};

/** Singular and plural names for each count, for hints like "3 more lyrics to Lyric Lover". */
export const METRIC_UNIT: Record<string, [string, string]> = {
  songs: ["song", "songs"],
  ready: ["Registration Ready song", "Registration Ready songs"],
  masters: ["stored master", "stored masters"],
  lyrics: ["lyric", "lyrics"],
  healthy: ["100% healthy song", "100% healthy songs"],
  protected: ["protected song", "protected songs"],
  timestamped: ["Bitcoin timestamped certificate", "Bitcoin timestamped certificates"],
  splitsSigned: ["fully signed split sheet", "fully signed split sheets"],
  contractsSigned: ["fully signed contract", "fully signed contracts"],
  deals: ["signed agreement", "signed agreements"],
  produced: ["produced song", "produced songs"],
  performerCredits: ["performer credit", "performer credits"],
  hiphop: ["hip-hop track", "hip-hop tracks"],
  spiritual: ["spiritual hip-hop track", "spiritual hip-hop tracks"],
  agencyExports: ["agency export", "agency exports"],
  masterDownloads: ["embedded master", "embedded masters"],
  artUploads: ["cover art upload", "cover art uploads"],
  blueprintsChecked: ["blueprint finished", "blueprints finished"],
  contractsSignedExecutive: [
    "management or rights deal signed",
    "management or rights deals signed",
  ],
  registrationSubmissions: ["registration submitted", "registrations submitted"],
  protectionTrophies: ["finished entry", "finished entries"],
  brandKits: ["brand kit", "brand kits"],
  seatKeys: ["key", "keys"],
  healthyReports: ["fully healthy report", "fully healthy reports"],
  matchedAscap: ["ASCAP match", "ASCAP matches"],
  matchedBmi: ["BMI match", "BMI matches"],
  matchedSesac: ["SESAC match", "SESAC matches"],
  matchedMlc: ["MLC match", "MLC matches"],
  matchedSoundExchange: ["SoundExchange match", "SoundExchange matches"],
  isrcMatched: ["ISRC match", "ISRC matches"],
  metadataClean: ["clean song", "clean songs"],
  perfectReports: ["100% report", "100% reports"],
  singleArt: ["single cover", "single covers"],
  epArt: ["EP cover", "EP covers"],
  albumArt: ["album cover", "album covers"],
  coverStarSteps: ["cover star step", "cover star steps"],
  bigAlbums: ["20-song album", "20-song albums"],
  hiResCovers: ["3000×3000 cover", "3000×3000 covers"],
  platinumPress: ["scheduled release", "scheduled releases"],
  hiResSingleArt: ["3000×3000 single cover", "3000×3000 single covers"],
  hiResAlbumArt: ["3000×3000 album cover", "3000×3000 album covers"],
  // The counts the badges read but the first list never named, so every badge's progress line says what it counts
  // instead of printing a bare number (BadgeSwitchboard) or falling back to "next step" (PrestigeBadgeCapsule).
  welcomed: ["profile", "profiles"],
  masterCrowns: ["master crown", "master crowns"],
  vocalSongs: ["song with a vocal credit", "songs with a vocal credit"],
  collaboratorSigned: ["collaborator signature", "collaborator signatures"],
  splitsCreated: ["split sheet", "split sheets"],
  signedSplits3: ["3-way signed split sheet", "3-way signed split sheets"],
  signedSplits4: ["4-way signed split sheet", "4-way signed split sheets"],
  signaturesReceived: ["signature", "signatures"],
  contractsDrafted: ["draft contract", "draft contracts"],
  contractsSent: ["contract out for signature", "contracts out for signature"],
  blueprintReads: ["blueprint read", "blueprint reads"],
  selfProduced: ["self-produced song", "self-produced songs"],
  chainOfTitle: ["sealed song", "sealed songs"],
  fullBandSongs: ["song with 3+ performers", "songs with 3+ performers"],
  readyReleases: ["Registration Ready release", "Registration Ready releases"],
  catalogComplete: ["complete catalog", "complete catalogs"],
  memberYears: ["year", "years"],
  fullEps: ["full EP", "full EPs"],
  fullAlbums: ["full album", "full albums"],
  healthCheckMonths: ["health check month", "health check months"],
  hiphopSigned: ["signed hip-hop song", "signed hip-hop songs"],
  hiphopReleases: ["Registration Ready hip-hop release", "Registration Ready hip-hop releases"],
  marathonNights: ["night with 5 songs", "nights with 5 songs"],
  midnightNights: ["late-night save", "late-night saves"],
  quietMornings: ["early-morning save", "early-morning saves"],
  "instrument:vocals": ["vocal credit", "vocal credits"],
  "instrument:steel_pan": ["steel pan credit", "steel pan credits"],
  "instrument:ukulele": ["ukulele credit", "ukulele credits"],
  "instrument:electric_guitar": ["electric guitar credit", "electric guitar credits"],
  "instrument:acoustic_guitar": ["guitar credit", "guitar credits"],
  "instrument:piano": ["piano credit", "piano credits"],
  "instrument:drums": ["drum credit", "drum credits"],
  "instrument:trumpet": ["trumpet credit", "trumpet credits"],
  "instrument:saxophone": ["saxophone credit", "saxophone credits"],
  "instrument:violin": ["violin credit", "violin credits"],
  "instrument:cello": ["cello credit", "cello credits"],
  "instrument:banjo": ["banjo credit", "banjo credits"],
  "instrument:clarinet": ["clarinet credit", "clarinet credits"],
  "instrument:trombone": ["trombone credit", "trombone credits"],
  "instrument:harp": ["harp credit", "harp credits"],
  "instrument:xylophone": ["xylophone credit", "xylophone credits"],
};

/** How many times a badge has been earned at this count: once at `goal`, then once per `every` beyond it. */
export function timesEarned(badge: Pick<BadgeDef, "goal" | "every">, count: number) {
  if (count < badge.goal) return 0;
  return badge.every
    ? 1 + Math.floor(count / badge.every) - Math.floor(badge.goal / badge.every)
    : 1;
}

/** The count at which a badge is next earned (its goal, or the next `every` step once it's held). */
export function nextGoal(badge: Pick<BadgeDef, "goal" | "every">, count: number) {
  if (count < badge.goal || !badge.every) return badge.goal;
  return (Math.floor(count / badge.every) + 1) * badge.every;
}

/**
 * The one place a badge's counter text is decided (founder, 2026-11-21). A fraction only for a badge that declares a
 * real `limit`: "5 of 10" on an ordinary milestone read as a cap on what the member may do, so every other badge says
 * nothing. Surfaces that used to print their own x/y call this instead.
 */
export function limitText(badge: Pick<BadgeDef, "limit">, count: number): string | undefined {
  return badge.limit ? `${Math.min(count, badge.limit)}/${badge.limit}` : undefined;
}

/**
 * Badges are organized by the workspace tab whose work earns them (founder, 2026-11-21), so the shelf reads like the
 * tabs members already work in. "account" holds the milestones no tab earns (joining, years, brand kits, seats).
 */
export type BadgeTab = "embed" | "catalog" | "health" | "protect" | "splits" | "learn" | "account";
export const BADGE_TABS: { id: BadgeTab; title: string; short: string }[] = [
  { id: "embed", title: "Embed Metadata", short: "Embed" },
  { id: "catalog", title: "My Catalog", short: "Catalog" },
  { id: "health", title: "Royalties and Registrations", short: "Royalties" },
  { id: "protect", title: "AI Protection Hub", short: "AI Protection" },
  { id: "splits", title: "Split Sheets", short: "Splits" },
  { id: "learn", title: "Contracts & Blueprints", short: "Contracts" },
  { id: "account", title: "Your account", short: "Account" },
];

/**
 * Every badge and the workspace tab whose work earns it (founder, 2026-11-21). The mapping is spelled out by id,
 * never inferred, so a new badge has to be placed on purpose: an id missing here is a bug, not an account badge,
 * and `badges.test.ts` names it. "account" holds the milestones no tab earns.
 */
export const BADGE_TAB: Record<string, BadgeTab | undefined> = {
  genesis: "account",
  first_note: "catalog",
  master_crowned: "embed",
  mic_check: "embed",
  embedded: "embed",
  cover_single: "catalog",
  cover_ep: "catalog",
  cover_album: "catalog",
  cover_star: "catalog",
  cover_star_20: "catalog",
  album_cover_star: "catalog",
  album_cover_star_platinum: "catalog",
  diamond_drop: "catalog",
  gold_standard: "catalog",
  platinum_press: "catalog",
  came_strong: "catalog",
  came_double: "catalog",
  key_holder: "learn",
  time_witness: "protect",
  ai_slayer: "protect",
  shield_up: "protect",
  sound_sealed: "protect",
  key_keeper: "protect",
  paper_ready: "health",
  registration_submitted: "health",
  checkup_champ: "health",
  chain_of_title: "learn",
  full_band: "embed",
  vault: "catalog",
  full_release: "catalog",
  deal_maker: "learn",
  catalog_complete: "catalog",
  double_protection: "catalog",
  brand_kit_bought: "account",
  seat_keys: "account",
  health_report_matched: "health",
  ascap_matched: "health",
  bmi_matched: "health",
  sesac_matched: "health",
  mlc_matched: "health",
  soundexchange_matched: "health",
  isrc_matched: "health",
  metadata_clean: "health",
  health_perfect: "health",
  unbreakable: "account",
  unbreakable_2: "account",
  unbreakable_3: "account",
  unbreakable_4: "account",
  unbreakable_5: "account",
  full_ep: "catalog",
  full_album: "catalog",
  first_lyric_entry: "embed",
  lyric_locked_gold: "embed",
  word_weaver: "embed",
  lyrical_genius: "embed",
  lyric_lover: "embed",
  hook_keeper: "embed",
  brain_to_diamond: "embed",
  verse_vault: "embed",
  lyrical_legacy: "embed",
  fist_bump_deal: "splits",
  sealed: "splits",
  three_way_collab: "splits",
  studio_circle: "splits",
  piggy_bank_split: "splits",
  hands_in: "splits",
  payout_explosion: "splits",
  written_in_the_stars: "splits",
  high_five: "splits",
  blueprint: "learn",
  fine_print: "learn",
  cross_your_ts: "learn",
  blueprints_checked: "learn",
  contract_signed: "learn",
  executive_contract: "learn",
  secure_structure: "learn",
  terms_architected: "learn",
  crossin_your_ts: "learn",
  dottin_your_is: "learn",
  executive_blueprint: "learn",
  executive_suite: "learn",
  executive_legacy: "learn",
  cobalt_beat_machine: "embed",
  platinum_beat_machine: "embed",
  platinum_cobalt_beat_machine: "embed",
  gold_beat_machine: "embed",
  gold_crusted_beat_machine: "embed",
  full_gold_beat_machine: "embed",
  self_produced: "embed",
  live_vocals_1: "embed",
  live_steel_pan_1: "embed",
  live_steel_pan_10: "embed",
  live_steel_pan_25: "embed",
  live_ukulele_1: "embed",
  live_ukulele_10: "embed",
  live_ukulele_25: "embed",
  live_electric_guitar_1: "embed",
  live_acoustic_guitar_1: "embed",
  live_piano_1: "embed",
  live_piano_10: "embed",
  live_piano_25: "embed",
  live_drums_1: "embed",
  live_trumpet_1: "embed",
  live_saxophone_1: "embed",
  live_violin_1: "embed",
  live_cello_1: "embed",
  live_cello_25: "embed",
  live_banjo_1: "embed",
  live_banjo_10: "embed",
  live_banjo_25: "embed",
  live_clarinet_1: "embed",
  live_clarinet_10: "embed",
  live_clarinet_25: "embed",
  live_trombone_1: "embed",
  live_trombone_10: "embed",
  live_trombone_25: "embed",
  live_harp_1: "embed",
  live_harp_25: "embed",
  live_xylophone_1: "embed",
  live_xylophone_10: "embed",
  live_xylophone_25: "embed",
  session_hero: "embed",
  live_legend: "embed",
  cobalt_boombox: "catalog",
  studio_headphones: "catalog",
  vintage_mic: "catalog",
  cobalt_grillz_mic: "catalog",
  platinum_ice_mic: "catalog",
  gold_filigree_mic: "catalog",
  cta_chain: "catalog",
  dripping_ice_boombox: "catalog",
  iced_dollar: "catalog",
  diamond_vinyl: "catalog",
  cobalt_wings: "catalog",
  faith_flow: "catalog",
  positive_vibes: "catalog",
  authentic: "catalog",
  encourager: "catalog",
  self_love: "catalog",
  golden_halo: "catalog",
  gold_wings: "catalog",
  god_led: "catalog",
  marathon: "catalog",
  midnight_oil: "catalog",
  in_the_quiet: "catalog",
};

/** The tab whose work earns a badge. There is no default: an unlisted badge fails loudly instead of landing on "account". */
export function badgeTab(badge: BadgeDef): BadgeTab {
  // A founder badge is not a member badge, so it has no id in BADGE_TAB; it sits with the account shelf instead. Keeping
  // it out of BADGE_TAB is what keeps `badges.test.ts` honest about the member badges (founder, 2026-11-28).
  if (badge.founderOnly) return "account";
  const tab = BADGE_TAB[badge.id];
  if (!tab) throw new Error(`Badge "${badge.id}" is not mapped to a workspace tab.`);
  return tab;
}
export const tabTitle = (tab: BadgeTab) =>
  BADGE_TABS.find((t) => t.id === tab)?.title ?? "Came Through Audio";

/** The tab's name where a line has no room for the full one (the capsule's own tag), never a clipped title. */
export const tabShort = (tab: BadgeTab) =>
  BADGE_TABS.find((t) => t.id === tab)?.short ?? "Came Through";

/** The tab's own badges, in the order they are defined. */
export const badgesInTab = (tab: BadgeTab) => BADGES.filter((b) => badgeTab(b) === tab);

const I = "/icons";
const S = `${I}/serious`,
  P = `${I}/playful`;
/** The album-art set (founder, 2026-11-09). Repo and bucket both keep it; the folder name is literal. */
const A = `${P}/album art badges`;
/** The Royalty Health set (founder, 2026-11-29). The folder name is literal, spaces and all. */
const H = `${S}/royalty health badges`;

const CORE: BadgeDef[] = [
  {
    id: "genesis",
    title: "Genesis Crown",
    collection: "core",
    tier: "instant",
    milestone: "Set up your profile",
    action: "Set up your profile",
    metric: "welcomed",
    goal: 1,
    preSeen: true,
    src: `${S}/came_genesis_gold.png`,
    description:
      "Every empire starts with a name on the door. You set up your profile and claimed your spot. From here on, everything you build has your name on it.",
    popup: "You came through! Your profile is live and your story starts now.",
  },
  {
    id: "first_note",
    title: "First Note",
    collection: "core",
    tier: "instant",
    milestone: "Save your first song to your catalog",
    action: "Catalog your first song",
    metric: "songs",
    goal: 1,
    src: `${P}/bedazzled_note.png`,
    description:
      "One song, filed and safe. Most artists never write down what they own. You just did. Your first stop before distribution, handled.",
    popup: "First note logged! Your catalog is officially open.",
  },
  {
    id: "master_crowned",
    title: "Master Crowned",
    collection: "core",
    tier: "instant",
    milestone: "Embed and download your first master, then every full album of WAV masters",
    action: "Embed your first master",
    metric: "masterCrowns",
    goal: 1,
    every: 1,
    src: `${S}/master_crowned.png`,
    description:
      "Your credits now travel inside the file. Wherever this master goes, your name goes with it. That's how you get found and get paid. Every full album of WAV masters in your catalog crowns you again.",
    popup: "You Came Through! Your credits ride with every play.",
  },
  {
    id: "mic_check",
    title: "Mic Check",
    collection: "core",
    tier: "standard",
    milestone: "Credit a vocalist on a song",
    action: "Credit a vocalist",
    metric: "vocalSongs",
    goal: 1,
    src: `${P}/bedazzled_mic.png`,
    description:
      "The voice got its credit. Naming who sang it means nobody gets left out of the story or the royalties.",
    popup: "Mic check! Every voice on this record is on the record.",
  },
  {
    id: "embedded",
    title: "Embedded",
    collection: "core",
    tier: "instant",
    milestone: "Every master you embed",
    action: "Embed a master",
    metric: "masterDownloads",
    goal: 1,
    every: 1,
    src: `${P}/song_embedded_512x512.webp`,
    rotation: ["first_note", "embedded_vinyl", "embedded_band"],
    description:
      "Your credits are inside the file now. Wherever this master goes, your name and your codes go with it. Every master you embed earns this again.",
    popup: "You Came Through! Your first master is embedded.",
    repeatPopup: "You Came Through: your {nth} embedded master.",
  },
  // Cover art earns by release kind (founder, 2026-11-09). A single alternates platinum and gold; an EP has its own
  // picture; an album runs through three (platinum, then the two dropped-cover pictures) and starts again. The
  // milestones above them are their own badges, so a heavy cover-art catalog collects the pair, not one badge ×40.
  {
    id: "cover_single",
    title: "Single Cover",
    collection: "core",
    tier: "instant",
    milestone: "Every single's cover art you add",
    action: "Add a single's cover art",
    metric: "singleArt",
    goal: 1,
    every: 1,
    alternate: true,
    src: `${A}/platinum_single_512px.webp`,
    rotation: [`${A}/gold_single_512px.webp`],
    description:
      "Your single's cover art is saved with the song, ready for every release and share card. Every single cover you add earns this again, alternating platinum and gold.",
    popup: "Cover story! Your first single cover is saved.",
    repeatPopup: "Cover story! Your {nth} single cover is saved.",
  },
  {
    id: "cover_ep",
    title: "EP Cover",
    collection: "core",
    tier: "instant",
    milestone: "Every EP's cover art you add",
    action: "Add an EP's cover art",
    metric: "epArt",
    goal: 1,
    every: 1,
    src: `${A}/gold_ep_512px.webp`,
    description:
      "The EP's cover art is saved with its songs. Every EP cover you add earns this again.",
    popup: "Cover story! Your first EP cover is saved.",
    repeatPopup: "Cover story! Your {nth} EP cover is saved.",
  },
  {
    id: "cover_album",
    title: "Album Cover",
    collection: "core",
    tier: "instant",
    milestone: "Every album's cover art you add",
    action: "Add an album's cover art",
    metric: "albumArt",
    goal: 1,
    every: 1,
    alternate: true,
    src: `${A}/platinum_album_512px.webp`,
    rotation: [
      `${A}/album_cover_dropped_platinum_512px.webp`,
      `${A}/album_cover_dropped_gold_512px.webp`,
    ],
    description:
      "Your album's cover art is saved with the songs. Every album cover you add earns this again, and the picture turns over as you go.",
    popup: "Cover story! Your first album cover is saved.",
    repeatPopup: "Cover story! Your {nth} album cover is saved.",
  },
  {
    id: "cover_star",
    title: "Cover Star",
    collection: "core",
    tier: "standard",
    milestone: "Every 12 single covers, and every 3 EP covers",
    action: "Keep adding cover art",
    metric: "coverStarSteps",
    goal: 1,
    every: 1,
    src: `${A}/CTA_cover_star_platinum_1_512.webp`,
    description:
      "Twelve singles or three EPs of cover art, finished and on file. Every 12 single covers and every 3 EP covers earns this again.",
    popup: "Cover star! Your cover art is stacking up.",
    repeatPopup: "Cover star again: your {nth} round of cover art.",
  },
  {
    id: "cover_star_20",
    title: "Platinum Singles",
    collection: "core",
    tier: "mega",
    milestone: "Every 20 single covers at 3000×3000 px",
    action: "Add 20 single covers at 3000×3000",
    metric: "hiResSingleArt",
    goal: 20,
    every: 20,
    src: `${A}/CTA_cover_star_platinum_2_512.webp`,
    description:
      "Twenty single covers at 3000×3000, the size the stores ask for. Every 20 at that size earns this again.",
    popup: "Platinum singles! 20 covers at 3000×3000.",
    repeatPopup: "Platinum singles! {nth} time, 20 more hi-res covers.",
  },
  {
    id: "album_cover_star",
    title: "Gold Cover Star",
    collection: "core",
    tier: "mega",
    milestone: "Every 4 album covers at 3000×3000 px",
    action: "Add 4 album covers at 3000×3000",
    metric: "hiResAlbumArt",
    goal: 4,
    every: 4,
    src: `${A}/CTA_cover_star_gold_512.webp`,
    description:
      "Four albums with 3000×3000 covers on file. Every one of the four has to be at the size the stores ask for; every 4 earns this again.",
    popup: "Gold cover star! Four albums at 3000×3000.",
    repeatPopup: "Gold cover star! {nth} time, four more hi-res albums.",
  },
  {
    id: "album_cover_star_platinum",
    title: "Platinum Albums",
    collection: "core",
    tier: "mega",
    milestone: "Every 3 album covers at 3000×3000 px",
    action: "Add 3 album covers at 3000×3000",
    metric: "hiResAlbumArt",
    goal: 3,
    every: 3,
    src: `${A}/CTA_cover_star_platinum_2_512.webp`,
    description:
      "Three albums with 3000×3000 covers on file: print-ready art three times over. Every 3 at that size earns this again.",
    popup: "Platinum albums! Three hi-res album covers.",
    repeatPopup: "Platinum albums! {nth} time, three more hi-res albums.",
  },
  {
    id: "diamond_drop",
    title: "Diamond Drop",
    collection: "core",
    tier: "mega",
    milestone: "An album with 20 or more songs and its cover art",
    action: "Finish a 20-song album cover",
    metric: "bigAlbums",
    goal: 1,
    every: 1,
    src: `${A}/CTA_diamond_drop_512.webp`,
    description:
      "A twenty-song album with its cover art in place. That's a body of work, not a drop in the bucket.",
    popup: "Diamond Drop! A 20-song album with its cover art.",
    repeatPopup: "Diamond Drop! {nth} album this size.",
  },
  {
    id: "gold_standard",
    title: "Gold Standard",
    collection: "core",
    tier: "standard",
    milestone: "An EP or album whose cover is 3000×3000 px",
    action: "Add a 3000×3000 cover",
    metric: "hiResCovers",
    goal: 1,
    every: 1,
    src: `${A}/CTA_gold_standard_512.webp`,
    description:
      "A 3000×3000 cover on an EP or album: the size the stores ask for. Every EP or album at that size earns this again.",
    popup: "Gold standard! Your cover is 3000×3000.",
    repeatPopup: "Gold standard! {nth} release at 3000×3000.",
  },
  {
    id: "platinum_press",
    title: "Platinum Press",
    collection: "core",
    tier: "ultimate",
    milestone: "An album that was unreleased, now scheduled with a 3000×3000 cover",
    action: "Schedule a release that was unreleased",
    metric: "platinumPress",
    goal: 1,
    every: 1,
    src: `${A}/CTA_platinum_press_512.webp`,
    description:
      "It sat unreleased, then it got its 3000×3000 cover and a release date. That's the press run: finished, scheduled and ready.",
    popup: "Platinum Press! Your release is scheduled and finished.",
    repeatPopup: "Platinum Press! {nth} release ready for the press.",
  },
  {
    id: "came_strong",
    title: "Came Strong",
    collection: "core",
    tier: "standard",
    milestone: "Every song you get Registration Ready",
    action: "Ready a song to register",
    metric: "ready",
    goal: 1,
    every: 1,
    src: `${S}/came_strong_gold.png`,
    rotation: ["came_double", "full_band", "vault"],
    description:
      "Writers named, roles set, nothing missing. This song is ready to register and ready to collect. You came through for it.",
    popup: "You Came Through strong! Your first song is ready to register.",
    repeatPopup: "You Came Through strong: your {nth} song is ready to register.",
  },
  {
    id: "came_double",
    title: "Doubled Up",
    collection: "core",
    tier: "standard",
    milestone: "10 songs Registration Ready, then every 10 more",
    action: "Ready 10 songs to register",
    metric: "ready",
    goal: 10,
    every: 10,
    src: `${S}/came_double_trophy_gold.png`,
    description:
      "Ten songs with nothing missing. You came up and you came through: you're not hoping the money finds you, you're making sure it does.",
    popup: "Doubled up! 10 songs ready to collect.",
    repeatPopup: "Doubled up again: your {nth} batch of 10 ready songs.",
  },
  {
    id: "key_holder",
    title: "Key Holder",
    collection: "core",
    tier: "standard",
    milestone: "A collaborator signs one of your split sheets or contracts",
    action: "Get a collaborator to sign",
    metric: "collaboratorSigned",
    goal: 1,
    src: `${S}/award_certificate.png`,
    description:
      "You opened the door and someone shook on it. Good business is built with people you trust, and your first collaborator just signed.",
    popup: "Deal shook! Your first collaborator signed.",
  },
  {
    id: "time_witness",
    title: "Time Witness",
    collection: "ai",
    tier: "standard",
    milestone: "Every 10 songs protected in the AI Protection Hub",
    action: "Protect 10 songs",
    metric: "protected",
    // Ten songs first, then every 10 more (founder, 2026-11-21): the first earning waits with the rest, so the badge
    // never lands on a member's first protected song.
    goal: 10,
    every: 10,
    src: `${S}/time_witness.png`,
    rotation: ["shield_up", "sound_sealed", "key_keeper"],
    description:
      "Ten songs protected in the AI Protection Hub. AI Slayer comes with every certificate; Time Witness comes back every 10 protected songs.",
    popup: "Witnessed! 10 songs are protected in the hub.",
    repeatPopup: "Witnessed again: your {nth} batch of 10 protected songs.",
  },
  // Every completed AI Protection certificate (founder, 2026-11-06). Its art is in the bucket (founder, 2026-11-07) and the
  // repo keeps a 512px copy too (founder, 2026-11-07), so the tile still shows wherever the bucket isn't configured.
  {
    id: "ai_slayer",
    title: "AI Slayer",
    collection: "ai",
    tier: "standard",
    milestone: "Every AI Protection Certificate you complete",
    action: "Protect a song",
    metric: "protected",
    goal: 1,
    every: 1,
    intro:
      "Protecting a song saves a short proof of it — a screen recording of your session or a lyric draft — then fingerprints it and stamps the date on Bitcoin. Nobody can claim it's theirs later, and it needs no registration.",
    src: `${S}/ai_slayer.png`,
    description:
      "Certificate on file, and it's yours. Your proof travels with the song, and every certificate you complete earns this again.",
    popup: "AI slayer! Your certificate is on file.",
    repeatPopup: "AI slayer! Your {nth} protected song is on file.",
  },
  {
    id: "shield_up",
    title: "Shield Up",
    collection: "ai",
    tier: "standard",
    milestone: "10 songs protected in the AI Protection Hub, then every 5 more",
    // The line names the repeat step (founder, 2026-11-21): 5 songs is the usual gap once the first 10 are protected.
    action: "Protect 5 songs",
    metric: "protected",
    goal: 10,
    // Ten songs first, then every 5 more (founder, 2026-11-21): 10, 15, 20, 25 keep earning it, so the 10s still hold.
    every: 5,
    src: `${S}/award_shield.png`,
    description:
      "Ten songs guarded in the AI Protection Hub. You protect what you make before anyone else gets ideas.",
    popup: "Shield up! 10 songs protected.",
    repeatPopup: "Shield up! 5 more songs protected.",
  },
  // AI Protection set (PLAN-master-notes 3.7): serious art already in the repo, picked 2026-10-25.
  {
    id: "sound_sealed",
    title: "Sound Sealed",
    collection: "ai",
    tier: "instant",
    milestone: "Your first AI Protection Certificate with a Bitcoin timestamp",
    action: "Timestamp a song on Bitcoin",
    metric: "timestamped",
    goal: 1,
    src: `${S}/lyrical_genesis.png`,
    description:
      "Your sound, locked in time. Anyone can check the Bitcoin timestamp and see your files existed in this exact form on this date. Keep your originals safe.",
    popup: "Sound sealed! Your first song is timestamped on Bitcoin.",
  },
  {
    id: "key_keeper",
    title: "Key Keeper",
    collection: "ai",
    tier: "mega",
    milestone: "25 songs protected in the AI Protection Hub, then every 25 more",
    action: "Protect 25 songs",
    metric: "protected",
    goal: 25,
    every: 25,
    src: `${S}/key_holder.png`,
    description:
      "Twenty-five songs with a certificate on file. You hold the keys to your catalog, and the certificates to back it up.",
    popup: "Key Keeper! 25 songs protected.",
  },
  {
    id: "paper_ready",
    title: "Paper Ready",
    collection: "core",
    tier: "standard",
    milestone: "Download your first agency export, then one more for every 10 exports",
    action: "Download an agency export",
    metric: "agencyExports",
    goal: 1,
    every: 10,
    src: `${S}/award_folder.png`,
    description:
      "Your songs are packaged in the format the agencies want. This is the step that turns plays into payments.",
    popup: "Exported! Your songs are in the agencies' format.",
  },
  // Every song submitted for Expert Registration Assistance (founder, 2026-11-08). One earning per submission, and the
  // art swaps between the two pictures on each earning, so two submissions already look different on the shelf.
  {
    id: "registration_submitted",
    title: "Registration Runner",
    collection: "core",
    tier: "standard",
    milestone: "Every song you submit for registration assistance",
    action: "Submit a song for registration",
    metric: "registrationSubmissions",
    goal: 1,
    every: 1,
    alternate: true,
    src: `${P}/hip_hop/dripping_ice_boombox.png`,
    rotation: [`${P}/hip_hop/cta_chain_medallion.png`],
    description:
      "Your song went to the agencies with every writer, share and code already checked. Each one you submit earns this again, and the art changes with it.",
    popup: "Submitted! Your registration is on its way.",
    repeatPopup: "Submitted! Your {nth} registration is on its way.",
  },
  {
    id: "checkup_champ",
    title: "Checkup Champ",
    collection: "core",
    tier: "standard",
    milestone: "Run a Royalty Health Check, once each month",
    action: "Run a monthly Health Check",
    metric: "healthCheckMonths",
    goal: 1,
    every: 1,
    src: `${P}/checkup_champ.webp`,
    description:
      "You unlocked where your money is instead of guessing. Every fix you make from here is money you were missing. Check in every month to earn it again.",
    popup: "Checkup done! Now you know where your money is.",
  },
  {
    id: "chain_of_title",
    title: "Chain of Title",
    collection: "core",
    tier: "standard",
    milestone:
      "Every song with writers complete, splits at 100%, a fully signed split sheet and a timestamp",
    action: "Seal a song's paperwork",
    metric: "chainOfTitle",
    goal: 1,
    every: 1,
    src: `${S}/came_chain_gold.png`,
    description:
      "Every link is in place. Who wrote it, who owns what, signed and dated. This is what a bulletproof song looks like.",
    popup: "Unbreakable chain! This song's paperwork is airtight.",
  },
  {
    id: "full_band",
    title: "Full Band",
    collection: "core",
    tier: "standard",
    milestone: "Every song crediting 3 or more performers",
    action: "Credit 3+ performers",
    metric: "fullBandSongs",
    goal: 1,
    every: 1,
    src: `${P}/bedazzled_band.png`,
    description:
      "Everybody on the stage got their name on the record. Credit where it's due is how musicians keep getting called back.",
    popup: "Full band! Every player got their credit.",
  },
  {
    id: "vault",
    title: "The Vault",
    collection: "core",
    tier: "standard",
    milestone: "25 masters stored in your catalog, then every 25 more",
    action: "Store 25 masters",
    metric: "masters",
    goal: 25,
    every: 25,
    src: `${P}/vault.png`,
    description:
      "Twenty-five masters, locked and organized in one place. No more digging through old drives and inboxes.",
    popup: "Vault sealed! 25 masters safe and sound.",
  },
  {
    id: "full_release",
    title: "Full Release",
    collection: "core",
    tier: "standard",
    milestone: "Every EP or album (3+ tracks) with every track Registration Ready",
    action: "Ready a full EP or album",
    metric: "readyReleases",
    goal: 1,
    every: 1,
    src: `${P}/bedazzled_vinyl.webp`,
    description:
      "A whole project, nothing missing on any track. That's a release run like a real label.",
    popup: "You Came Through for the whole project! Every track is ready to collect.",
  },
  {
    id: "deal_maker",
    title: "Deal Maker",
    collection: "core",
    tier: "mega",
    milestone: "10 signed agreements (split sheets and contracts together), then every 10 more",
    action: "Sign 10 agreements",
    metric: "deals",
    goal: 10,
    every: 10,
    src: `${S}/handshake_diamond_watch.png`,
    description:
      "Ten deals signed and on file. You handle business like a boss, and everyone who works with you knows where they stand.",
    popup: "MEGA! 10 deals signed. Boss moves.",
  },
  {
    id: "catalog_complete",
    title: "Catalog Complete",
    collection: "core",
    tier: "ultimate",
    milestone: "Every song in your catalog Registration Ready (10 songs or more)",
    action: "Ready every song (10+)",
    metric: "catalogComplete",
    goal: 1,
    src: `${P}/catalog_complete.png`,
    description:
      "Not one loose end. Every song you own is credited, organized and ready to collect. Most catalogs never get here. Yours did.",
    popup: "ULTIMATE! You came through for every song you own.",
  },
  // Both profile defaults filled shows the rocket sky; the trophy is what the shelf keeps (founder, 2026-11-08). The same
  // badge comes again for a song entry finished 100% (master, cover art and Registration Ready), so the art is earned on
  // either route.
  {
    id: "double_protection",
    title: "Double Protection",
    collection: "core",
    tier: "standard",
    milestone: "Both profile defaults filled, and every song entry finished 100%",
    action: "Fill both defaults",
    metric: "protectionTrophies",
    goal: 1,
    every: 1,
    src: `${S}/came_double_trophy_gold.png`,
    description:
      "Your embed defaults and your catalog defaults are both set, so every master and every song starts finished, and a song entry with its master, artwork and writers done earns this again. That is the catalog protecting itself.",
    popup:
      "Embed defaults & Catalog Defaults 100% Filled! Both are set and your catalog is protected.",
    repeatPopup: "You Came Through: your {nth} finished song entry.",
  },
  // Every purchased brand kit, once the payment has gone through (founder, 2026-11-08).
  {
    id: "brand_kit_bought",
    title: "Kit On File",
    collection: "core",
    tier: "standard",
    milestone: "Every brand kit you buy, after the payment clears",
    action: "Buy a brand kit",
    metric: "brandKits",
    goal: 1,
    every: 1,
    src: `${P}/brand_kit_512x512.webp`,
    description:
      "Your own name, logo and colours on the documents you hand out. Every kit you buy is another business with its own face on the paperwork.",
    popup: "Kit on file! Your documents carry your brand now.",
    repeatPopup: "Another kit on file: your {nth} brand kit.",
  },
  // Inviting a seat earns a key, and so does the artist accepting it (founder, 2026-11-08).
  {
    id: "seat_keys",
    title: "Set of Keys",
    collection: "core",
    tier: "standard",
    milestone: "Every artist you invite to a seat, and every seat they accept",
    action: "Invite an artist to a seat",
    metric: "seatKeys",
    goal: 1,
    every: 1,
    src: `${S}/key_holder.png`,
    description:
      "You opened the door for another artist: one key for the invite, another when they turn it. Every seat you fill earns this again.",
    popup: "A key handed over! Your first seat invite is out.",
    repeatPopup: "A key handed over: your {nth} seat.",
  },
  // A Royalty Health Report where every song is 100% healthy: the fully matched report (founder, 2026-11-08).
  {
    id: "health_report_matched",
    title: "Fully Matched",
    collection: "health",
    tier: "standard",
    milestone: "A whole-catalog Royalty Health Report at 100%, once each month",
    action: "Run a clean whole-catalog report",
    metric: "healthyReports",
    goal: 1,
    every: 1,
    src: `${H}/royalty-health-fully-matched.webp`,
    description:
      "Every song on the report healthy and nothing left unclaimed. A clean whole-catalog report earns this once a month, and each new month can earn it again.",
    popup: "Fully matched! Every song on the report is 100% healthy.",
    repeatPopup: "Fully matched again: your {nth} clean month.",
  },
  // The Royalty Health set the founder uploaded on 2026-11-29. The files arrived under each other's names, so every
  // `src` below is the picture whose own words name that badge — never "tidy" a filename into the badge it is, because
  // the words on the art are what the founder asked it to say. Splits Verified is left out: splits are not Royalty Health.
  {
    id: "ascap_matched",
    title: "ASCAP Matched",
    collection: "health",
    tier: "standard",
    milestone: "Every song found in ASCAP during a Royalty Health Check",
    action: "Match a song in ASCAP",
    metric: "matchedAscap",
    goal: 1,
    every: 1,
    src: `${H}/ascap-matched.webp`,
    description:
      "ASCAP has the work on file. Each song you find there is one that's registered and in line for its performance money, not sitting unclaimed.",
    popup: "ASCAP matched! Your song is on the books.",
    repeatPopup: "ASCAP matched again: your {nth} song.",
  },
  {
    id: "bmi_matched",
    title: "BMI Matched",
    collection: "health",
    tier: "standard",
    milestone: "Every song found in BMI during a Royalty Health Check",
    action: "Match a song in BMI",
    metric: "matchedBmi",
    goal: 1,
    every: 1,
    src: `${H}/bmi-matched.webp`,
    description:
      "BMI has the work on file. Each song you find there is one that's registered and in line for its performance money, not sitting unclaimed.",
    popup: "BMI matched! Your song is on the books.",
    repeatPopup: "BMI matched again: your {nth} song.",
  },
  {
    id: "sesac_matched",
    title: "SESAC Matched",
    collection: "health",
    tier: "standard",
    milestone: "Every song found in SESAC during a Royalty Health Check",
    action: "Match a song in SESAC",
    metric: "matchedSesac",
    goal: 1,
    every: 1,
    src: `${H}/sesac-matched.webp`,
    description:
      "SESAC has the work on file. Each song you find there is one that's registered and in line for its performance money, not sitting unclaimed.",
    popup: "SESAC matched! Your song is on the books.",
    repeatPopup: "SESAC matched again: your {nth} song.",
  },
  {
    id: "mlc_matched",
    title: "The MLC Matched",
    collection: "health",
    tier: "standard",
    milestone: "Every song found in The MLC during a Royalty Health Check",
    action: "Match a song in The MLC",
    metric: "matchedMlc",
    goal: 1,
    every: 1,
    src: `${H}/mlc-matched.webp`,
    description:
      "The MLC has the work on file for mechanical and streaming pay. Each match is one more song in line for what it earned, not one you're still guessing about.",
    popup: "The MLC matched! Your song is on the books.",
    repeatPopup: "The MLC matched again: your {nth} song.",
  },
  {
    id: "soundexchange_matched",
    title: "SoundExchange Matched",
    collection: "health",
    tier: "standard",
    milestone: "Every song found in SoundExchange during a Royalty Health Check",
    action: "Match a song in SoundExchange",
    metric: "matchedSoundExchange",
    goal: 1,
    every: 1,
    src: `${H}/soundexchange-matched.webp`,
    description:
      "SoundExchange has the recording on file for digital-radio pay. Each match is one more recording in line for what it earned.",
    popup: "SoundExchange matched! Your recording is on the books.",
    repeatPopup: "SoundExchange matched again: your {nth} song.",
  },
  {
    id: "isrc_matched",
    title: "ISRC Matched",
    collection: "health",
    tier: "standard",
    milestone:
      "Every song with a real ISRC matched at The MLC or SoundExchange, the agencies that match the recording by it",
    action: "Match a song's ISRC",
    metric: "isrcMatched",
    goal: 1,
    every: 1,
    src: `${H}/isrc-matched.webp`,
    description:
      "A real recording code, matched by the agencies that register recordings. Each song you get there earns this again.",
    popup: "ISRC matched! Your recording code is on the books.",
    repeatPopup: "ISRC matched again: your {nth} song.",
  },
  {
    id: "metadata_clean",
    title: "Metadata Clean",
    collection: "health",
    tier: "standard",
    milestone:
      "Every song whose Royalty Health read has no missing agency fields and no streaming warnings",
    action: "Get a song's metadata clean",
    metric: "metadataClean",
    goal: 1,
    every: 1,
    src: `${H}/metadata-clean.webp`,
    description:
      "Every field the agencies match by is filled in, and nothing disagrees. Each clean song is one less reason for a payment to go missing.",
    popup: "Metadata clean! Nothing left for an agency to chase.",
    repeatPopup: "Metadata clean again: your {nth} clean song.",
  },
  {
    id: "health_perfect",
    title: "Perfect Score",
    collection: "health",
    tier: "standard",
    milestone: "Every Royalty Health Report, on any scope, that scores 100%",
    action: "Get a 100% Royalty Health report",
    metric: "perfectReports",
    goal: 1,
    every: 1,
    alternate: true,
    src: `${H}/royalty-health-100.webp`,
    rotation: [
      `${H}/royalty-health-100-crowned.webp`,
      `${H}/royalty-health-100-crowned-small.webp`,
    ],
    description:
      "A 100% Royalty Health report: song, release or whole catalog. The crown changes with each perfect score, and every new report can earn it again.",
    popup: "Perfect score! Your Royalty Health report came back 100%.",
    repeatPopup: "Perfect score again: your {nth} 100% report.",
  },
  {
    id: "unbreakable",
    title: "Unbreakable",
    collection: "core",
    tier: "standard",
    milestone: "1 year as a member",
    action: "Stay a member 1 year",
    metric: "memberYears",
    goal: 1,
    src: `${P}/unbreakable.png`,
    description:
      "A full year of showing up for your music business. Consistency is the chain that holds everything else together.",
    popup: "Unbreakable! One year strong.",
  },
  // Each year after gets an upgraded chain (public/icons/playful/unbreakable_<years>.webp).
  ...[2, 3, 4, 5].map((years): BadgeDef => ({
    id: `unbreakable_${years}`,
    title: `Unbreakable · ${years} Years`,
    collection: "core",
    tier: years === 5 ? "mega" : "standard",
    milestone: `${years} years as a member`,
    action: `Stay a member ${years} years`,
    metric: "memberYears",
    goal: years,
    src: `${P}/unbreakable_${years}.webp`,
    description: `${years} years of showing up for your music business. The chain gets heavier every year, and so does everything you've built.`,
    popup: `Unbreakable! ${years} years strong. Came Through Audio came through with you.`,
  })),
  {
    id: "full_ep",
    title: "Full EP",
    collection: "core",
    tier: "standard",
    milestone: "Every full EP (4 to 6 songs) in your catalog",
    action: "Catalog a full EP",
    metric: "fullEps",
    goal: 1,
    every: 1,
    src: `${P}/full_ep.webp`,
    description:
      "Every song on the EP, filed together in your catalog. A complete project in one place.",
    popup: "Full EP! You Came Through for the whole project.",
  },
  {
    id: "full_album",
    title: "Full Album",
    collection: "core",
    tier: "mega",
    milestone: "Every full album (7 or more songs) in your catalog",
    action: "Catalog a full album",
    metric: "fullAlbums",
    goal: 1,
    every: 1,
    src: `${P}/full_album.webp`,
    description:
      "A whole album, every track filed together in your catalog. That's a body of work in one place.",
    popup: "MEGA! You Came Through with a full album.",
  },
];

// The three crown badges (Silver, Jeweled and Gold) were removed on 2026-11-08: the founder judged those crowns a poor fit
// for Royalty Health. Their art stays in the bucket and in public/icons/playful/crowns/; no badge points at it, and any
// row already earned keeps its id in the database (it just has no definition to draw on). The per-song health badges added
// on 2026-11-29 are the founder's new set and live on the pictures that carry their own wording.

const NIGHT: BadgeDef[] = [
  {
    id: "marathon",
    title: "Marathon",
    collection: "night",
    tier: "standard",
    milestone: "Save 5 songs to your catalog between 9 PM and midnight in one night",
    action: "Catalog 5 songs, 9 PM–12 AM",
    metric: "marathonNights",
    goal: 1,
    every: 1,
    src: `${P}/marathon.png`,
    description:
      "Five songs in one night. While everyone else was winding down, you were building.",
    popup: "Marathon! 5 songs in one night. Hustle.",
  },
  {
    id: "midnight_oil",
    title: "Midnight Oil",
    collection: "night",
    tier: "standard",
    milestone: "Save a song to your catalog between midnight and 4 AM, once each night",
    action: "Catalog a song 12–4 AM",
    metric: "midnightNights",
    goal: 1,
    every: 1,
    src: `${P}/midnight_oil.png`,
    description:
      "The world's asleep and you're still handling business. Late nights build early wins.",
    popup: "Midnight oil! Still grinding at 2 AM.",
  },
  {
    id: "in_the_quiet",
    title: "In the Quiet",
    collection: "night",
    tier: "standard",
    milestone: "Save a song to your catalog between 4 AM and 6 AM, once each morning",
    action: "Catalog a song 4–6 AM",
    metric: "quietMornings",
    goal: 1,
    every: 1,
    src: `${P}/in_the_quiet.webp`,
    description:
      "Before the sun, before the noise, you showed up for your music. The quiet hours are where real work happens.",
    popup: "In the quiet. You beat the sunrise.",
  },
];

// The founder's lyric set (copy approved 2026-10-20; two badges on the lyric task since 2026-11-08). First Lyric Entry
// is the once-only badge for the very first lyric, and Lyric Locked Gold is the every-time one on top of it: a different
// badge, a different picture, and the 5, 10, 15, 25, 40, 50 and 100 lyric milestones arrive as their own badges too.
const L = `${P}/lyrics`;
const LYRICS: BadgeDef[] = [
  {
    id: "first_lyric_entry",
    title: "First Lyric Entry",
    collection: "lyrics",
    tier: "instant",
    milestone: "Your very first lyric",
    action: "Embed your first lyric",
    metric: "lyrics",
    goal: 1,
    src: `${L}/1_first_lyric_entry_alt.webp`,
    description:
      "You did it. The hardest lyric is the first one, and you just broke through. This pen drop is proof your voice matters. Welcome to Came Through Audio — you’re officially in motion.",
    popup: "First ink! One lyric down — the universe just heard you.",
  },
  {
    id: "lyric_locked_gold",
    title: "Lyric Locked Gold",
    collection: "lyrics",
    tier: "instant",
    milestone: "Every lyric you embed (a victory just having written it down)",
    action: "Embed a lyric",
    metric: "lyrics",
    goal: 1,
    every: 1,
    src: `${P}/lyric_locked_gold_512x512.webp`,
    description:
      "Every lyric you lock in earns this again. The words stop being a mood and start being a catalogue, and that is a victory just having written it down.",
    popup: "Gold lock! Your first lyric is locked in — it's a victory just having written it down.",
    repeatPopup:
      "You Came Through: your {nth} lyric is locked in. It's a victory just having written it down.",
  },
  {
    id: "word_weaver",
    title: "Word Weaver",
    collection: "lyrics",
    tier: "standard",
    milestone: "5 lyrics",
    action: "Embed 5 lyrics",
    metric: "lyrics",
    goal: 5,
    src: `${L}/5_word_weaver.webp`,
    description:
      "Look at you weaving. You're not just writing words, you're braiding feelings into sound. Five stories stitched with heart — your thread is getting stronger.",
    popup: "You're weaving magic. 5 lyrics — your patterns are forming!",
  },
  {
    id: "lyrical_genius",
    title: "Lyrical Genius",
    collection: "lyrics",
    tier: "standard",
    milestone: "10 lyrics",
    action: "Embed 10 lyrics",
    metric: "lyrics",
    goal: 10,
    src: `${L}/creative_flow_brain_a.webp`,
    description:
      "Genius unlocked. Ten times you chose to feel and say it anyway. That heart splash? That's your signature showing. You're not trying — you're becoming.",
    popup: "Genius level: 10 lyrics! Your heart has its own handwriting now.",
  },
  {
    id: "lyric_lover",
    title: "Lyric Lover",
    collection: "lyrics",
    tier: "standard",
    milestone: "15 lyrics",
    action: "Embed 15 lyrics",
    metric: "lyrics",
    goal: 15,
    src: `${L}/creative_flow_brain_b.webp`,
    description:
      "You're in love with the process and it shows. 15 lyrics means you've stayed when it got hard. Your brain and heart are starting to dance together.",
    popup: "15 deep. You're officially a Lyric Lover — heart and head in sync.",
  },
  {
    id: "hook_keeper",
    title: "Hook Keeper",
    collection: "lyrics",
    tier: "standard",
    milestone: "25 lyrics",
    action: "Embed 25 lyrics",
    metric: "lyrics",
    goal: 25,
    src: `${L}/25_hook_keeper.webp`,
    description:
      "You catch feelings and you KEEP them. 25 lyrics means you know how to hold onto what matters and let it drip with meaning. Your vault of hits is starting.",
    popup: "Hooked! 25 lyrics — you're keeping the ones that stick.",
  },
  {
    id: "brain_to_diamond",
    title: "Brain to Diamond",
    collection: "lyrics",
    tier: "mega",
    milestone: "40 lyrics",
    action: "Embed 40 lyrics",
    metric: "lyrics",
    goal: 40,
    src: `${L}/40_mega_accomplishment.webp`,
    description:
      "This is the big one. 40 lyrics is head to heart, brain to diamond — you've turned thoughts into treasure. This is not a milestone, it's a transformation. You are the chain, the spark, and the gem.",
    popup: "MEGA! 40 lyrics — your brain just became a diamond. This is huge, {artist}.",
  },
  {
    id: "verse_vault",
    title: "Verse Vault",
    collection: "lyrics",
    tier: "standard",
    milestone: "50 lyrics",
    action: "Embed 50 lyrics",
    metric: "lyrics",
    goal: 50,
    src: `${L}/50_verse_vault.webp`,
    description:
      "Half a hundred stories safe inside you. You've built a vault, not just a list. Your verses have a home now and they're worth protecting. You are prolific, period.",
    popup: "Vault unlocked! 50 lyrics — you're rich in verses.",
  },
  {
    id: "lyrical_legacy",
    title: "Lyrical Legacy",
    collection: "lyrics",
    tier: "ultimate",
    milestone: "100 lyrics, then every 100 more",
    action: "Embed 100 lyrics",
    metric: "lyrics",
    goal: 100,
    every: 100,
    src: `${L}/100_lyrical_legacy.webp`,
    description:
      "Legacy. Crown on. You didn't just write 100 lyrics — you built a body of work that will outlive a mood, a day, a year. You are the architect of your own sound legacy. Wear this crown, you earned it.",
    popup: "LEGACY. 100 lyrics — crown on, {artist}. You made history.",
  },
];

const SP = `${P}/split_sheets`;
const SPLITS: BadgeDef[] = [
  {
    id: "fist_bump_deal",
    title: "Fist Bump Deal",
    collection: "splits",
    tier: "instant",
    milestone: "Create your first split sheet",
    action: "Create a split sheet",
    metric: "splitsCreated",
    goal: 1,
    src: `${SP}/fist_pump_sealed_blue.webp`,
    description:
      "The conversation most artists avoid, you started it. Splits on paper before the song blows up is how friendships survive.",
    popup: "Deal! Your first split sheet is started.",
  },
  {
    id: "sealed",
    title: "Sealed",
    collection: "splits",
    tier: "standard",
    milestone: "Every split sheet signed by everyone",
    action: "Get a split sheet signed",
    metric: "splitsSigned",
    goal: 1,
    every: 1,
    src: `${SP}/fist_bump_deal.jpg`,
    rotation: [
      "fist_bump_deal",
      "three_way_collab",
      "studio_circle",
      "piggy_bank_split",
      "hands_in",
    ],
    description:
      'Everyone signed. No "I thought we said…" later. This song\'s money has a map. Every fully signed split sheet earns this again.',
    popup: "Sealed! Your first split sheet is signed by everyone.",
    repeatPopup: "Sealed! Your {nth} split sheet is signed by everyone.",
  },
  {
    id: "three_way_collab",
    title: "Three-Way Collab",
    collection: "splits",
    tier: "standard",
    milestone: "A fully signed split sheet with 3+ collaborators",
    action: "Sign a 3-way split",
    metric: "signedSplits3",
    goal: 1,
    src: `${SP}/three_way_collab.jpg`,
    description:
      "Three minds, one song, zero confusion. Every share is registered on the same signed sheet, so when the money comes, everyone in the room gets paid.",
    popup: "Three-way! Every collaborator's share is on paper.",
  },
  {
    id: "studio_circle",
    title: "Studio Circle",
    collection: "splits",
    tier: "standard",
    milestone: "A fully signed split sheet with 4+ collaborators",
    action: "Sign a 4-way split",
    metric: "signedSplits4",
    goal: 1,
    src: `${SP}/studio_circle_clean.png`,
    description:
      "A full circle of creators and every share accounted for. Big sessions need big organization, and you brought it.",
    popup: "Studio circle! 4+ collaborators, all settled.",
  },
  {
    id: "piggy_bank_split",
    title: "Piggy Bank Split",
    collection: "splits",
    tier: "standard",
    milestone: "10 split sheets signed by everyone",
    action: "Get 10 splits signed",
    metric: "splitsSigned",
    goal: 10,
    src: `${SP}/piggy_bank_split.jpg`,
    description:
      "Ten songs with the money already divided fairly before the first check arrives. That's how you save the music and the friendships.",
    popup: "Piggy bank! 10 split sheets signed.",
  },
  {
    id: "hands_in",
    title: "Hands In",
    collection: "splits",
    tier: "standard",
    milestone: "25 split sheets signed by everyone",
    action: "Get 25 splits signed",
    metric: "splitsSigned",
    goal: 25,
    src: `${SP}/four_hand_packed_clean.png`,
    description:
      "Twenty-five times everyone put their hand in and signed. People trust working with you.",
    popup: "Hands in! 25 split sheets signed.",
  },
  {
    id: "payout_explosion",
    title: "Payout Explosion",
    collection: "splits",
    tier: "mega",
    milestone: "50 split sheets signed by everyone",
    action: "Get 50 splits signed",
    metric: "splitsSigned",
    goal: 50,
    src: `${SP}/payout_explosion_cta.jpg`,
    description:
      "Fifty songs with every payout mapped. When the money comes, it knows exactly where to go.",
    popup: "MEGA! 50 split sheets. Payout explosion!",
  },
  {
    id: "written_in_the_stars",
    title: "Written in the Stars",
    collection: "splits",
    tier: "ultimate",
    milestone: "100 split sheets signed by everyone, then every 100 more",
    action: "Get 100 splits signed",
    metric: "splitsSigned",
    goal: 100,
    every: 100,
    src: `${SP}/constellation_collab.jpg`,
    description:
      "One hundred songs, every share signed and sealed. Your collaborations are written in the stars and on paper.",
    popup: "ULTIMATE! 100 split sheets. Written in the stars.",
  },
  {
    id: "high_five",
    title: "High Five",
    collection: "splits",
    tier: "standard",
    milestone: "Every signature you receive on a split sheet or contract",
    action: "Collect a signature",
    metric: "signaturesReceived",
    goal: 1,
    every: 1,
    src: `${SP}/high_five.png`,
    description:
      "Someone put their name next to yours. Getting a music business agreement signed is an accomplishment, every single time.",
    popup: "High five! A signature is on file.",
    repeatPopup: "High five! Your {nth} signature is on file.",
  },
];

const CT = `${P}/contracts`;
const CONTRACTS: BadgeDef[] = [
  {
    id: "blueprint",
    title: "Blueprint",
    collection: "contracts",
    tier: "instant",
    milestone: "Read your first blueprint guide",
    action: "Read a blueprint guide",
    metric: "blueprintReads",
    goal: 1,
    src: `${CT}/blueprint_contract.webp`,
    description: "Knowledge first. You learned what's in the deal before anyone handed you a pen.",
    popup: "Blueprint unlocked! You know the layout now.",
  },
  {
    id: "fine_print",
    title: "Read the Fine Print",
    collection: "contracts",
    tier: "standard",
    milestone: "Draft your first contract",
    action: "Draft a contract",
    metric: "contractsDrafted",
    goal: 1,
    src: `${CT}/fine_print.webp`,
    description:
      "You wrote the terms instead of just accepting someone else's. That's a power move.",
    popup: "Fine print read! Your first contract is drafted.",
  },
  {
    id: "cross_your_ts",
    title: "Cross Your T's",
    collection: "contracts",
    tier: "standard",
    milestone: "Send your first contract for signature",
    action: "Send a contract to sign",
    metric: "contractsSent",
    goal: 1,
    src: `${CT}/cross_your_ts.webp`,
    description:
      "Terms clear, names right, sent out. You handle business the way it's supposed to be handled.",
    popup: "T's crossed! Your contract is out for signature.",
  },
  // The blueprint badge is the checklist one now (founder, 2026-11-06): one earning per finished run of a blueprint.
  {
    id: "blueprints_checked",
    title: "Blueprints Checked",
    collection: "contracts",
    tier: "standard",
    milestone: "Every blueprint checklist you finish, top to bottom",
    action: "Finish a blueprint checklist",
    metric: "blueprintsChecked",
    goal: 1,
    every: 1,
    src: `${CT}/blueprints_checked.webp`,
    description:
      "Every numbered step done and every box ticked. You worked the plan instead of guessing, and your business is built on it. Start the same blueprint again and this comes back.",
    popup: "Checked! Every step of the blueprint is done.",
    repeatPopup: "Checked! Your {nth} blueprint, finished.",
  },
  // Fully signed contracts: one earning each, art rotating to bedazzled_v3 for management and rights deals.
  {
    id: "contract_signed",
    title: "Fully Executed",
    collection: "contracts",
    tier: "standard",
    milestone: "Every contract signed by every party",
    action: "Get a contract signed",
    metric: "contractsSigned",
    goal: 1,
    every: 1,
    src: `${CT}/secure_structure.webp`,
    description:
      "Signed by every party. Your agreement is real, on file and protecting you. Every fully signed contract earns this again.",
    popup: "Executed! Your first contract is fully signed.",
    repeatPopup: "Executed! Your {nth} contract is fully signed.",
  },
  {
    id: "executive_contract",
    title: "Executive Contracts",
    collection: "contracts",
    tier: "standard",
    milestone: "Every Management or Rights & Distribution contract signed by every party",
    action: "Fully sign a management or rights deal",
    metric: "contractsSignedExecutive",
    goal: 1,
    every: 1,
    src: `${CT}/bedazzled_v3.webp`,
    description:
      "A management or rights and distribution agreement, signed by every party. These are the deals that decide who runs your business and where your music goes, and they are on file.",
    popup: "Executed! A management or rights deal, fully signed.",
    repeatPopup: "Executed! Your {nth} management or rights deal, fully signed.",
  },
  {
    id: "secure_structure",
    title: "Secure the Structure",
    collection: "contracts",
    tier: "standard",
    milestone: "3 contracts signed by every party",
    action: "Get 3 contracts signed",
    metric: "contractsSigned",
    goal: 3,
    src: `${CT}/secure_structure.webp`,
    description:
      "Three agreements holding your business up. Structure is what lets creativity run free.",
    popup: "Structure secured! 3 contracts signed.",
  },
  {
    id: "terms_architected",
    title: "Terms Architected",
    collection: "contracts",
    tier: "standard",
    milestone: "5 contracts signed by every party",
    action: "Get 5 contracts signed",
    metric: "contractsSigned",
    goal: 5,
    src: `${CT}/terms_architected.png`,
    description:
      "You're not just signing deals, you're designing them. Five agreements built your way.",
    popup: "Architect! 5 contracts signed.",
  },
  {
    id: "crossin_your_ts",
    title: "Crossin' Your T's",
    collection: "contracts",
    tier: "standard",
    milestone: "10 contracts signed by every party",
    action: "Get 10 contracts signed",
    metric: "contractsSigned",
    goal: 10,
    src: `${CT}/crossin_your_ts_ultra.webp`,
    description: "Ten deals with every detail handled. Nobody can say you didn't read it.",
    popup: "Crossin' them all! 10 contracts signed.",
  },
  {
    id: "dottin_your_is",
    title: "Dottin' Your I's",
    collection: "contracts",
    tier: "mega",
    milestone: "25 contracts signed by every party",
    action: "Get 25 contracts signed",
    metric: "contractsSigned",
    goal: 25,
    src: `${CT}/dottin_your_i_ultra.webp`,
    description: "Twenty-five agreements, every dot and cross in place. That's executive energy.",
    popup: "MEGA! 25 contracts. Every I dotted.",
  },
  {
    id: "executive_blueprint",
    title: "Executive Blueprint",
    collection: "contracts",
    tier: "mega",
    milestone: "35 contracts signed by every party",
    action: "Get 35 contracts signed",
    metric: "contractsSigned",
    goal: 35,
    src: `${CT}/bedazzled_v1.webp`,
    description:
      "Thirty-five agreements drawn up and signed. You don't wing deals, you design them, and your catalog is built on solid plans.",
    popup: "MEGA! 35 contracts. Executive blueprint.",
  },
  {
    id: "executive_suite",
    title: "Executive Suite",
    collection: "contracts",
    tier: "mega",
    milestone: "50 contracts signed by every party",
    action: "Get 50 contracts signed",
    metric: "contractsSigned",
    goal: 50,
    src: `${CT}/bedazzled_v2.webp`,
    description: "Fifty signed agreements. You run your music like a company because it is one.",
    popup: "MEGA! 50 contracts. Welcome to the executive suite.",
  },
  {
    id: "executive_legacy",
    title: "Executive Legacy",
    collection: "contracts",
    tier: "ultimate",
    milestone: "75 contracts signed by every party, then every 75 more",
    action: "Get 75 contracts signed",
    metric: "contractsSigned",
    goal: 75,
    every: 75,
    src: `${CT}/bedazzled_v3.webp`,
    description:
      "Seventy-five signed agreements. Every collaborator, every deal, every term on file. This is how a music business outlasts trends.",
    popup: "ULTIMATE! 75 contracts. You Came Through for your legacy.",
  },
];

const PR = `${P}/producer`;
const PRODUCER: BadgeDef[] = [
  {
    id: "cobalt_beat_machine",
    title: "Cobalt Beat Machine",
    collection: "producer",
    tier: "instant",
    milestone: "1 song with you in Produced by",
    action: "Produce your first song",
    metric: "produced",
    goal: 1,
    src: `${PR}/cobalt_beat_machine.png`,
    description:
      "Your first produced record is in your catalog with your name on it. The beat is yours, and the Produced by credit says so.",
    popup: "First beat logged! Producer credit secured.",
  },
  {
    id: "platinum_beat_machine",
    title: "Platinum Beat Machine",
    collection: "producer",
    tier: "standard",
    milestone: "5 produced songs",
    action: "Produce 5 songs",
    metric: "produced",
    goal: 5,
    src: `${PR}/platinum_beat_machine.png`,
    description: "Five productions credited. You're building a sound people can trace back to you.",
    popup: "5 beats credited. Platinum moves.",
  },
  {
    id: "platinum_cobalt_beat_machine",
    title: "Platinum Cobalt Beat Machine",
    collection: "producer",
    tier: "standard",
    milestone: "10 produced songs",
    action: "Produce 10 songs",
    metric: "produced",
    goal: 10,
    src: `${PR}/platinum_cobalt_beat_machine.png`,
    description: "Ten records with your production credit. That's a discography.",
    popup: "10 productions! Your sound has a name.",
  },
  {
    id: "gold_beat_machine",
    title: "Gold Beat Machine",
    collection: "producer",
    tier: "standard",
    milestone: "25 produced songs",
    action: "Produce 25 songs",
    metric: "produced",
    goal: 25,
    src: `${PR}/gold_beat_machine.png`,
    description: "Twenty-five beats, every one credited. You're the producer people come back to.",
    popup: "Gold! 25 productions credited.",
  },
  {
    id: "gold_crusted_beat_machine",
    title: "Gold Crusted Beat Machine",
    collection: "producer",
    tier: "mega",
    milestone: "50 produced songs",
    action: "Produce 50 songs",
    metric: "produced",
    goal: 50,
    src: `${PR}/gold_crusted_beat_machine.png`,
    description: "Fifty records. Your pads have been busy and your credits prove it.",
    popup: "MEGA! 50 productions. Crusted in gold.",
  },
  {
    id: "full_gold_beat_machine",
    title: "Full Gold Beat Machine",
    collection: "producer",
    tier: "ultimate",
    milestone: "100 produced songs, then every 100 more",
    action: "Produce 100 songs",
    metric: "produced",
    goal: 100,
    every: 100,
    src: `${PR}/full_gold_beat_machine.png`,
    description:
      "One hundred productions with your name on every one. This is a legacy built one beat at a time.",
    popup: "ULTIMATE! 100 productions. Solid gold.",
  },
  {
    id: "self_produced",
    title: "Self-Produced",
    collection: "producer",
    tier: "standard",
    milestone: "Every Registration Ready song where your artist name is also in Produced by",
    action: "Self-produce a ready song",
    metric: "selfProduced",
    goal: 1,
    every: 1,
    src: `${PR}/cobalt_beat_machine.png`,
    choices: [
      `${PR}/cobalt_beat_machine.png`,
      `${PR}/platinum_beat_machine.png`,
      `${PR}/platinum_cobalt_beat_machine.png`,
    ],
    description:
      "You made the record and the beat: your artist name is on the track and your name is in Produced by. Pick the Beat Machine you want for this one.",
    popup: "Self-produced! Pick your Beat Machine.",
  },
];

/** Instruments with badge art, matched against the performer's Instrument field (most specific first). */
/** `action`: a shorter first-credit line where "Credit a … part" would run past the next-badge card. */
export const INSTRUMENTS: {
  id: string;
  label: string;
  match: RegExp;
  art: string[];
  action?: string;
}[] = [
  { id: "vocals", label: "Vocal", match: /vocal|voice|sing|choir/i, art: ["vocal_mic.webp"] },
  {
    id: "steel_pan",
    label: "Steel Pan",
    match: /steel ?pan|handpan|hang drum|steel drum/i,
    art: ["steel_pan.webp", "handpan_medallion.png", "star_studded_steel_pan.webp"],
  },
  {
    id: "ukulele",
    label: "Ukulele",
    match: /ukulele|\buke\b/i,
    art: ["ukulele.webp", "ukulele_medallion.png", "star_studded_ukulele.webp"],
  },
  {
    id: "electric_guitar",
    label: "Electric Guitar",
    match: /electric guitar|e-guitar|lead guitar/i,
    art: ["electric_guitar.png"],
    action: "Credit an electric guitar",
  },
  { id: "acoustic_guitar", label: "Guitar", match: /guitar/i, art: ["acoustic_guitar.png"] },
  {
    id: "piano",
    label: "Piano",
    match: /piano|keys|keyboard|organ|synth/i,
    art: ["keyboard.webp", "grand_piano_medallion.webp", "star_studded_piano.webp"],
  },
  { id: "drums", label: "Drum", match: /drum|percussion/i, art: ["drum_kit.webp"] },
  { id: "trumpet", label: "Trumpet", match: /trumpet|flugelhorn|cornet/i, art: ["trumpet.webp"] },
  { id: "saxophone", label: "Saxophone", match: /sax/i, art: ["saxophone.png"] },
  { id: "violin", label: "Violin", match: /\bviolin|fiddle/i, art: ["violin.webp"] },
  { id: "cello", label: "Cello", match: /cello/i, art: ["cello.webp", "star_studded_cello.png"] },
  {
    id: "banjo",
    label: "Banjo",
    match: /banjo/i,
    art: ["banjo.webp", "banjo_medallion.png", "star_studded_banjo.png"],
  },
  {
    id: "clarinet",
    label: "Clarinet",
    match: /clarinet/i,
    art: ["clarinet.webp", "clarinet_medallion.png", "star_studded_clarinet.png"],
  },
  {
    id: "trombone",
    label: "Trombone",
    match: /trombone/i,
    art: ["trombone.webp", "trombone_medallion.png", "star_studded_trombone.webp"],
  },
  { id: "harp", label: "Harp", match: /\bharp\b/i, art: ["harp.webp", "star_studded_harp.png"] },
  {
    id: "xylophone",
    label: "Xylophone",
    match: /xylophone|marimba|vibraphone|glockenspiel/i,
    art: ["xylophone.webp", "xylophone_medallion.png", "star_studded_double_xylophone.webp"],
  },
];

/**
 * Each instrument's art says its step: cobalt first-credit art comes with the 1st credit and again every 5 credits,
 * medallion art at 10 and star-studded art at 25. Instruments without a piece of art skip that step.
 */
const stepOf = (file: string) =>
  file.includes("medallion") ? 1 : file.startsWith("star_studded") ? 2 : 0;
const LIVE_STEPS = [
  {
    goal: 1,
    every: 5 as number | undefined,
    tier: "instant" as Tier,
    title: (l: string) => `${l} Credit`,
    action: (l: string) => `Credit a ${l.toLowerCase()} part`,
    description: (l: string) =>
      `Every ${l.toLowerCase()} part deserves a name. Each ${l.toLowerCase()} credit puts the player on the record, and every 5 credits earns this badge again.`,
    popup: (l: string) => `${l} credited! The player got their name on the record.`,
  },
  {
    goal: 10,
    every: undefined,
    tier: "standard" as Tier,
    title: (l: string) => `${l} Medallion`,
    action: (l: string) => `Credit ${l.toLowerCase()} 10 times`,
    description: (l: string) =>
      `Ten ${l.toLowerCase()} credits. You treat players like partners, and the record shows it.`,
    popup: (l: string) => `Medallion! 10 ${l.toLowerCase()} credits.`,
  },
  {
    goal: 25,
    every: undefined,
    tier: "standard" as Tier,
    title: (l: string) => `Star-Studded ${l}`,
    action: (l: string) => `Credit ${l.toLowerCase()} 25 times`,
    description: (l: string) =>
      `Twenty-five ${l.toLowerCase()} credits. Your sessions are star-studded and every star is named.`,
    popup: (l: string) => `Star-studded! 25 ${l.toLowerCase()} credits.`,
  },
];

const LIVE: BadgeDef[] = [
  ...INSTRUMENTS.flatMap((ins) =>
    ins.art.map((file): BadgeDef => {
      const step = LIVE_STEPS[stepOf(file)]!;
      return {
        id: `live_${ins.id}_${step.goal}`,
        title: step.title(ins.label),
        collection: "live",
        tier: step.tier,
        milestone: step.every
          ? `1st ${ins.label.toLowerCase()} credit, then every ${step.every} credits`
          : `${step.goal} ${ins.label.toLowerCase()} credits`,
        action: (step.goal === 1 && ins.action) || step.action(ins.label),
        metric: `instrument:${ins.id}`,
        goal: step.goal,
        ...(step.every ? { every: step.every } : {}),
        src: `${P}/live_musicians/${file}`,
        description: step.description(ins.label),
        popup: step.popup(ins.label),
      };
    }),
  ),
  {
    id: "session_hero",
    title: "Session Hero",
    collection: "live",
    tier: "mega",
    milestone: "25 performer credits on any instrument",
    action: "Credit players 25 times",
    metric: "performerCredits",
    goal: 25,
    src: `${P}/live_musicians/session_hero.webp`,
    description:
      "Twenty-five performer credits in your catalog. Every session you run puts a name on the record.",
    popup: "MEGA! 25 performer credits. Session hero.",
  },
  {
    id: "live_legend",
    title: "Live Legend",
    collection: "live",
    tier: "ultimate",
    milestone: "100 performer credits on any instrument, then every 100 more",
    action: "Credit players 100 times",
    metric: "performerCredits",
    goal: 100,
    every: 100,
    src: `${P}/live_musicians/live_legend.webp`,
    description:
      "One hundred performer credits. Musicians know that when they play on your records, their name is on the record.",
    popup: "ULTIMATE! 100 performer credits. Live legend.",
  },
];

const HH = `${P}/hip_hop`;
const HIPHOP: BadgeDef[] = [
  {
    id: "cobalt_boombox",
    title: "Cobalt Boombox",
    collection: "hiphop",
    tier: "instant",
    milestone: "1 hip-hop track",
    action: "Catalog your first hip-hop song",
    metric: "hiphop",
    goal: 1,
    src: `${HH}/cobalt_boombox.png`,
    description: "Your first rap record is in your catalog. Bars logged, genre set.",
    popup: "Boombox on! First hip-hop track logged.",
  },
  {
    id: "studio_headphones",
    title: "Studio Headphones",
    collection: "hiphop",
    tier: "standard",
    milestone: "5 hip-hop tracks",
    action: "Catalog 5 hip-hop songs",
    metric: "hiphop",
    goal: 5,
    src: `${HH}/studio_headphones.png`,
    description: "Five tracks deep. You hear the details other people miss.",
    popup: "Headphones on! 5 tracks.",
  },
  {
    id: "vintage_mic",
    title: "Vintage Mic",
    collection: "hiphop",
    tier: "standard",
    milestone: "10 hip-hop tracks",
    action: "Catalog 10 hip-hop songs",
    metric: "hiphop",
    goal: 10,
    src: `${HH}/vintage_mic.png`,
    description: "Ten records. Classic energy, modern business.",
    popup: "10 tracks! That's a mixtape.",
  },
  {
    id: "cobalt_grillz_mic",
    title: "Cobalt Grillz Mic",
    collection: "hiphop",
    tier: "standard",
    milestone: "15 hip-hop tracks",
    action: "Catalog 15 hip-hop songs",
    metric: "hiphop",
    goal: 15,
    src: `${HH}/mic_grillz_cobalt_glow.png`,
    description: "Fifteen songs, and your catalog is starting to shine.",
    popup: "Grillz on! 15 tracks.",
  },
  {
    id: "platinum_ice_mic",
    title: "Platinum Ice Mic",
    collection: "hiphop",
    tier: "standard",
    milestone: "25 hip-hop tracks",
    action: "Catalog 25 hip-hop songs",
    metric: "hiphop",
    goal: 25,
    src: `${HH}/mic_grillz_platinum_ice.png`,
    description: "Twenty-five hip-hop tracks in your catalog. Iced out and organized.",
    popup: "Platinum ice! 25 tracks.",
  },
  {
    id: "gold_filigree_mic",
    title: "Gold Filigree Mic",
    collection: "hiphop",
    tier: "mega",
    milestone: "40 hip-hop tracks",
    action: "Catalog 40 hip-hop songs",
    metric: "hiphop",
    goal: 40,
    src: `${HH}/mic_grillz_gold_filigree.png`,
    description: "Forty hip-hop tracks in your catalog. That's a catalog with weight.",
    popup: "MEGA! 40 tracks. Gold grillz.",
  },
  {
    id: "cta_chain",
    title: "CTA Chain",
    collection: "hiphop",
    tier: "mega",
    milestone: "50 hip-hop tracks",
    action: "Catalog 50 hip-hop songs",
    metric: "hiphop",
    goal: 50,
    src: `${HH}/cta_chain_medallion.png`,
    description: "Fifty hip-hop records in your catalog. Put the chain on.",
    popup: "MEGA! 50 tracks. Chain on.",
  },
  {
    id: "dripping_ice_boombox",
    title: "Dripping Ice Boombox",
    collection: "hiphop",
    tier: "ultimate",
    milestone: "100 hip-hop tracks, then every 100 more",
    action: "Catalog 100 hip-hop songs",
    metric: "hiphop",
    goal: 100,
    every: 100,
    src: `${HH}/dripping_ice_boombox.png`,
    description: "One hundred hip-hop tracks in your catalog. Legend status.",
    popup: "ULTIMATE! 100 tracks. Dripping.",
  },
  {
    id: "iced_dollar",
    title: "Iced Dollar",
    collection: "hiphop",
    tier: "standard",
    milestone: "Every hip-hop track with a split sheet signed by everyone",
    action: "Sign splits on a hip-hop song",
    metric: "hiphopSigned",
    goal: 1,
    every: 1,
    src: `${HH}/iced_dollar.png`,
    description:
      "Every share signed by everyone, so the split is settled and nobody has to guess where the money goes.",
    popup: "Iced out! Your bag is secured.",
  },
  {
    id: "diamond_vinyl",
    title: "Diamond Vinyl",
    collection: "hiphop",
    tier: "standard",
    milestone: "Every hip-hop EP or album with every track Registration Ready",
    action: "Ready a hip-hop EP or album",
    metric: "hiphopReleases",
    goal: 1,
    every: 1,
    src: `${HH}/diamond_vinyl.png`,
    description: "A whole project with nothing missing. That's diamond-certified business.",
    popup: "Diamond! Your whole project is ready to collect.",
  },
];

const SR = `${HH}/spiritual_rap`;
const SPIRITUAL: BadgeDef[] = [
  {
    id: "cobalt_wings",
    title: "Cobalt Wings",
    collection: "spiritual",
    tier: "instant",
    milestone: "1 spiritual hip-hop track",
    action: "Catalog your first spiritual song",
    metric: "spiritual",
    goal: 1,
    src: `${SR}/cobalt_wings_mic.png`,
    description: "Your first faith-filled record is in your catalog. Your message has a home here.",
    popup: "Wings up! Your first spiritual track is logged.",
  },
  {
    id: "faith_flow",
    title: "Faith Flow",
    collection: "spiritual",
    tier: "standard",
    milestone: "3 spiritual hip-hop tracks",
    action: "Catalog 3 spiritual songs",
    metric: "spiritual",
    goal: 3,
    src: `${SR}/faith_flow.png`,
    description: "Three songs flowing from the heart. Keep going.",
    popup: "Faith flow! 3 tracks.",
  },
  {
    id: "positive_vibes",
    title: "Positive Vibes",
    collection: "spiritual",
    tier: "standard",
    milestone: "Every spiritual hip-hop track",
    action: "Catalog a spiritual song",
    metric: "spiritual",
    goal: 1,
    every: 1,
    src: `${SR}/positive_vibes.png`,
    description:
      "A song spreading light in your catalog. Every spiritual track you add earns this again.",
    popup: "Positive vibes! Your first spiritual track is logged.",
    repeatPopup: "Positive vibes! Your {nth} spiritual track is logged.",
  },
  {
    id: "authentic",
    title: "Authentic",
    collection: "spiritual",
    tier: "standard",
    milestone: "10 spiritual hip-hop tracks",
    action: "Catalog 10 spiritual songs",
    metric: "spiritual",
    goal: 10,
    src: `${SR}/authentic.png`,
    description: "Ten songs that sound like you and nobody else.",
    popup: "Authentic! 10 tracks.",
  },
  {
    id: "encourager",
    title: "Encourager",
    collection: "spiritual",
    tier: "standard",
    milestone: "Every 5 spiritual hip-hop tracks",
    action: "Catalog 5 more spiritual songs",
    metric: "spiritual",
    goal: 5,
    every: 5,
    src: `${SR}/encourager.png`,
    description: "Five songs lifting people up. Your music is somebody's answer.",
    popup: "Encourager! 5 tracks lifting people up.",
    repeatPopup: "Encourager again: your {nth} set of 5 tracks.",
  },
  {
    id: "self_love",
    title: "Self Love",
    collection: "spiritual",
    tier: "standard",
    milestone: "20 spiritual hip-hop tracks",
    action: "Catalog 20 spiritual songs",
    metric: "spiritual",
    goal: 20,
    src: `${SR}/self_love.png`,
    description: "Twenty songs. You poured into others; this one's for you.",
    popup: "Self love! 20 tracks.",
  },
  {
    id: "golden_halo",
    title: "Golden Halo",
    collection: "spiritual",
    tier: "standard",
    milestone: "25 spiritual hip-hop tracks",
    action: "Catalog 25 spiritual songs",
    metric: "spiritual",
    goal: 25,
    src: `${SR}/cobalt_wings_mic_gold_halo.png`,
    description: "Twenty-five songs of purpose in your catalog.",
    popup: "Halo on! 25 tracks.",
  },
  {
    id: "gold_wings",
    title: "Gold Wings",
    collection: "spiritual",
    tier: "mega",
    milestone: "40 spiritual hip-hop tracks",
    action: "Catalog 40 spiritual songs",
    metric: "spiritual",
    goal: 40,
    src: `${SR}/gold_wings_mic.png`,
    description: "Forty songs, gilded and guarded.",
    popup: "MEGA! 40 tracks. Gold wings.",
  },
  {
    id: "god_led",
    title: "God-Led",
    collection: "spiritual",
    tier: "ultimate",
    milestone: "50 spiritual hip-hop tracks, then every 50 more",
    action: "Catalog 50 spiritual songs",
    metric: "spiritual",
    goal: 50,
    every: 50,
    src: `${SR}/god_led.png`,
    description: "Fifty songs, led by faith and built with care. A ministry and a catalog.",
    popup: "ULTIMATE! 50 tracks. God-led.",
  },
];

/**
 * The founder's own four badges (founder, 2026-11-28). They live in `ALL_BADGES` so an earned row can still be read,
 * but never in `BADGES`: no metric awards them, Support can't unlock them and the switchboard can't switch them. A
 * super admin claims one by reporting what it says, which `founderBadgeForReport` matches below.
 */
const F = `${S}/CTA FOUNDERS BADGES/Founders Badges Webp`;
export const FOUNDER_BADGES: BadgeDef[] = [
  {
    id: "karma_came_songwriter",
    title: "Karma Came Songwriter",
    collection: "founders",
    tier: "ultimate",
    milestone: "A founder's badge: report what it says to claim it",
    action: "Report what your badge says",
    metric: "founderReports",
    goal: 1,
    founderOnly: true,
    report: ["pen game certified", "karma came songwriter", "songwriter"],
    src: `${F}/karma_came_songwriter_transparent_512x512.webp`,
    description:
      "The pen is certified. This is the founder's own songwriter badge, and it is only ever claimed by reporting what the art says.",
    popup: "You Came Through: Karma Came Songwriter is on your shelf.",
  },
  {
    id: "karma_came_lyricist",
    title: "Karma Came Lyricist",
    collection: "founders",
    tier: "ultimate",
    milestone: "A founder's badge: report what it says to claim it",
    action: "Report what your badge says",
    metric: "founderReports",
    goal: 1,
    founderOnly: true,
    report: ["wordsmith", "bars that heal", "karma came lyricist", "lyricist"],
    src: `${F}/karma_came_lyricist_transparent_512x512.webp`,
    description:
      "Wordsmith, bars that heal. This is the founder's own lyricist badge, and it is only ever claimed by reporting what the art says.",
    popup: "You Came Through: Karma Came Lyricist is on your shelf.",
  },
  {
    id: "karma_came_hitmaker",
    title: "Karma Came Hitmaker",
    collection: "founders",
    tier: "ultimate",
    milestone: "A founder's badge: report what it says to claim it",
    action: "Report what your badge says",
    metric: "founderReports",
    goal: 1,
    founderOnly: true,
    report: ["hooks that stick", "melody queen", "karma came hit", "hitmaker"],
    src: `${F}/karma_came_hitmaker_transparent_512x512.webp`,
    description:
      "Hooks that stick, melody queen. This is the founder's own hitmaker badge, and it is only ever claimed by reporting what the art says.",
    popup: "You Came Through: Karma Came Hitmaker is on your shelf.",
  },
  {
    id: "karma_came_founder",
    title: "Karma Came Founder",
    collection: "founders",
    tier: "ultimate",
    milestone: "A founder's badge: report what it says to claim it",
    action: "Report what your badge says",
    metric: "founderReports",
    goal: 1,
    founderOnly: true,
    report: ["built the blueprint", "crown keeper", "karma came founder", "founder"],
    src: `${F}/fix_founder_the_blueprint__karma_came_512x512.webp`,
    description:
      "Built the blueprint, crown keeper. The founder's own badge, and it is only ever claimed by reporting what the art says.",
    popup: "You Came Through: Karma Came Founder is on your shelf.",
  },
];

/** Every badge, including ones waiting on art and the founder's own. */
export const ALL_BADGES: BadgeDef[] = [
  ...CORE,
  ...LYRICS,
  ...SPLITS,
  ...CONTRACTS,
  ...PRODUCER,
  ...LIVE,
  ...HIPHOP,
  ...SPIRITUAL,
  ...NIGHT,
  ...FOUNDER_BADGES,
];
/**
 * Badges that can be earned and shown today. The founder badges are deliberately left out: only a report claims them,
 * never a metric, so `evaluateBadges` must never see them.
 */
export const BADGES: BadgeDef[] = ALL_BADGES.filter((b) => !b.artPending && !b.founderOnly);
export const badgeById = (id: string) => ALL_BADGES.find((b) => b.id === id);

/** Case, punctuation and spacing stop mattering, so typing the badge's line by hand still matches. */
const reportKey = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The founder badge a report claims, or undefined when the words don't name one. Pure, so it is testable. */
export function founderBadgeForReport(report: string): BadgeDef | undefined {
  const said = reportKey(report);
  if (!said) return undefined;
  return FOUNDER_BADGES.find((badge) =>
    (badge.report ?? []).some((phrase) => {
      const want = reportKey(phrase);
      if (!want) return false;
      // The typed report has to contain a full phrase. A partial like "Karma Came" must not pick a badge by accident.
      return said === want || said.includes(want);
    }),
  );
}

/** "1st", "2nd", "3rd", "11th", "22nd"… */
export const ordinal = (n: number) => {
  const t = n % 100;
  const e = t >= 11 && t <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${e}`;
};

/**
 * The art a task badge shows for its Nth earning: its own art for 1–10, then each rotation badge's art for 10 more.
 * It returns the path, never a finished URL, so every surface asks every address through ArtImage.
 */
/** A rotation entry is another badge's id, or a picture's own path (the registration badge's two pictures). */
const rotationSrc = (entry: string, fallback: string) =>
  entry.startsWith("/") ? entry : (ROTATION_ART[entry] ?? badgeById(entry)?.src ?? fallback);

export function rotationArt(badge: BadgeDef, times: number): string {
  if (!badge.rotation?.length) return badge.src;
  // A badge marked `alternate` swaps its picture on every earning, starting with its own art (founder, 2026-11-08).
  if (badge.alternate) {
    const all = [badge.src, ...badge.rotation.map((entry) => rotationSrc(entry, badge.src))];
    return all[(Math.max(1, times) - 1) % all.length]!;
  }
  if (times <= 10) return badge.src;
  const entry = badge.rotation[(Math.floor((times - 1) / 10) - 1) % badge.rotation.length]!;
  return rotationSrc(entry, badge.src);
}
/** Rotation art that isn't another badge's (drawn for the every-time set). */
const ROTATION_ART: Record<string, string> = {
  embedded_vinyl: `${P}/bedazzled_vinyl.webp`,
  embedded_band: `${P}/bedazzled_band.png`,
};

/** The unlock line for this earning: the first-time pop-up, or the counting one ("your 12th…") after that. */
export const earningPopup = (badge: BadgeDef, times: number) =>
  times > 1 && badge.repeatPopup ? badge.repeatPopup.replace("{nth}", ordinal(times)) : badge.popup;

/** Fills "{artist}" with the user's artist name, or drops it cleanly when there isn't one. */
export const withArtist = (text: string, artist?: string) =>
  text
    .replace(/, \{artist\}/g, artist?.trim() ? `, ${artist.trim()}` : "")
    .replace(/\{artist\}/g, artist?.trim() || "you");

/** What a user sees about badges. Badges are always earned; these only change what shows. */
export type BadgePrefs = {
  celebrations: "all" | "big" | "off";
  hints: boolean;
  hidden: CollectionId[];
  share: boolean;
};
export const DEFAULT_BADGE_PREFS: BadgePrefs = {
  celebrations: "all",
  hints: true,
  hidden: [],
  share: true,
};

/**
 * Avatars are either a badge image (shown whole) or an uploaded photo (shown round). A badge saved as the picture keeps
 * the URL it was drawn from, and with `VITE_ART_BASE` set that is the absolute bucket address (founder, 2026-11-28), so
 * the path is what decides, never just the leading slash. An uploaded photo is never an icon path.
 */
export const isBadgeImage = (src?: string) => {
  if (!src) return false;
  if (src.startsWith("/icons/")) return true;
  try {
    return new URL(src).pathname.startsWith("/icons/");
  } catch {
    return false;
  }
};

/**
 * The badge a piece of art belongs to (a profile picture that's a badge), for its description on the share screen.
 * A saved picture can hold the bucket's absolute address of that art, so the path is compared too (founder, 2026-12-09).
 */
export const badgeForArt = (src?: string) => {
  if (!src) return undefined;
  const path = src.replace(/^[a-z]+:\/\/[^/]+/i, "").replace(/\.webp$/i, ".png");
  const of = (s: string) => s === src || s === path || s.replace(/\.webp$/i, ".png") === path;
  return ALL_BADGES.find((b) => of(b.src) || b.choices?.some(of));
};

/** Retired badge art, mapped to its replacement so saved avatars keep working without rewriting profile data. */
const RETIRED_BADGES: Record<string, string> = {
  "/icons/playful/bedazzled_mpc.png": "/icons/playful/producer/full_gold_beat_machine.png",
  "/icons/playful/producer/platinum_laptop.png":
    "/icons/playful/producer/full_gold_beat_machine.png",
};
export const currentBadge = (src?: string) => (src && RETIRED_BADGES[src]) || src;
