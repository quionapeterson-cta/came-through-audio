import type { SupabaseClient } from "@supabase/supabase-js";
import type { DemoView } from "./journal-types";
import type {
  BeatOffer,
  BeatOrder,
  JournalCollaborator,
  JournalDatabase,
  JournalSong,
  JournalStickerRow,
  ProducerBeat,
  ProducerDeal,
  ProducerDealMessage,
} from "./journal-types";
import { beatShareUrl, beatSlugFrom } from "./beat-links";
import { stickerCoverArt } from "./beat-cover";
import { beatLicensePath, beatLicenseToken } from "./beat-license";
import { supabaseServiceKey } from "@/integrations/supabase/service-key.server";
import { LABEL_STORE_SEGMENT, isSignedProducer, producerSlug } from "./beat-store";

/** The bucket a producer's own beat files sit in: the preview is the one file the demo may stream. */
const PRODUCER_BEAT_BUCKET = "producer-beats";
import {
  BEAT_FILES,
  beatDownloadFiles,
  beatFileKeyAllowed,
  type BeatFileKind,
} from "./beat-delivery";
import { canTransitionOffer, checkOffer } from "./beat-offers";
import type { ShopTier } from "./beat-sales";
import {
  BEAT_PLATFORM_FEE_BPS,
  BEAT_TIER_LABELS,
  JOURNAL_MEMO_BUCKET,
  JOURNAL_THEMES,
  SHARE_TOTAL,
  dealStatusLabel,
  emptyLyrics,
  journalTitle,
  legacyJournalTitle,
  lyricsSearchText,
  normalizeDemo,
  normalizeLyrics,
  statusMeta,
  weekdayIndexFromStored,
  weekdayLetterFromIndex,
  type BeatTier,
  type DealStatus,
  type LyricsDoc,
  type SongStatus,
} from "./journal";
import { payoutStatusLabel, producerShareCents } from "./payouts";

/**
 * The database side of the journal, deal room and beat store. Auth and Stripe live one layer up in
 * journal.functions.ts; every function here assumes the caller already checked who is asking, and still checks the
 * membership it needs before reading or writing a row. Nothing here imports React, so the flows can be tested against a
 * project directly.
 */
export type Db = SupabaseClient<JournalDatabase>;

export type MemoView = {
  id: string;
  label: string;
  durationSec: number;
  createdAt: string;
  url: string | null;
};

export type SongSummary = {
  id: string;
  title: string;
  musicalKey: string;
  bpm: number | null;
  status: string;
  dateStamp: string;
  dateCircleDay: string | null;
  updatedAt: string;
  snippet: string;
  collaborators: string[];
  canEdit: boolean;
  isOwner: boolean;
  ownerName: string;
};

export type StickerView = {
  id: string;
  stickerAsset: string;
  posX: number;
  posY: number;
  rotation: number;
  scale: number;
  songId: string | null;
  targetLocation: string;
};

export type CoverView = {
  book: { id: string; title: string; theme: string };
  owned: SongSummary[];
  shared: SongSummary[];
  stickers: StickerView[];
};

export type VersionView = {
  id: string;
  createdAt: string;
  authorId: string;
  authorName: string;
};

export type CommentView = {
  id: string;
  userId: string;
  authorName: string;
  blockIndex: number;
  text: string;
  createdAt: string;
};

export type CollaboratorView = {
  id: string;
  legalName: string;
  email: string;
  proposedShare: number;
  permission: string;
  status: string;
  inviteToken: string;
};

export type DealMessageView = {
  id: string;
  senderId: string;
  senderName: string;
  action: string;
  amountCents: number | null;
  licenseType: string | null;
  note: string;
  createdAt: string;
};

export type DealView = {
  id: string;
  songId: string;
  songTitle: string;
  songwriterId: string;
  songwriterName: string;
  producerId: string | null;
  producerEmail: string;
  producerName: string;
  licenseType: string;
  licenseLabel: string;
  offerCents: number;
  proposedById: string;
  status: string;
  statusLabel: string;
  shareLyrics: boolean;
  shareMemo: boolean;
  shareKeyBpm: boolean;
  stems: string[];
  messages: DealMessageView[];
  lyrics: LyricsDoc | null;
  musicalKey: string;
  bpm: number | null;
  memoUrl: string | null;
  isSongwriter: boolean;
  isProducer: boolean;
  /** What the producer is owed after the platform fee, and where that payout stands. */
  payoutCents: number;
  payoutStatus: string;
  payoutStatusLabel: string;
  paidOutAt: string | null;
};

export type SongPage = {
  song: SongSummary & {
    bookId: string;
    lyrics: LyricsDoc;
    scratchpad: string;
    reminderAt: string | null;
    theme: string;
  };
  /** The demo: the beat or piano loop it started from, and the stems the member recorded over it. */
  demo: DemoView;
  memos: MemoView[];
  versions: VersionView[];
  comments: CommentView[];
  collaborators: CollaboratorView[];
  stickers: StickerView[];
  deal: DealView | null;
  canEdit: boolean;
  isOwner: boolean;
};

export type BeatView = {
  id: string;
  producerId: string;
  producerName: string;
  title: string;
  musicalKey: string;
  bpm: number | null;
  genre: string;
  previewUrl: string | null;
  taggedPreview: boolean;
  nonExclusiveCents: number;
  trackoutCents: number;
  exclusiveCents: number;
  requireBuyerProIpi: boolean;
  isPublished: boolean;
  isMine: boolean;
  createdAt: string;
  /** Its own public address and art (20261207210000_public-beats.sql). */
  slug: string;
  /** Which store it sits on: the label's shelf shows only `cta_label` beats, and a shelf link needs the slug. */
  ownerSlug: string;
  storeOwnerType: "cta_label" | "independent";
  /** What the row sells (founder, 2026-12-12). Beat Hub and Studio -> BEAT STORE draw the `beat` rows alone. */
  itemType: "beat" | "merch" | "pack";
  shareUrl: string;
  coverUrl: string | null;
  isPublic: boolean;
  /** What a buyer would actually receive. Booleans only: the keys stay on the server. */
  hasMp3: boolean;
  hasWav: boolean;
  hasTrackout: boolean;
};

export type OrderView = {
  id: string;
  beatId: string;
  beatTitle: string;
  tier: string;
  amountCents: number;
  legalName: string;
  paidAt: string | null;
  createdAt: string;
  buyerIsMe: boolean;
  shareCents: number;
  payoutStatus: string;
  paidOutAt: string | null;
};

const ONE_HOUR = 60 * 60;

export function journalDb(client: SupabaseClient): Db {
  return client as unknown as Db;
}

async function signed(
  db: Db,
  bucket: string,
  key: string,
  seconds = ONE_HOUR,
): Promise<string | null> {
  if (!key) return null;
  const { data } = await db.storage.from(bucket).createSignedUrl(key, seconds);
  return data?.signedUrl ?? null;
}

/**
 * A store beat's preview, as a signed listen link for the demo's reference lane. Only the beat's own row is read, and only
 * the preview key is signed, so the master files stay private.
 */
async function beatPreviewUrl(db: Db, beatId: string): Promise<string | null> {
  const { data } = await db
    .from("producer_beats")
    .select("preview_r2_key")
    .eq("id", beatId)
    .maybeSingle();
  const key = (data as { preview_r2_key?: string | null } | null)?.preview_r2_key ?? "";
  return signed(db, PRODUCER_BEAT_BUCKET, key);
}

/** The profile name behind an account, so a song shows a writer rather than an id. */
const nameCache = new Map<string, string>();

export async function displayName(db: Db, userId: string): Promise<string> {
  const cached = nameCache.get(userId);
  if (cached) return cached;
  const { data } = await db
    .from("profiles")
    .select("stage_name, legal_name")
    .eq("id", userId)
    .maybeSingle();
  const row = data as { stage_name?: string | null; legal_name?: string | null } | null;
  const name = row?.stage_name?.trim() || row?.legal_name?.trim() || "A Came Through writer";
  nameCache.set(userId, name);
  return name;
}

async function accountEmail(db: Db, userId: string): Promise<string> {
  const { data } = await db.auth.admin.getUserById(userId);
  return data.user?.email ?? "";
}

/**
 * The name a default title is made from: the artist's own stage name, never an email and never the generic
 * "A Came Through writer" a shared page falls back to (founder, 2026-12-07 co-writer pass: a brand-new account with no
 * stage name opened a book called "A Came Through writer Hits").
 */
async function titleArtistName(db: Db, userId: string, passed?: string): Promise<string> {
  const clean = passed?.trim() ?? "";
  if (clean && !clean.includes("@") && clean !== "A Came Through writer") return clean;
  const { data } = await db.from("profiles").select("stage_name").eq("id", userId).maybeSingle();
  return (data as { stage_name?: string | null } | null)?.stage_name?.trim() ?? "";
}

/** The one book a member has. The first visit creates it with the possessive title they can rename. */
export async function ensureBook(
  db: Db,
  userId: string,
  artistName?: string,
): Promise<{ id: string; title: string; theme: string }> {
  const { data: existing } = await db
    .from("journal_books")
    .select("id, title, theme")
    .eq("user_id", userId)
    .maybeSingle();
  if (existing) {
    // A book made by the first build keeps its "…'s Songwriting Journal" title until it is renamed onto "<Artist> Hits",
    // and a book named after the generic writer fallback is repaired once.
    if (/^(My Songwriting Journal|.*(?:’|')s? Songwriting Journal)$/.test(existing.title)) {
      const fallback = artistName?.trim() || (await displayName(db, userId));
      if (existing.title === legacyJournalTitle(fallback)) {
        const next = journalTitle(await titleArtistName(db, userId, artistName));
        const { error } = await db
          .from("journal_books")
          .update({ title: next })
          .eq("id", existing.id);
        if (!error) return { ...existing, title: next };
      }
    } else if (existing.title === journalTitle("A Came Through writer")) {
      const next = journalTitle(await titleArtistName(db, userId, artistName));
      const { error } = await db
        .from("journal_books")
        .update({ title: next })
        .eq("id", existing.id);
      if (!error) return { ...existing, title: next };
    }
    return existing;
  }
  const fallback = await titleArtistName(db, userId, artistName);
  const { data, error } = await db
    .from("journal_books")
    .insert({ user_id: userId, title: journalTitle(fallback), theme: JOURNAL_THEMES[0].id })
    .select("id, title, theme")
    .single();
  if (error || !data) {
    // Two first loads can race on the unique user_id; the loser reads the winner's row.
    const { data: again } = await db
      .from("journal_books")
      .select("id, title, theme")
      .eq("user_id", userId)
      .maybeSingle();
    if (again) return again;
    throw new Error("Couldn't open your journal. Try again.");
  }
  return data;
}

type Access = "owner" | "edit" | "view" | "none";

/** The most rows one book read asks for: every page of the book, not the database's own default page. */
const PAGE_ROWS = 1000;

async function accessTo(
  db: Db,
  songId: string,
  userId: string,
): Promise<{ song: JournalSong; ownerId: string; access: Access }> {
  const { data: song, error } = await db
    .from("journal_songs")
    .select("*")
    .eq("id", songId)
    .maybeSingle();
  if (error || !song) throw new Error("That song isn't in your journal.");
  const { data: book } = await db
    .from("journal_books")
    .select("user_id")
    .eq("id", song.book_id)
    .maybeSingle();
  if (!book) throw new Error("That song's journal has been removed.");
  if (book.user_id === userId) return { song, ownerId: book.user_id, access: "owner" };
  const { data: invite } = await db
    .from("journal_collaborators")
    .select("permission")
    .eq("song_id", songId)
    .eq("invitee_user_id", userId)
    .eq("status", "accepted")
    .maybeSingle();
  return {
    song,
    ownerId: book.user_id,
    access: invite ? (invite.permission === "edit" ? "edit" : "view") : "none",
  };
}

export async function requireSong(
  db: Db,
  userId: string,
  songId: string,
  level: "view" | "edit" | "owner" = "view",
) {
  const found = await accessTo(db, songId, userId);
  const rank: Record<Access, number> = { none: 0, view: 1, edit: 2, owner: 3 };
  if (rank[found.access] < rank[level])
    throw new Error(
      level === "owner"
        ? "Only the songwriter who owns this page can do that."
        : found.access === "none"
          ? "This page is only open to its writers."
          : "Your invite lets you view and comment, not edit the lyrics.",
    );
  return found;
}

function summary(
  row: JournalSong,
  collaborators: string[],
  ownerName: string,
  canEdit: boolean,
  isOwner: boolean,
): SongSummary {
  return {
    id: row.id,
    title: row.title,
    musicalKey: row.musical_key,
    bpm: row.bpm,
    status: row.status,
    dateStamp: row.date_stamp,
    dateCircleDay: row.date_circle_day,
    updatedAt: row.updated_at,
    snippet: lyricsSearchText(row.lyrics_json)
      .replace(/\[\w[\w-]*\]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120),
    collaborators,
    canEdit,
    isOwner,
    ownerName,
  };
}

/** The cover: this member's songs, the songs shared with them, and the decals on the leather. */
export async function readCover(db: Db, userId: string, artistName?: string): Promise<CoverView> {
  const book = await ensureBook(db, userId, artistName);
  const ownerName = await displayName(db, userId);
  // Every page the book holds. A read without a limit stops at the database's own page size (1000 rows, and a smaller
  // default where it is set), so a full book would lose its oldest pages with no word (founder, 2026-12-11).
  const { data: ownedRows } = await db
    .from("journal_songs")
    .select("*")
    .eq("book_id", book.id)
    .order("updated_at", { ascending: false })
    .limit(PAGE_ROWS);
  const owned = (ownedRows ?? []) as JournalSong[];

  const { data: invites } = await db
    .from("journal_collaborators")
    .select("song_id, permission")
    .eq("invitee_user_id", userId)
    .eq("status", "accepted");
  const sharedIds = [...new Set(((invites ?? []) as { song_id: string }[]).map((i) => i.song_id))];
  const sharedRows = sharedIds.length
    ? (
        await db
          .from("journal_songs")
          .select("*")
          .in("id", sharedIds)
          .order("updated_at", { ascending: false })
      ).data
    : [];
  const shared = (sharedRows ?? []) as JournalSong[];

  const allIds = [...owned, ...shared].map((s) => s.id);
  const team = new Map<string, string[]>();
  if (allIds.length) {
    const { data } = await db
      .from("journal_collaborators")
      .select("song_id, legal_name, status")
      .in("song_id", allIds);
    for (const row of (data ?? []) as { song_id: string; legal_name: string; status: string }[]) {
      const list = team.get(row.song_id) ?? [];
      list.push(row.status === "accepted" ? row.legal_name : `${row.legal_name} (invited)`);
      team.set(row.song_id, list);
    }
  }

  const { data: stickerRows } = await db
    .from("journal_stickers")
    .select("*")
    .eq("book_id", book.id)
    .order("created_at")
    .limit(PAGE_ROWS);
  const stickers = ((stickerRows ?? []) as JournalStickerRow[]).map((s) => ({
    id: s.id,
    stickerAsset: s.sticker_asset,
    posX: Number(s.pos_x),
    posY: Number(s.pos_y),
    rotation: Number(s.rotation),
    scale: Number(s.scale),
    songId: s.song_id,
    targetLocation: s.target_location,
  }));

  return {
    book,
    owned: owned.map((s) => summary(s, team.get(s.id) ?? [], ownerName, true, true)),
    shared: shared.map((s) =>
      summary(
        s,
        team.get(s.id) ?? [],
        "Shared with you",
        (invites ?? []).some(
          (i) =>
            (i as { song_id: string; permission: string }).song_id === s.id &&
            (i as { permission: string }).permission === "edit",
        ),
        false,
      ),
    ),
    stickers,
  };
}

export async function renameBook(db: Db, userId: string, title: string) {
  const clean = title.trim().slice(0, 120);
  if (!clean) throw new Error("Add a title for the journal.");
  const book = await ensureBook(db, userId);
  const { error } = await db.from("journal_books").update({ title: clean }).eq("id", book.id);
  if (error) throw new Error("Couldn't rename the journal. Try again.");
  return { title: clean };
}

export async function setTheme(db: Db, userId: string, theme: string) {
  if (!JOURNAL_THEMES.some((t) => t.id === theme))
    throw new Error("That cover isn't one of the four.");
  const book = await ensureBook(db, userId);
  const { error } = await db.from("journal_books").update({ theme }).eq("id", book.id);
  if (error) throw new Error("Couldn't change the cover. Try again.");
  return { theme };
}

export async function createSong(
  db: Db,
  userId: string,
  input: { title?: string; musicalKey?: string; bpm?: number | null; status?: SongStatus },
) {
  const book = await ensureBook(db, userId);
  const { data, error } = await db
    .from("journal_songs")
    .insert({
      book_id: book.id,
      title: (input.title ?? "").trim().slice(0, 120),
      musical_key: (input.musicalKey ?? "").trim().slice(0, 20),
      bpm: input.bpm ?? null,
      status: input.status ?? "Idea",
      lyrics_json: emptyLyrics(),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("Couldn't start that page. Try again.");
  await db.from("journal_song_versions").insert({
    song_id: data.id,
    author_id: userId,
    lyrics_snapshot: emptyLyrics(),
  });
  return { id: data.id as string };
}

export async function saveSong(
  db: Db,
  userId: string,
  input: {
    id: string;
    title: string;
    musicalKey: string;
    bpm: number | null;
    status: string;
    dateStamp: string;
    dateCircleDay: string | null;
    lyrics: LyricsDoc;
    scratchpad: string;
  },
) {
  const found = await requireSong(db, userId, input.id, "edit");
  const lyrics = normalizeLyrics(input.lyrics);
  const changed = JSON.stringify(lyrics) !== JSON.stringify(found.song.lyrics_json);
  const patch = {
    title: input.title.trim().slice(0, 120),
    musical_key: input.musicalKey.trim().slice(0, 20),
    bpm: input.bpm,
    status: statusMeta(input.status).id,
    date_stamp: /^\d{4}-\d{2}-\d{2}$/.test(input.dateStamp)
      ? input.dateStamp
      : found.song.date_stamp,
    lyrics_json: lyrics,
    scratchpad_notes: input.scratchpad.slice(0, 20000),
    // The page records the beat it was written on and whether that beat's license is cleared (founder, 2026-12-09), so
    // the link survives a pick and the export knows what it may hand over. An uploaded beat keeps the page's record.
    ...(lyrics.demo?.bed?.kind === "beat" && lyrics.demo.bed.beatId
      ? {
          beat_id: lyrics.demo.bed.beatId,
          ...(lyrics.demo.bed.producerId ? { producer_id: lyrics.demo.bed.producerId } : {}),
          license_status: lyrics.demo.bed.licenseStatus ?? "unlicensed_draft",
        }
      : {}),
  };
  const { error } = await db
    .from("journal_songs")
    .update({ ...patch, date_circle_day: input.dateCircleDay })
    .eq("id", input.id);
  // The first build's column only accepts one letter, so it cannot tell Tuesday from Thursday ("T"). Until the widening
  // migration is applied, a refused day falls back to its letter and the rest of the page still saves.
  const dayRefused =
    !!error && error.code === "23514" && /date_circle_day/.test(error.message ?? "");
  if (dayRefused) {
    const { error: fallback } = await db
      .from("journal_songs")
      .update({
        ...patch,
        date_circle_day: weekdayLetterFromIndex(weekdayIndexFromStored(input.dateCircleDay)),
      })
      .eq("id", input.id);
    if (fallback) throw new Error("Couldn't save the page. Try again.");
  } else if (error) {
    throw new Error("Couldn't save the page. Try again.");
  }
  if (changed) {
    await db.from("journal_song_versions").insert({
      song_id: input.id,
      author_id: userId,
      lyrics_snapshot: lyrics,
    });
  }
  return { savedAt: new Date().toISOString(), versioned: changed };
}

export async function readPage(db: Db, userId: string, songId: string): Promise<SongPage> {
  const { song, ownerId, access } = await requireSong(db, userId, songId, "view");
  const { data: book } = await db
    .from("journal_books")
    .select("theme")
    .eq("id", song.book_id)
    .maybeSingle();

  const [collabRes, commentRes, versionRes, memoRes, dealRes, stickerRes] = await Promise.all([
    db.from("journal_collaborators").select("*").eq("song_id", songId).order("created_at"),
    db.from("journal_comments").select("*").eq("song_id", songId).order("created_at"),
    db
      .from("journal_song_versions")
      .select("*")
      .eq("song_id", songId)
      .order("created_at", { ascending: false }),
    db.from("journal_voice_memos").select("*").eq("song_id", songId).order("created_at"),
    db
      .from("producer_deals")
      .select("*")
      .eq("song_id", songId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("journal_stickers")
      .select("*")
      .eq("song_id", songId)
      .eq("target_location", "page")
      .order("created_at"),
  ]);

  const collaborators = ((collabRes.data ?? []) as JournalCollaborator[]).map((c) => ({
    id: c.id,
    legalName: c.legal_name,
    email: c.email,
    proposedShare: Number(c.proposed_share),
    permission: c.permission,
    status: c.status,
    inviteToken: c.invite_token,
  }));

  const names = new Map<string, string>();
  const ids = [
    ...new Set([
      ...((versionRes.data ?? []) as { author_id: string }[]).map((v) => v.author_id),
      ...((commentRes.data ?? []) as { user_id: string }[]).map((c) => c.user_id),
    ]),
  ];
  await Promise.all(ids.map(async (id) => names.set(id, await displayName(db, id))));

  const memos: MemoView[] = await Promise.all(
    (
      (memoRes.data ?? []) as {
        id: string;
        label: string;
        r2_key: string;
        duration_sec: number;
        created_at: string;
      }[]
    ).map(async (m) => ({
      id: m.id,
      label: m.label,
      durationSec: m.duration_sec,
      createdAt: m.created_at,
      url: access === "none" ? null : await signed(db, JOURNAL_MEMO_BUCKET, m.r2_key),
    })),
  );

  // A demo's beat and stems live in the private memo bucket; anyone who can read the page gets a signed listen link.
  const demoDoc = normalizeDemo((song.lyrics_json as { demo?: unknown } | null)?.demo);
  const demo: DemoView = {
    bed: demoDoc.bed,
    // A beat picked from the store (founder, 2026-12-09) has no key of its own: its audio is the producer's own preview
    // in the beat bucket, handed out as a signed listen link so the demo can decode it (a public shelf never streams
    // one). A beat uploaded to the page keeps its signed link, and the preview URL is the last fallback.
    bedUrl:
      demoDoc.bed?.kind === "beat"
        ? demoDoc.bed.key
          ? await signed(db, JOURNAL_MEMO_BUCKET, demoDoc.bed.key)
          : demoDoc.bed.beatId
            ? ((await beatPreviewUrl(db, demoDoc.bed.beatId)) ?? demoDoc.bed.previewUrl ?? null)
            : (demoDoc.bed.previewUrl ?? null)
        : null,
    stems: await Promise.all(
      demoDoc.stems.map(async (stem) => ({
        ...stem,
        url: await signed(db, JOURNAL_MEMO_BUCKET, stem.key),
      })),
    ),
    songLicenseStatus:
      (song as { license_status?: string | null }).license_status === "licensed" ? "licensed" : "unlicensed_draft",
  };
  // The license the page recorded travels with the bed, so the next save keeps it instead of writing the draft again.
  if (demo.bed?.kind === "beat" && demo.bed.beatId) {
    demo.bed = { ...demo.bed, licenseStatus: demo.songLicenseStatus };
  }

  let deal: DealView | null = null;
  if (dealRes.data) {
    deal = await buildDeal(db, userId, dealRes.data as ProducerDeal);
  }

  const ownerName = await displayName(db, ownerId);
  return {
    song: {
      ...summary(
        song,
        collaborators.map((c) => c.legalName),
        ownerName,
        access !== "view",
        access === "owner",
      ),
      bookId: song.book_id,
      lyrics: normalizeLyrics(song.lyrics_json),
      scratchpad: song.scratchpad_notes,
      reminderAt: song.reminder_at,
      theme: (book as { theme?: string } | null)?.theme ?? JOURNAL_THEMES[0].id,
    },
    demo,
    memos,
    versions: (
      (versionRes.data ?? []) as { id: string; created_at: string; author_id: string }[]
    ).map((v) => ({
      id: v.id,
      createdAt: v.created_at,
      authorId: v.author_id,
      authorName: names.get(v.author_id) ?? "A writer",
    })),
    comments: (
      (commentRes.data ?? []) as {
        id: string;
        user_id: string;
        block_index: number;
        comment_text: string;
        created_at: string;
      }[]
    ).map((c) => ({
      id: c.id,
      userId: c.user_id,
      authorName: names.get(c.user_id) ?? "A writer",
      blockIndex: c.block_index,
      text: c.comment_text,
      createdAt: c.created_at,
    })),
    collaborators,
    stickers: ((stickerRes.data ?? []) as JournalStickerRow[]).map((s) => ({
      id: s.id,
      stickerAsset: s.sticker_asset,
      posX: Number(s.pos_x),
      posY: Number(s.pos_y),
      rotation: Number(s.rotation),
      scale: Number(s.scale),
      songId: s.song_id,
      targetLocation: s.target_location,
    })),
    deal,
    canEdit: access === "owner" || access === "edit",
    isOwner: access === "owner",
  };
}

export async function deleteSong(db: Db, userId: string, songId: string) {
  await requireSong(db, userId, songId, "owner");
  const { error } = await db.from("journal_songs").delete().eq("id", songId);
  if (error) throw new Error("Couldn't remove that page. Try again.");
  return { ok: true as const };
}

export async function setReminder(
  db: Db,
  userId: string,
  songId: string,
  reminderAt: string | null,
) {
  await requireSong(db, userId, songId, "edit");
  const { error } = await db
    .from("journal_songs")
    .update({ reminder_at: reminderAt })
    .eq("id", songId);
  if (error) throw new Error("Couldn't set that reminder. Try again.");
  return { reminderAt };
}

export async function addMemo(
  db: Db,
  userId: string,
  input: { songId: string; label: string; key: string; durationSec: number },
) {
  await requireSong(db, userId, input.songId, "edit");
  if (!input.key.startsWith(`${userId}/`)) throw new Error("That file isn't yours to attach.");
  const { error } = await db.from("journal_voice_memos").insert({
    song_id: input.songId,
    user_id: userId,
    label: input.label.trim().slice(0, 80),
    r2_key: input.key,
    duration_sec: Math.min(600, Math.max(0, Math.round(input.durationSec))),
  });
  if (error) {
    if ((error.message ?? "").includes("three voice memos")) throw new Error(error.message);
    throw new Error("Couldn't save that memo. Try again.");
  }
  return { ok: true as const };
}

export async function deleteMemo(db: Db, userId: string, memoId: string) {
  const { data: memo } = await db
    .from("journal_voice_memos")
    .select("id, user_id, r2_key")
    .eq("id", memoId)
    .maybeSingle();
  if (!memo || memo.user_id !== userId) throw new Error("That memo isn't yours.");
  await db.storage.from(JOURNAL_MEMO_BUCKET).remove([memo.r2_key]);
  const { error } = await db.from("journal_voice_memos").delete().eq("id", memoId);
  if (error) throw new Error("Couldn't remove that memo. Try again.");
  return { ok: true as const };
}

export async function addComment(
  db: Db,
  userId: string,
  input: { songId: string; blockIndex: number; text: string },
) {
  await requireSong(db, userId, input.songId, "view");
  const text = input.text.trim().slice(0, 2000);
  if (!text) throw new Error("Write a note first.");
  const { error } = await db.from("journal_comments").insert({
    song_id: input.songId,
    user_id: userId,
    block_index: Math.max(0, Math.round(input.blockIndex)),
    comment_text: text,
  });
  if (error) throw new Error("Couldn't post that note. Try again.");
  return { ok: true as const };
}

export async function createJournalInvite(
  db: Db,
  userId: string,
  input: {
    songId: string;
    legalName: string;
    email: string;
    share: number;
    permission: "edit" | "comment_only";
  },
) {
  await requireSong(db, userId, input.songId, "owner");
  const token = `${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().slice(0, 8)}`;
  const { data, error } = await db
    .from("journal_collaborators")
    .insert({
      song_id: input.songId,
      inviter_id: userId,
      legal_name: input.legalName.trim().slice(0, 120),
      email: input.email.toLowerCase(),
      proposed_share: Math.min(100, Math.max(0, input.share)),
      permission: input.permission,
      invite_token: token,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error("Couldn't create that invite. Try again.");
  return data as JournalCollaborator;
}

export async function inviteByToken(db: Db, token: string) {
  const { data: invite } = await db
    .from("journal_collaborators")
    .select("*")
    .eq("invite_token", token)
    .maybeSingle();
  if (!invite) throw new Error("That invite link has expired or was withdrawn.");
  const { data: song } = await db
    .from("journal_songs")
    .select("id, title, book_id")
    .eq("id", invite.song_id)
    .maybeSingle();
  if (!song) throw new Error("That song is no longer in the journal.");
  const { data: book } = await db
    .from("journal_books")
    .select("user_id")
    .eq("id", song.book_id)
    .maybeSingle();
  if (!book) throw new Error("That journal is no longer available.");
  return {
    id: invite.id,
    songId: song.id,
    songTitle: song.title || "Untitled",
    artistName: await displayName(db, book.user_id),
    legalName: invite.legal_name,
    email: invite.email,
    permission: invite.permission,
    share: Number(invite.proposed_share),
    status: invite.status,
  };
}

export async function acceptJournalInviteToken(db: Db, userId: string, token: string) {
  const { data: invite } = await db
    .from("journal_collaborators")
    .select("*")
    .eq("invite_token", token)
    .maybeSingle();
  if (!invite) throw new Error("That invite link has expired or was withdrawn.");
  if (invite.status === "accepted" && invite.invitee_user_id && invite.invitee_user_id !== userId)
    throw new Error("That invite has already been accepted.");
  const { error } = await db
    .from("journal_collaborators")
    .update({ invitee_user_id: userId, status: "accepted" })
    .eq("id", invite.id);
  if (error) throw new Error("Couldn't join that song. Try again.");
  const { data: song } = await db
    .from("journal_songs")
    .select("status")
    .eq("id", invite.song_id)
    .maybeSingle();
  if (song && ["Idea", "In Progress"].includes(song.status)) {
    await db.from("journal_songs").update({ status: "Collab Active" }).eq("id", invite.song_id);
  }
  return { songId: invite.song_id as string };
}

export async function removeCollaborator(db: Db, userId: string, collaboratorId: string) {
  const { data: row } = await db
    .from("journal_collaborators")
    .select("id, song_id, inviter_id")
    .eq("id", collaboratorId)
    .maybeSingle();
  if (!row || row.inviter_id !== userId)
    throw new Error("Only the songwriter who invited them can remove them.");
  const { error } = await db.from("journal_collaborators").delete().eq("id", collaboratorId);
  if (error) throw new Error("Couldn't remove that collaborator. Try again.");
  return { ok: true as const };
}

/**
 * Changes a co-writer's proposed share later (founder, 2026-12-07): a page that started with two writers can gain a
 * third, and the owner needs to move the numbers without deleting and re-inviting anyone. Only the writer who invited
 * them may change it, and the collaborators can never add up to more than the whole song.
 */
export async function updateCollaboratorShare(
  db: Db,
  userId: string,
  input: { collaboratorId: string; share: number },
) {
  const { data: row } = await db
    .from("journal_collaborators")
    .select("id, song_id, inviter_id")
    .eq("id", input.collaboratorId)
    .maybeSingle();
  if (!row || row.inviter_id !== userId)
    throw new Error("Only the songwriter who invited them can change their share.");
  const share = Math.round(input.share * 10) / 10;
  if (!Number.isFinite(share) || share < 0 || share > SHARE_TOTAL)
    throw new Error(`A share is between 0 and ${SHARE_TOTAL}%.`);
  const { data: others } = await db
    .from("journal_collaborators")
    .select("id, proposed_share")
    .eq("song_id", row.song_id)
    .neq("id", input.collaboratorId);
  const used = ((others ?? []) as { proposed_share: number }[]).reduce(
    (total, c) => total + Number(c.proposed_share),
    0,
  );
  const rounded = Math.round(used * 10) / 10;
  if (used + share > SHARE_TOTAL + 0.001)
    throw new Error(
      `The other writers already hold ${rounded}%. That leaves ${Math.round((SHARE_TOTAL - rounded) * 10) / 10}% for this writer.`,
    );
  const { error } = await db
    .from("journal_collaborators")
    .update({ proposed_share: share })
    .eq("id", input.collaboratorId);
  if (error) throw new Error("Couldn't change that share. Try again.");
  return { share };
}

export async function saveSticker(
  db: Db,
  userId: string,
  input: {
    id?: string | undefined;
    songId?: string | null | undefined;
    stickerAsset: string;
    targetLocation: "cover" | "page";
    posX: number;
    posY: number;
    rotation: number;
    scale: number;
  },
) {
  const book = await ensureBook(db, userId);
  const payload = {
    book_id: book.id,
    song_id: input.songId ?? null,
    sticker_asset: input.stickerAsset.slice(0, 160),
    target_location: input.targetLocation,
    pos_x: Math.min(100, Math.max(0, input.posX)),
    pos_y: Math.min(100, Math.max(0, input.posY)),
    rotation: input.rotation,
    scale: Math.min(4, Math.max(0.2, input.scale)),
  };
  if (input.id) {
    const { data: existing } = await db
      .from("journal_stickers")
      .select("book_id")
      .eq("id", input.id)
      .maybeSingle();
    if (existing && existing.book_id !== book.id)
      throw new Error("That sticker isn't on your journal.");
    if (existing) {
      const { error } = await db.from("journal_stickers").update(payload).eq("id", input.id);
      if (error) throw new Error("Couldn't save that sticker. Try again.");
      return { id: input.id };
    }
    // The sticker layer names a new decal with its own UUID; that id becomes the row's id, so later drags update it.
    const { error } = await db.from("journal_stickers").insert({ ...payload, id: input.id });
    if (error) throw new Error("Couldn't place that sticker. Try again.");
    return { id: input.id };
  }
  const { data, error } = await db.from("journal_stickers").insert(payload).select("id").single();
  if (error || !data) throw new Error("Couldn't place that sticker. Try again.");
  return { id: data.id as string };
}

export async function deleteSticker(db: Db, userId: string, id: string) {
  const book = await ensureBook(db, userId);
  const { error } = await db.from("journal_stickers").delete().eq("id", id).eq("book_id", book.id);
  if (error) throw new Error("Couldn't remove that sticker. Try again.");
  return { ok: true as const };
}

/** Everyone with a piece of the song, for the split-sheet handoff. The caller gates this on the plan. */
export async function splitWriters(db: Db, userId: string, songId: string) {
  const { song, ownerId } = await requireSong(db, userId, songId, "owner");
  const ownerName = await displayName(db, ownerId);
  const email = await accountEmail(db, ownerId);
  const { data } = await db
    .from("journal_collaborators")
    .select("legal_name, email, proposed_share, status")
    .eq("song_id", songId)
    .order("created_at");
  const writers = [
    { name: ownerName, email, share: 100, role: "Songwriter" },
    ...(
      (data ?? []) as {
        legal_name: string;
        email: string;
        proposed_share: number;
        status: string;
      }[]
    ).map((c) => ({
      name: c.legal_name,
      email: c.email,
      share: Number(c.proposed_share),
      role: "Co-writer",
    })),
  ];
  const total = writers.reduce((n, w) => n + w.share, 0);
  if (writers.length > 1) writers[0]!.share = Math.max(0, writers[0]!.share - total + 100);
  return { songTitle: song.title || "Untitled", writers };
}

// ------------------------------------------------------------------ producer deals

function licenseLabel(value: string): string {
  if (value === "limited_non_exclusive") return "Limited non-exclusive";
  if (value === "exclusive") return "Exclusive";
  return "Non-exclusive";
}

async function buildDeal(db: Db, userId: string, row: ProducerDeal): Promise<DealView> {
  const { data: song } = await db
    .from("journal_songs")
    .select("id, title, musical_key, bpm, lyrics_json")
    .eq("id", row.song_id)
    .maybeSingle();
  const { data: messages } = await db
    .from("producer_deal_messages")
    .select("*")
    .eq("deal_id", row.id)
    .order("created_at");
  const messageRows = (messages ?? []) as ProducerDealMessage[];
  const senderIds = [...new Set(messageRows.map((m) => m.sender_id))];
  const names = new Map<string, string>();
  await Promise.all(
    [
      ...new Set([row.songwriter_id, ...(row.producer_id ? [row.producer_id] : []), ...senderIds]),
    ].map(async (id) => names.set(id, await displayName(db, id))),
  );
  const isSongwriter = row.songwriter_id === userId;
  const isProducer = row.producer_id === userId;
  const eligible = isSongwriter || isProducer;

  let memoUrl: string | null = null;
  if (row.share_memo && eligible) {
    const { data: memo } = await db
      .from("journal_voice_memos")
      .select("r2_key")
      .eq("song_id", row.song_id)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (memo) memoUrl = await signed(db, JOURNAL_MEMO_BUCKET, memo.r2_key);
  }

  return {
    id: row.id,
    songId: row.song_id,
    songTitle: (song as { title?: string } | null)?.title || "Untitled",
    songwriterId: row.songwriter_id,
    songwriterName: names.get(row.songwriter_id) ?? "The songwriter",
    producerId: row.producer_id,
    producerEmail: row.producer_email,
    producerName: row.producer_id
      ? (names.get(row.producer_id) ?? row.producer_email)
      : row.producer_email,
    licenseType: row.license_type,
    licenseLabel: licenseLabel(row.license_type),
    offerCents: row.current_offer_cents,
    proposedById: row.proposed_by_id,
    status: row.status,
    statusLabel: dealStatusLabel(row.status),
    shareLyrics: row.share_lyrics,
    shareMemo: row.share_memo,
    shareKeyBpm: row.share_key_bpm,
    stems: Array.isArray(row.delivered_r2_keys) ? (row.delivered_r2_keys as string[]) : [],
    messages: messageRows.map((m) => ({
      id: m.id,
      senderId: m.sender_id,
      senderName: names.get(m.sender_id) ?? "A party",
      action: m.action_type,
      amountCents: m.amount_cents,
      licenseType: m.license_type,
      note: m.note,
      createdAt: m.created_at,
    })),
    lyrics:
      row.share_lyrics && eligible
        ? normalizeLyrics((song as { lyrics_json?: unknown } | null)?.lyrics_json)
        : null,
    musicalKey: row.share_key_bpm
      ? ((song as { musical_key?: string } | null)?.musical_key ?? "")
      : "",
    bpm: row.share_key_bpm ? ((song as { bpm?: number | null } | null)?.bpm ?? null) : null,
    memoUrl,
    isSongwriter,
    isProducer,
    payoutCents: producerShareCents(row.current_offer_cents, row.platform_fee_bps),
    payoutStatus: row.payout_status ?? "unpaid",
    payoutStatusLabel: payoutStatusLabel(row.payout_status ?? "unpaid"),
    paidOutAt: row.paid_out_at ?? null,
  };
}

export async function createDeal(
  db: Db,
  userId: string,
  input: {
    songId: string;
    producerEmail: string;
    licenseType: string;
    offerCents: number;
    shareLyrics: boolean;
    shareMemo: boolean;
    shareKeyBpm: boolean;
  },
): Promise<ProducerDeal> {
  await requireSong(db, userId, input.songId, "owner");
  const { data, error } = await db
    .from("producer_deals")
    .insert({
      song_id: input.songId,
      songwriter_id: userId,
      producer_email: input.producerEmail.toLowerCase(),
      invite_token: `deal-${crypto.randomUUID()}`,
      license_type: input.licenseType,
      current_offer_cents: Math.max(0, Math.round(input.offerCents)),
      proposed_by_id: userId,
      share_lyrics: input.shareLyrics,
      share_memo: input.shareMemo,
      share_key_bpm: input.shareKeyBpm,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error("Couldn't open the deal room. Try again.");
  await db.from("producer_deal_messages").insert({
    deal_id: data.id,
    sender_id: userId,
    action_type: "offer",
    amount_cents: data.current_offer_cents,
    license_type: data.license_type,
    note: "The first offer is on the table.",
  });
  return data;
}

export async function dealByToken(db: Db, token: string) {
  const { data } = await db
    .from("producer_deals")
    .select("*")
    .eq("invite_token", token)
    .maybeSingle();
  if (!data) throw new Error("That deal link has expired or was withdrawn.");
  return data;
}

export async function acceptDeal(db: Db, userId: string, token: string) {
  const row = await dealByToken(db, token);
  if (row.producer_id && row.producer_id !== userId)
    throw new Error("This deal room is already linked to another producer.");
  const { error } = await db
    .from("producer_deals")
    .update({ producer_id: userId })
    .eq("id", row.id);
  if (error) throw new Error("Couldn't join that deal room. Try again.");
  return { dealId: row.id };
}

export async function readDeal(db: Db, userId: string, dealId: string): Promise<DealView> {
  const { data } = await db.from("producer_deals").select("*").eq("id", dealId).maybeSingle();
  if (!data) throw new Error("That deal room doesn't exist.");
  if (data.songwriter_id !== userId && data.producer_id !== userId)
    throw new Error("That deal room is for the two parties only.");
  return buildDeal(db, userId, data);
}

export async function listDeals(db: Db, userId: string): Promise<DealView[]> {
  const { data } = await db
    .from("producer_deals")
    .select("*")
    .or(`songwriter_id.eq.${userId},producer_id.eq.${userId}`)
    .order("updated_at", { ascending: false });
  return Promise.all(((data ?? []) as ProducerDeal[]).map((row) => buildDeal(db, userId, row)));
}

export async function addDealMessage(
  db: Db,
  userId: string,
  dealId: string,
  action: string,
  input: { amountCents?: number | null; licenseType?: string | null; note?: string },
): Promise<DealView> {
  const { data: row } = await db.from("producer_deals").select("*").eq("id", dealId).maybeSingle();
  if (!row) throw new Error("That deal room doesn't exist.");
  if (row.songwriter_id !== userId && row.producer_id !== userId)
    throw new Error("That deal room is for the two parties only.");
  const isSongwriter = row.songwriter_id === userId;
  const producer = row.producer_id === userId;

  const patch: Partial<Pick<ProducerDeal, "current_offer_cents" | "license_type" | "proposed_by_id" | "status">> = {};
  if (action === "counter_offer") {
    if (!["pending", "countered"].includes(row.status))
      throw new Error("The offer stage is over; this room can no longer be countered.");
    if (!input.amountCents || input.amountCents <= 0) throw new Error("Enter the counter amount.");
    if (row.proposed_by_id === userId)
      throw new Error("Wait for the other side to answer your offer.");
    patch.current_offer_cents = Math.round(input.amountCents);
    patch.license_type = input.licenseType ?? row.license_type;
    patch.proposed_by_id = userId;
    patch.status = "countered";
  } else if (action === "accept") {
    if (row.proposed_by_id === userId)
      throw new Error("The other side has to accept your own offer.");
    if (!["pending", "countered"].includes(row.status))
      throw new Error("This deal is past the offer stage.");
    patch.status = "accepted_awaiting_payment";
  } else if (action === "decline") {
    // Once money is in escrow a decline would strand it, so the room is past declining.
    if (!["pending", "countered", "accepted_awaiting_payment"].includes(row.status))
      throw new Error("This deal can no longer be declined in the room; contact support.");
    patch.status = "declined";
  } else if (action === "stems_delivered") {
    if (!producer) throw new Error("Only the producer delivers the stems.");
    if (row.status !== "escrow_funded") throw new Error("The funds have to be in escrow first.");
    patch.status = "stems_uploaded";
  } else if (action === "approved") {
    if (!isSongwriter) throw new Error("Only the songwriter approves the delivery.");
    if (row.status !== "stems_uploaded") throw new Error("There are no stems to approve yet.");
    patch.status = "completed";
  } else if (action !== "note") {
    throw new Error("That isn't an action this room takes.");
  }

  if (Object.keys(patch).length) {
    const { error } = await db.from("producer_deals").update(patch).eq("id", dealId);
    if (error) throw new Error("Couldn't move the deal forward. Try again.");
  }
  await db.from("producer_deal_messages").insert({
    deal_id: dealId,
    sender_id: userId,
    action_type: action,
    amount_cents: input.amountCents ?? null,
    license_type: input.licenseType ?? null,
    note: (input.note ?? "").slice(0, 4000),
  });
  return readDeal(db, userId, dealId);
}

export async function markDealFunded(
  db: Db,
  userId: string,
  dealId: string,
  paymentIntent: string,
  sessionId: string,
) {
  const { data: row } = await db.from("producer_deals").select("*").eq("id", dealId).maybeSingle();
  if (!row) throw new Error("That deal room doesn't exist.");
  if (row.songwriter_id !== userId) throw new Error("Only the songwriter funds this deal.");
  return recordDealFunded(db, dealId, paymentIntent, sessionId);
}

/**
 * The same write without a caller, for the payment webhook (founder, 2026-12-07): the buyer can close the tab after
 * paying, so the event that records the money must not depend on the return trip. Idempotent — a session confirmed twice
 * writes one message and leaves the deal where it is.
 */
export async function recordDealFunded(
  db: Db,
  dealId: string,
  paymentIntent: string,
  sessionId: string,
) {
  const { data: row } = await db.from("producer_deals").select("*").eq("id", dealId).maybeSingle();
  if (!row) return { status: "nothing" as const };
  if (
    row.status === "escrow_funded" ||
    row.status === "stems_uploaded" ||
    row.status === "completed"
  )
    return { status: row.status };
  const { data: updated, error } = await db
    .from("producer_deals")
    .update({
      status: "escrow_funded",
      stripe_payment_intent_id: paymentIntent,
      stripe_session_id: sessionId,
    })
    .eq("id", dealId)
    .select("id");
  if (error)
    throw new Error("The payment went through but the room couldn't record it. Contact support.");
  if (updated?.length) {
    await db.from("producer_deal_messages").insert({
      deal_id: dealId,
      sender_id: row.songwriter_id,
      action_type: "note",
      note: "Payment is in escrow. The producer can deliver the stems.",
    });
  }
  return { status: "escrow_funded" as const };
}

export async function recordStems(db: Db, userId: string, dealId: string, keys: string[]) {
  const { data: row } = await db.from("producer_deals").select("*").eq("id", dealId).maybeSingle();
  if (!row || row.producer_id !== userId)
    throw new Error("Only the linked producer delivers stems.");
  if (!keys.length || keys.some((k) => !k.startsWith(`${userId}/`)))
    throw new Error("Those files don't belong to your account.");
  const existing = Array.isArray(row.delivered_r2_keys) ? (row.delivered_r2_keys as string[]) : [];
  const { error } = await db
    .from("producer_deals")
    .update({ delivered_r2_keys: [...existing, ...keys], status: "stems_uploaded" })
    .eq("id", dealId);
  if (error) throw new Error("Couldn't record the delivery. Try again.");
  await db.from("producer_deal_messages").insert({
    deal_id: dealId,
    sender_id: userId,
    action_type: "stems_delivered",
    note: `${keys.length} stem file${keys.length === 1 ? "" : "s"} delivered.`,
  });
  return { ok: true as const };
}

// ------------------------------------------------------------------ beat store

/** A key with letters in it is a stored file; "" and null are not (matches the database's available_files trigger). */
function storedFile(key: string | null | undefined): boolean {
  return typeof key === "string" && key.trim().length > 0;
}

async function beatView(db: Db, userId: string, row: ProducerBeat): Promise<BeatView> {
  return {
    id: row.id,
    producerId: row.producer_id,
    producerName: await displayName(db, row.producer_id),
    title: row.title,
    musicalKey: row.musical_key,
    bpm: row.bpm,
    genre: row.genre,
    previewUrl: await signed(db, "producer-beats", row.preview_r2_key, ONE_HOUR * 12),
    taggedPreview: row.tagged_preview,
    nonExclusiveCents: row.non_exclusive_price_cents,
    trackoutCents: row.trackout_price_cents,
    exclusiveCents: row.exclusive_price_cents,
    requireBuyerProIpi: row.require_buyer_pro_ipi,
    isPublished: row.is_published,
    isMine: row.producer_id === userId,
    createdAt: row.created_at,
    slug: row.public_slug ?? "",
    ownerSlug: (row as { store_owner_type?: string | null }).store_owner_type === "cta_label" ? LABEL_STORE_SEGMENT : producerSlug(await displayName(db, row.producer_id)),
    storeOwnerType: (row as { store_owner_type?: string | null }).store_owner_type === "cta_label" ? "cta_label" : "independent",
    itemType: (row as { item_type?: string | null }).item_type === "merch" ? "merch" : (row as { item_type?: string | null }).item_type === "pack" ? "pack" : "beat",
    shareUrl: row.public_slug ? beatShareUrl(row.public_slug) : "",
    // A sticker chosen as the cover is the sticker's own art path, drawn like any other cover (founder, 2026-12-09).
    coverUrl: row.cover_r2_key
      ? stickerCoverArt(row.cover_r2_key)
      : null,
    isPublic: !!row.is_public,
    // An empty key is not a file (founder, 2026-12-09): a beat saved without a master stores "", which `!!` read as
    // "included". The database's own available_files trigger already treats "" as missing, so these must match it.
    hasMp3: storedFile(row.master_mp3_key) || storedFile(row.preview_r2_key),
    hasWav: storedFile(row.master_wav_key),
    hasTrackout: storedFile(row.trackout_zip_key),
  };
}

export async function listBeats(db: Db, userId: string): Promise<BeatView[]> {
  const { data } = await db
    .from("producer_beats")
    .select("*")
    .order("created_at", { ascending: false });
  const rows = ((data ?? []) as ProducerBeat[]).filter(
    (b) => b.is_published || b.producer_id === userId,
  );
  return Promise.all(rows.map((row) => beatView(db, userId, row)));
}

export async function saveBeat(
  db: Db,
  userId: string,
  input: {
    id?: string | undefined;
    title: string;
    musicalKey: string;
    bpm: number | null;
    genre: string;
    previewKey: string;
    taggedPreview: boolean;
    nonExclusiveCents: number;
    /** The four tiers (founder, 2026-12-09); `trackoutCents` is the old third tier and fills Limited Exclusive. */
    limitedNonExclusiveCents?: number | undefined;
    limitedExclusiveCents?: number | undefined;
    trackoutCents?: number | undefined;
    exclusiveCents: number;
    requireBuyerProIpi: boolean;
    isPublished: boolean;
    /** Optional cover art, already uploaded to the producer bucket under the owner's own folder. */
    coverKey?: string | undefined;
    isPublic?: boolean | undefined;
    /** The files a licence delivers, uploaded ahead of time (20261207230000_beat-file-delivery.sql). */
    masterMp3Key?: string | undefined;
    masterWavKey?: string | undefined;
    trackoutZipKey?: string | undefined;
  },
) {
  const payload = {
    producer_id: userId,
    title: input.title.trim().slice(0, 120),
    musical_key: input.musicalKey.trim().slice(0, 20),
    bpm: input.bpm,
    genre: input.genre.trim().slice(0, 60),
    // A metadata edit (a new price, a key, a genre) carries no file, so it must never write an empty key over the
    // audio the beat already has (founder, 2026-12-07): only a real upload replaces the preview.
    ...(input.previewKey || !input.id ? { preview_r2_key: input.previewKey } : {}),
    tagged_preview: input.taggedPreview,
    non_exclusive_price_cents: Math.max(0, Math.round(input.nonExclusiveCents)),
    limited_non_exclusive_price_cents: Math.max(0, Math.round(input.limitedNonExclusiveCents ?? 0)),
    limited_exclusive_price_cents: Math.max(0, Math.round(input.limitedExclusiveCents || input.trackoutCents || 0)),
    // The old column keeps the Limited Exclusive price too, so a read that still names it shows the same number.
    trackout_price_cents: Math.max(0, Math.round(input.limitedExclusiveCents || input.trackoutCents || 0)),
    exclusive_price_cents: Math.max(0, Math.round(input.exclusiveCents)),
    require_buyer_pro_ipi: input.requireBuyerProIpi,
    is_published: input.isPublished,
    ...(input.isPublic === undefined ? {} : { is_public: input.isPublic }),
    // An empty choice removes the cover; anything else is the upload's key or the sticker's value. The column is a
    // non-null text that defaults to "", so "no cover" is written as "" (founder, 2026-12-09).
    ...(input.coverKey === undefined ? {} : { cover_r2_key: input.coverKey }),
    // Omitted means "keep what is stored": an edit of the title or a price never wipes a delivered file.
    ...(input.masterMp3Key ? { master_mp3_key: input.masterMp3Key } : {}),
    ...(input.masterWavKey ? { master_wav_key: input.masterWavKey } : {}),
    ...(input.trackoutZipKey ? { trackout_zip_key: input.trackoutZipKey } : {}),
  };
  if (input.previewKey && !input.previewKey.startsWith(`${userId}/`))
    throw new Error("That preview isn't in your folder.");
  // A cover is the owner's own upload, or a sticker the app itself offers (founder, 2026-12-09).
  if (input.coverKey && !input.coverKey.startsWith(`${userId}/`) && !stickerCoverArt(input.coverKey))
    throw new Error("That cover isn't in your folder.");
  for (const key of [input.masterMp3Key, input.masterWavKey, input.trackoutZipKey]) {
    if (key && !key.startsWith(`${userId}/`)) throw new Error("That file isn't in your folder.");
  }
  if (input.id) {
    const { error } = await db
      .from("producer_beats")
      .update(payload)
      .eq("id", input.id)
      .eq("producer_id", userId);
    if (error) throw new Error("Couldn't save that beat. Try again.");
    return { id: input.id };
  }
  // The slug is made once, when the beat is listed; a link already pasted into a DM survives a title edit.
  const { data, error } = await db
    .from("producer_beats")
    .insert({ ...payload, public_slug: beatSlugFrom(input.title, crypto.randomUUID()) })
    .select("id, public_slug")
    .single();
  if (error || !data) throw new Error("Couldn't list that beat. Try again.");
  return { id: data.id as string, slug: data.public_slug as string };
}

/** Publishing one beat to its own page, without touching the rest of the listing. */
export async function setBeatVisibility(db: Db, userId: string, id: string, isPublic: boolean) {
  const { data, error } = await db
    .from("producer_beats")
    .update({ is_public: isPublic })
    .eq("id", id)
    .eq("producer_id", userId)
    .select("public_slug")
    .single();
  if (error || !data) throw new Error("Couldn't change that beat's visibility.");
  return { slug: data.public_slug as string, isPublic };
}

/**
 * Everything a signed-out visitor may see of a beat, and nothing else: its own page only, only when the producer has
 * published it *and* made it public. Keys never leave the server; the audio and cover arrive as short-lived links.
 */
export async function publicBeat(db: Db, slug: string) {
  const { data } = await db
    .from("producer_beats")
    .select("*")
    .eq("public_slug", slug)
    .maybeSingle();
  const row = data as ProducerBeat | null;
  if (!row || !row.is_published || !row.is_public) return null;
  return {
    id: row.id,
    slug: row.public_slug ?? slug,
    title: row.title,
    producerName: await displayName(db, row.producer_id),
    musicalKey: row.musical_key,
    bpm: row.bpm,
    genre: row.genre,
    taggedPreview: row.tagged_preview,
    nonExclusiveCents: row.non_exclusive_price_cents,
    trackoutCents: row.trackout_price_cents,
    exclusiveCents: row.exclusive_price_cents,
    previewUrl: row.preview_r2_key
      ? await signed(db, "producer-beats", row.preview_r2_key, ONE_HOUR * 12)
      : null,
    coverUrl: row.cover_r2_key
      ? stickerCoverArt(row.cover_r2_key) ?? (await signed(db, "producer-beats", row.cover_r2_key, ONE_HOUR * 12))
      : null,
  };
}

/**
 * Every beat one shelf can show (founder, 2026-12-07): only rows a producer has both published and made public, newest
 * first. Covers point at our own `/beat/<slug>/cover` route rather than a signed link, so a store page never leaves an
 * expired picture behind. The preview does the same (founder, 2026-12-10): `/beat/<slug>/audio` checks the beat is both
 * published and public, then answers with a short-lived link, so still no storage key or signed link reaches a
 * signed-out store — but the rows can play, which is what a store is for.
 */
export async function listPublicBeats(db: Db, limit = 400) {
  const { data } = await db
    .from("producer_beats")
    .select("*")
    .eq("is_published", true)
    .eq("is_public", true)
    .order("created_at", { ascending: false })
    .limit(limit);
  const all = (data ?? []) as ProducerBeat[];
  const rows = all;
  // Each beat's store type comes from its producer's own row: the label store shows `cta_label` beats only.
  const typeOf = new Map<string, "cta_label" | "independent">();
  const publicIds = [...new Set(rows.map((row) => row.producer_id))];
  if (publicIds.length) {
    const { data: stores } = await db
      .from("producer_stores" as never)
      .select("user_id, producer_type")
      .in("user_id", publicIds);
    for (const s of (stores ?? []) as { user_id: string; producer_type: string }[])
      typeOf.set(s.user_id, s.producer_type === "label_signed" ? "cta_label" : "independent");
  }
  const out: {
    id: string;
    slug: string;
    title: string;
    /** What the row sells (founder, 2026-12-12): a beat, merch, or a pack; one catalog holds them all. */
    itemType: "beat" | "merch" | "pack";
    producerName: string;
    musicalKey: string;
    bpm: number | null;
    genre: string;
    coverUrl: string | null;
    previewUrl: string | null;
    /** A sticker cover's art path, when the producer chose a sticker instead of uploading a picture. */
    coverArt?: string | null;
    nonExclusiveCents: number;
    trackoutCents: number;
    limitedNonExclusiveCents: number;
    limitedExclusiveCents: number;
    exclusiveCents: number;
    mood: string;
    durationSec: number | null;
    availableFiles: { mp3: boolean; wav: boolean; trackout: boolean };
    storeOwnerType: "cta_label" | "independent";
    isExclusiveSold: boolean;
    syncStatus: string;
  }[] = [];
  for (const row of rows) {
    const slug = row.public_slug?.trim();
    if (!slug) continue;
    const producerName = await displayName(db, row.producer_id);
    // Three facts can put a beat in the label store (founder, 2026-12-10): the producer's own store row, the beat's own
    // type, or the signed roster. Any one is enough, so a label beat never falls out of the CTA Official Label Store just
    // because the account had no `producer_stores` row when it was listed.
    const ownerType: "cta_label" | "independent" =
      typeOf.get(row.producer_id) === "cta_label" ||
      row.store_owner_type === "cta_label" ||
      isSignedProducer(producerName)
        ? "cta_label"
        : "independent";
    out.push({
      id: row.id,
      slug,
      title: row.title,
      // A row written before `item_type` existed is a beat, so every existing listing stays in Beat Hub. The column is
      // read through a cast because `ProducerBeat` predates it.
      itemType: (() => {
        const type = (row as { item_type?: string | null }).item_type;
        return type === "merch" ? "merch" : type === "pack" ? "pack" : "beat";
      })(),
      producerName,
      musicalKey: row.musical_key,
      bpm: row.bpm,
      genre: row.genre,
      coverUrl: row.cover_r2_key ? `/beat/${encodeURIComponent(slug)}/cover` : null,
      previewUrl: storedFile(row.preview_r2_key) ? `/beat/${encodeURIComponent(slug)}/audio` : null,
      coverArt: row.cover_r2_key ? stickerCoverArt(row.cover_r2_key) : null,
      nonExclusiveCents: row.non_exclusive_price_cents,
      trackoutCents: row.trackout_price_cents,
      limitedNonExclusiveCents: row.limited_non_exclusive_price_cents ?? 0,
      limitedExclusiveCents: row.limited_exclusive_price_cents ?? 0,
      exclusiveCents: row.exclusive_price_cents,
      mood: row.mood ?? "",
      durationSec: row.duration_sec ?? null,
      availableFiles: {
        mp3: !!row.available_files?.mp3,
        wav: !!row.available_files?.wav,
        trackout: !!row.available_files?.trackout,
      },
      storeOwnerType: ownerType,
      isExclusiveSold: !!row.is_exclusive_sold,
      syncStatus: row.sync_status ?? "none",
    });
  }
  return out;
}

export async function deleteBeat(db: Db, userId: string, id: string) {
  const { error } = await db.from("producer_beats").delete().eq("id", id).eq("producer_id", userId);
  if (error) throw new Error("Couldn't remove that beat. Try again.");
  return { ok: true as const };
}

export async function getBeat(db: Db, beatId: string) {
  const { data } = await db.from("producer_beats").select("*").eq("id", beatId).maybeSingle();
  if (!data) throw new Error("That beat isn't in the store.");
  return data;
}

export async function openOrder(
  db: Db,
  userId: string,
  input: {
    beat: ProducerBeat;
    tier: BeatTier;
    amountCents: number;
    legalName: string;
    pro: string;
    ipi: string;
    /** The accepted offer this order comes from, when a producer took one instead of the listed price. */
    offerId?: string | undefined;
  },
): Promise<BeatOrder> {
  if (input.beat.producer_id === userId) throw new Error("You can't buy your own beat.");
  if (!input.beat.is_published) throw new Error("That beat isn't for sale.");
  const { data, error } = await db
    .from("beat_orders")
    .insert({
      beat_id: input.beat.id,
      buyer_id: userId,
      producer_id: input.beat.producer_id,
      license_tier: input.tier,
      amount_cents: input.amountCents,
      buyer_legal_name: input.legalName.trim().slice(0, 160),
      buyer_pro: input.pro.trim().slice(0, 40),
      buyer_ipi: input.ipi.trim().slice(0, 40),
      ...(input.offerId ? { offer_id: input.offerId } : {}),
    })
    .select("*")
    .single();
  if (error || !data) throw new Error("Couldn't open that order. Try again.");
  return data;
}

/**
 * Drops an order that never reached Checkout, so a refused attempt leaves no dead "Awaiting payment" row in the buyer's
 * orders. The filters keep a paid order and one that already has a session (founder, 2026-12-09).
 */
export async function discardOrder(db: Db, id: string) {
  await db
    .from("beat_orders")
    .delete()
    .eq("id", id)
    .is("paid_at", null)
    .is("stripe_session_id", null);
}

/**
 * Offers (20261207233000_beat-offers.sql): a buyer names a price for one licence and the producer answers it. Every
 * status write is a conditional update from `pending`, so a double click answers an offer once, and an answered offer is
 * never reopened. RLS lets the two parties read their rows; these checks are what let them write one.
 */
export async function createBeatOffer(
  db: Db,
  userId: string,
  input: {
    beatId: string;
    tier: ShopTier;
    amountCents: number;
    legalName: string;
    pro: string;
    ipi: string;
    message: string;
  },
): Promise<BeatOffer> {
  const beat = await getBeat(db, input.beatId);
  const visible = beat.is_published && !!beat.is_public;
  if (!visible) throw new Error("That beat isn't for sale.");
  if (beat.producer_id === userId) throw new Error("You can't make an offer on your own beat.");
  if (beat.require_buyer_pro_ipi && (!input.pro.trim() || !input.ipi.trim()))
    throw new Error("This producer needs your PRO and IPI number before a licence is issued.");
  const checked = checkOffer({
    tier: input.tier,
    amountCents: input.amountCents,
    message: input.message,
    beat,
  });
  if (!checked.ok) throw new Error(checked.error);
  const { data, error } = await db
    .from("beat_offers")
    .insert({
      beat_id: beat.id,
      buyer_id: userId,
      producer_id: beat.producer_id,
      license_tier: input.tier,
      amount_cents: checked.amountCents,
      buyer_legal_name: input.legalName.trim().slice(0, 160),
      buyer_pro: input.pro.trim().slice(0, 40),
      buyer_ipi: input.ipi.trim().slice(0, 40),
      message: checked.message,
      status: "pending",
    })
    .select("*")
    .single();
  if (error || !data) {
    if (error?.code === "23505") throw new Error("You already have an offer waiting on this beat.");
    throw new Error("Couldn't send that offer. Try again.");
  }
  return data as BeatOffer;
}

async function answerOffer(
  db: Db,
  id: string,
  side: "producer" | "buyer",
  userId: string,
  to: "accepted" | "declined" | "withdrawn",
): Promise<BeatOffer> {
  const { data: offer } = await db.from("beat_offers").select("*").eq("id", id).maybeSingle();
  const row = offer as BeatOffer | null;
  if (!row) throw new Error("That offer doesn't exist.");
  const owner = side === "producer" ? row.producer_id : row.buyer_id;
  if (owner !== userId)
    throw new Error(
      side === "producer"
        ? "Only the producer can answer this offer."
        : "Only the buyer can withdraw this offer.",
    );
  if (!canTransitionOffer(row.status as "pending", to))
    throw new Error("That offer has already been answered.");
  const { data: claimed } = await db
    .from("beat_offers")
    .update({ status: to, responded_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (!claimed) throw new Error("That offer has already been answered.");
  return claimed as BeatOffer;
}

export function acceptBeatOffer(db: Db, userId: string, id: string) {
  return answerOffer(db, id, "producer", userId, "accepted");
}

export function declineBeatOffer(db: Db, userId: string, id: string) {
  return answerOffer(db, id, "producer", userId, "declined");
}

export function withdrawBeatOffer(db: Db, userId: string, id: string) {
  return answerOffer(db, id, "buyer", userId, "withdrawn");
}

/** The producer's inbox: every offer on their own beats, newest first, with the beat's title for the list. */
export async function listProducerBeatOffers(db: Db, userId: string) {
  const { data } = await db
    .from("beat_offers")
    .select("*")
    .eq("producer_id", userId)
    .order("created_at", { ascending: false });
  return withBeatTitles(db, (data ?? []) as BeatOffer[]);
}

/** The buyer's own offers, so they can see what was answered and withdraw one still waiting. */
export async function listBuyerBeatOffers(db: Db, userId: string) {
  const { data } = await db
    .from("beat_offers")
    .select("*")
    .eq("buyer_id", userId)
    .order("created_at", { ascending: false });
  return withBeatTitles(db, (data ?? []) as BeatOffer[]);
}

/**
 * The card saved for beat offers (20261207234500_buyer-cards.sql). Only Stripe ids and card display details live here;
 * the buyer can read their row, and only the server writes it. A saved card is what lets an accepted offer be charged
 * while the buyer is away.
 */
export async function readBuyerCard(db: Db, userId: string) {
  const { data } = await db.from("buyer_cards").select("*").eq("user_id", userId).maybeSingle();
  return data as {
    user_id: string;
    stripe_customer_id: string;
    payment_method_id: string | null;
    brand: string | null;
    last4: string | null;
  } | null;
}

export async function ensureBuyerCardCustomer(db: Db, userId: string, customerId: string) {
  const { error } = await db
    .from("buyer_cards")
    .upsert({ user_id: userId, stripe_customer_id: customerId }, { onConflict: "user_id" });
  if (error) throw new Error("Couldn't save that payment setup. Try again.");
}

/** The setup session's webhook has the customer id, not the member: the row is found by the Stripe customer it stored. */
export async function saveBuyerCardMethod(
  db: Db,
  customerId: string,
  paymentMethodId: string,
  brand: string,
  last4: string,
) {
  const { error } = await db
    .from("buyer_cards")
    .update({
      payment_method_id: paymentMethodId,
      brand,
      last4,
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_customer_id", customerId);
  if (error) throw new Error("Couldn't save that card to the account.");
}

/** The one order an accepted offer opens, found by the offer so a retry never opens a second one. */
export async function orderForOffer(db: Db, offerId: string, buyerId: string) {
  const { data } = await db
    .from("beat_orders")
    .select("*")
    .eq("offer_id", offerId)
    .eq("buyer_id", buyerId)
    .maybeSingle();
  return (data as BeatOrder | null) ?? null;
}

async function withBeatTitles(db: Db, offers: BeatOffer[]) {
  const ids = [...new Set(offers.map((o) => o.beat_id))];
  if (!ids.length) return offers.map((offer) => ({ ...offer, beatTitle: "Beat" }));
  const { data } = await db.from("producer_beats").select("id, title").in("id", ids);
  const titles = new Map<string, string>(
    ((data ?? []) as { id: string; title: string }[]).map((b) => [b.id, b.title]),
  );
  return offers.map((offer) => ({ ...offer, beatTitle: titles.get(offer.beat_id) ?? "Beat" }));
}

export async function markOrderPaid(
  db: Db,
  userId: string,
  orderId: string,
  paymentIntent: string,
  sessionId: string,
) {
  const { data: row } = await db.from("beat_orders").select("*").eq("id", orderId).maybeSingle();
  if (!row) throw new Error("That order doesn't exist.");
  if (row.buyer_id !== userId) throw new Error("That order belongs to another buyer.");
  return recordOrderPaid(db, orderId, paymentIntent, sessionId);
}

/** The webhook's version of the same write: no caller, idempotent, and the first payment time is kept. */
export async function recordOrderPaid(
  db: Db,
  orderId: string,
  paymentIntent: string,
  sessionId: string,
) {
  const { data: row } = await db.from("beat_orders").select("*").eq("id", orderId).maybeSingle();
  if (!row) return { paid: false as const };
  if (row.paid_at) return { paid: true as const };
  const { error } = await db
    .from("beat_orders")
    .update({
      paid_at: new Date().toISOString(),
      stripe_payment_intent_id: paymentIntent,
      stripe_session_id: sessionId,
    })
    .eq("id", orderId);
  if (error)
    throw new Error("The payment went through but the order couldn't record it. Contact support.");
  // What this sale split into goes in the ledger once, here, because every paid order passes through this function
  // (founder, 2026-12-09). An exclusive tier takes the beat off the store. The buyer's files never wait on the ledger.
  try {
    const { recordSplit, parkExclusiveBeat } = await import("./order-ledger.server");
    const { saleSplit, isShopTier, EXCLUSIVE_TIERS } = await import("./beat-sales");
    const { payoutAccount } = await import("./payouts.server");
    const owner = await (async () => {
      const { producerStore } = await import("./order-ledger.server");
      return producerStore(db, row.producer_id as string);
    })();
    const account = await payoutAccount(db, row.producer_id as string);
    const split = saleSplit({
      grossCents: row.amount_cents as number,
      tier: row.license_tier as string,
      owner,
      // A house owner's order that reached here was charged on an account; the webhook reads back whether CTA's own
      // account took it. The ledger row keeps CTA's whole cut either way.
      platformReady: true,
    });
    await recordSplit(db, {
      orderId,
      beatId: row.beat_id as string,
      producerId: row.producer_id as string,
      storeOwnerType: owner.producer_type === "label_signed" ? "cta_label" : "independent",
      licenseTier: row.license_tier as string,
      gross: row.amount_cents as number,
      ctaCut: split.ctaCut,
      producerNet: split.producerNet,
      payoutMode: split.payoutMode,
      stripeAccountId: account?.stripe_account_id ?? null,
    });
    const tier = row.license_tier as string;
    if (isShopTier(tier) && EXCLUSIVE_TIERS.includes(tier)) await parkExclusiveBeat(db, row.beat_id as string);
  } catch (ledgerError) {
    console.error(`Beat order ${orderId} was paid but its split was not written:`, ledgerError);
  }
  // The buyer hears once, from here: both the webhook and the checkout-return path record through this function, and the
  // email claims its own timestamp so a retry cannot send a second copy. It never throws, so payment recording stands.
  const { sendBeatLicenseEmail } = await import("./beat-delivery.server");
  await sendBeatLicenseEmail(db, orderId);
  return { paid: true as const };
}

export async function listOrders(db: Db, userId: string): Promise<OrderView[]> {
  const { data } = await db
    .from("beat_orders")
    .select("*")
    .or(`buyer_id.eq.${userId},producer_id.eq.${userId}`)
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as BeatOrder[];
  const beats = new Map<string, string>();
  const ids = [...new Set(rows.map((r) => r.beat_id))];
  if (ids.length) {
    const { data: beatRows } = await db.from("producer_beats").select("id, title").in("id", ids);
    for (const b of (beatRows ?? []) as { id: string; title: string }[]) beats.set(b.id, b.title);
  }
  return rows.map((r) => ({
    id: r.id,
    beatId: r.beat_id,
    beatTitle: beats.get(r.beat_id) ?? "Beat",
    tier: r.license_tier,
    amountCents: r.amount_cents,
    legalName: r.buyer_legal_name,
    paidAt: r.paid_at,
    createdAt: r.created_at,
    buyerIsMe: r.buyer_id === userId,
    shareCents: producerShareCents(r.amount_cents, r.platform_fee_bps ?? BEAT_PLATFORM_FEE_BPS),
    payoutStatus: r.payout_status ?? "unpaid",
    paidOutAt: r.paid_out_at ?? null,
  }));
}

function beatFileUpdate(kind: BeatFileKind, key: string) {
  if (kind === "mp3") return { master_mp3_key: key };
  if (kind === "wav") return { master_wav_key: key };
  return { trackout_zip_key: key };
}

/** A file the producer uploaded as what a licence delivers: only the owner may point a beat at it. */
export async function saveBeatFile(
  db: Db,
  userId: string,
  input: { beatId: string; kind: BeatFileKind; key: string },
) {
  if (!beatFileKeyAllowed(input.key, userId, input.beatId))
    throw new Error("That file isn't in this beat's folder.");
  const { data: beat } = await db
    .from("producer_beats")
    .select("id, producer_id")
    .eq("id", input.beatId)
    .maybeSingle();
  if (!beat || beat.producer_id !== userId) throw new Error("That beat isn't yours to change.");
  const { error } = await db
    .from("producer_beats")
    .update(beatFileUpdate(input.kind, input.key))
    .eq("id", input.beatId)
    .eq("producer_id", userId);
  if (error) throw new Error("Couldn't save that file. Try again.");
  return { kind: input.kind };
}

/** Removing one deliverable leaves the rest of the listing intact. */
export async function clearBeatFile(
  db: Db,
  userId: string,
  input: { beatId: string; kind: BeatFileKind },
) {
  const { error } = await db
    .from("producer_beats")
    .update(beatFileUpdate(input.kind, ""))
    .eq("id", input.beatId)
    .eq("producer_id", userId);
  if (error) throw new Error("Couldn't remove that file. Try again.");
  return { kind: input.kind };
}

export type BeatDownloadView = {
  orderId: string;
  beatTitle: string;
  tier: string;
  files: { kind: BeatFileKind | "license"; label: string; detail: string; url: string }[];
};

/**
 * The files one paid order can download. The order's buyer is the only caller, its tier decides which files, and the
 * links are short-lived signed URLs minted here — the storage keys never reach the browser.
 */
export async function listBeatDownloads(
  db: Db,
  userId: string,
  orderId: string,
): Promise<BeatDownloadView> {
  const { data: orderRow } = await db
    .from("beat_orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();
  const order = orderRow as BeatOrder | null;
  if (!order) throw new Error("That order doesn't exist.");
  if (order.buyer_id !== userId) throw new Error("That order belongs to another buyer.");
  if (!order.paid_at) throw new Error("That order hasn't been paid yet.");

  const { data: beatRow } = await db
    .from("producer_beats")
    .select("*")
    .eq("id", order.beat_id)
    .maybeSingle();
  const beat = beatRow as ProducerBeat | null;
  if (!beat) throw new Error("That beat is no longer listed.");

  const files: BeatDownloadView["files"] = [];
  for (const kind of beatDownloadFiles(order.license_tier)) {
    const def = BEAT_FILES[kind];
    const key = beat[def.column];
    if (!key) continue;
    const url = await signed(db, "producer-beats", key, ONE_HOUR);
    if (url) files.push({ kind, label: def.label, detail: def.detail, url });
  }
  // The license itself, drawn from the order and the same lease terms the page showed. Its address carries a token only
  // this server can make, so a copied order id opens no document.
  // The same key name the licence route checks with, so a licence link this list mints opens that route (2026-12-14).
  const token = await beatLicenseToken(order.id, supabaseServiceKey() ?? "");
  if (token)
    files.push({
      kind: "license",
      label: "License (PDF)",
      detail: "The license in your legal name, with the lease terms",
      url: beatLicensePath(order.id, token),
    });
  return {
    orderId: order.id,
    beatTitle: beat.title,
    tier: order.license_tier,
    files,
  };
}

export function beatTierLabel(tier: string): string {
  return BEAT_TIER_LABELS[tier as BeatTier] ?? tier;
}

export type { BeatTier, DealStatus, SongStatus };
