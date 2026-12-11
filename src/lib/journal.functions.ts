import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanInviteText, inviteBlockReason } from "@/lib/invite-limits";
import {
  payoutStatus,
  releaseDealPayout,
  releaseOrderPayout,
  startPayoutOnboarding,
  syncPayoutAccount,
} from "@/lib/payouts.server";
import {
  BEAT_PLATFORM_FEE_BPS,
  GENRE_VOICINGS,
  JOURNAL_MEMO_BUCKET,
  MAX_BEAT_BYTES,
  MAX_MEMO_BYTES,
  PRODUCER_BEAT_BUCKET,
  SCALE_MODES,
  SHARE_TOTAL,
  beatPrice,
  formatCents,
  journalInvitePath,
  type BeatTier,
} from "@/lib/journal";
import type { Db } from "@/lib/journal.server";
import { BEAT_FILE_MAX_BYTES, beatFileKind, beatFileTypeAllowed } from "@/lib/beat-delivery";
import { chargeOutcome, offerSettlement, type ChargeOutcome } from "@/lib/beat-offers";
import {
  acceptBeatOffer,
  acceptDeal,
  acceptJournalInviteToken,
  addComment,
  addDealMessage,
  addMemo,
  createDeal,
  createJournalInvite,
  createSong,
  dealByToken,
  clearBeatFile,
  deleteBeat,
  discardOrder,
  deleteMemo,
  deleteSong,
  createBeatOffer,
  declineBeatOffer,
  deleteSticker,
  displayName,
  getBeat,
  inviteByToken,
  listBeatDownloads,
  listBeats,
  listProducerBeatOffers,
  listBuyerBeatOffers,
  listDeals,
  listOrders,
  markDealFunded,
  markOrderPaid,
  openOrder,
  publicBeat,
  readCover,
  readBuyerCard,
  ensureBuyerCardCustomer,
  orderForOffer,
  recordOrderPaid,
  readDeal,
  readPage,
  recordStems,
  removeCollaborator,
  renameBook,
  updateCollaboratorShare,
  requireSong,
  saveBeat,
  saveBeatFile,
  saveSong,
  setBeatVisibility,
  saveSticker,
  setReminder,
  setTheme,
  splitWriters,
  withdrawBeatOffer,
} from "@/lib/journal.server";

/**
 * The Songwriter's Journal, co-writer loop, producer deal room and beat store.
 *
 * Every call is the member's own: the caller is resolved from the bearer token, the row is checked again against that
 * member (a browser id is never trusted), and the service role is only used after that check. Invites are the one place
 * a stranger reads anything, and they see the song title, the artist's name and their own invite — never the lyrics.
 */
const db = async (): Promise<Db> =>
  (await import("@/integrations/supabase/client.server")).supabaseAdmin as unknown as Db;

const emailAddress = z.string().trim().toLowerCase().email().max(254);
const uuid = z.string().uuid();

async function origin() {
  const { getRequest } = await import("@tanstack/react-start/server");
  return new URL(getRequest().url).origin;
}

async function sendInviteEmail(input: {
  to: string;
  subject: string;
  heading: string;
  body: string;
  cta: string;
  url: string;
  key: string;
  reason: string;
  optOutUrl?: string | undefined;
}): Promise<boolean> {
  const [{ emailLayout, escapeHtml, SITE_URL }, { sendMail }] = await Promise.all([
    import("@/lib/email-layout"),
    import("@/lib/mailer"),
  ]);
  const esc = escapeHtml;
  const html = emailLayout(
    `<h1 style="margin:0 0 16px;font-size:24px;line-height:1.3">${esc(input.heading)}</h1>
     <p style="margin:0 0 16px;font-size:15px;line-height:1.7">${esc(input.body)}</p>
     <p style="margin:24px 0"><a href="${input.url}" style="display:inline-block;background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:8px">${esc(input.cta)}</a></p>
     <p style="margin:0;font-size:12px;color:#666;line-height:1.6">Or paste this link into your browser:<br /><a href="${input.url}" style="color:#004AAD;word-break:break-all">${esc(input.url)}</a></p>`,
    {
      reason: input.reason,
      preheader: input.heading,
      ...(input.optOutUrl ? { optOutUrl: input.optOutUrl } : {}),
    },
  );
  try {
    const sent = await sendMail({
      from: "collaborate",
      to: [input.to],
      subject: input.subject,
      html,
      key: input.key,
    });
    return sent.ok;
  } catch (error) {
    console.error("Journal invite email failed:", error);
    return false;
  }
}

/**
 * The invite limits the split-sheet mail already lives by (founder, 2026-12-07): a journal invite is one message to one
 * named person about one song, so it counts in the same server-side log — 25 a day per sender, six a day to one
 * address, three per invite, and never to someone who switched invites off. `invite-limits.ts` holds the numbers.
 */
async function journalInviteBlockReason(
  client: Db,
  senderId: string,
  recipient: string,
  row: { collaboratorId?: string; dealId?: string } = {},
): Promise<string | null> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const sends = () => client.from("invite_sends" as never);
  let rowSends: string[] = [];
  if (row.collaboratorId) {
    const { data } = await sends()
      .select("sent_at")
      .eq("journal_collaborator_id" as never, row.collaboratorId as never);
    rowSends = ((data ?? []) as { sent_at: string }[]).map((r) => r.sent_at);
  } else if (row.dealId) {
    const { data } = await sends()
      .select("sent_at")
      .eq("journal_deal_id" as never, row.dealId as never);
    rowSends = ((data ?? []) as { sent_at: string }[]).map((r) => r.sent_at);
  }
  const [senderToday, recipientToday, blocked] = await Promise.all([
    sends()
      .select("id", { count: "exact", head: true })
      .eq("sender_id" as never, senderId as never)
      .gte("sent_at" as never, since as never),
    sends()
      .select("id", { count: "exact", head: true })
      .eq("recipient_email" as never, recipient as never)
      .gte("sent_at" as never, since as never),
    client
      .from("invite_blocklist" as never)
      .select("email")
      .eq("email" as never, recipient as never)
      .maybeSingle(),
  ]);
  return inviteBlockReason({
    senderToday: (senderToday as { count?: number | null }).count ?? 0,
    rowSends,
    recipientToday: (recipientToday as { count?: number | null }).count ?? 0,
    blocked: !!(blocked as { data?: unknown }).data,
  });
}

/** One row per invite that actually went out, so the limits above can count it. A failed send logs nothing. */
async function logJournalInvite(
  client: Db,
  senderId: string,
  recipient: string,
  row: { collaboratorId?: string; dealId?: string },
) {
  const payload: Record<string, unknown> = {
    sender_id: senderId,
    recipient_email: recipient.toLowerCase(),
  };
  if (row.collaboratorId) payload["journal_collaborator_id"] = row.collaboratorId;
  if (row.dealId) payload["journal_deal_id"] = row.dealId;
  const { error } = await client.from("invite_sends" as never).insert(payload as never);
  if (!error) return;
  // The journal columns arrive with 20261207130000. Until that migration is on the project, the code that counts the
  // daily limits must still run: the row is written against the columns the table already has, so a journal invite is
  // never mail that skips the log.
  if (/column .* does not exist/i.test(error.message)) {
    const fallback = await client
      .from("invite_sends" as never)
      .insert({ sender_id: senderId, recipient_email: recipient.toLowerCase() } as never);
    if (!fallback.error) return;
    console.error("Couldn't log a journal invite send:", fallback.error.message);
    return;
  }
  console.error("Couldn't log a journal invite send:", error.message);
}

/** The footer's "Don't send me invites" link, signed for this address. */
async function inviteOptOutUrl(email: string): Promise<string | undefined> {
  try {
    const [{ SITE_URL }, { optOutToken }] = await Promise.all([
      import("@/lib/email-layout"),
      import("./invite-optout.server"),
    ]);
    return `${SITE_URL}/invites/stop?e=${encodeURIComponent(email)}&t=${optOutToken(email)}`;
  } catch (error) {
    // A deployment with no SESSION_SECRET cannot sign opt-out links at all: the footer is left out of the mail, which is
    // expected there, so every page view does not print a stack trace. Any other failure is still worth seeing.
    if (!(error instanceof Error) || !/not configured/i.test(error.message))
      console.error("Couldn't sign the journal invite opt-out link:", error);
    return undefined;
  }
}

// ------------------------------------------------------------------ cover & book

export const getJournalCover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ artistName: z.string().trim().max(120).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => readCover(await db(), context.userId, data.artistName));

export const renameJournalBook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ title: z.string().trim().min(1).max(120) }).parse(d))
  .handler(async ({ data, context }) => renameBook(await db(), context.userId, data.title));

export const setJournalTheme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ theme: z.string().max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    const result = await setTheme(await db(), context.userId, data.theme);
    return result;
  });

// ------------------------------------------------------------------ songs

const songInput = z.object({
  title: z.string().trim().max(120).default(""),
  musicalKey: z.string().trim().max(20).default(""),
  bpm: z.number().int().min(20).max(300).nullable().default(null),
  status: z
    .enum(["Idea", "In Progress", "Collab Active", "Ready for Production", "Finished"])
    .default("Idea"),
});

export const createJournalSong = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => songInput.parse(d ?? {}))
  .handler(async ({ data, context }) => createSong(await db(), context.userId, data));

export const getJournalPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ songId: uuid }).parse(d))
  .handler(async ({ data, context }) => readPage(await db(), context.userId, data.songId));

export const saveJournalSong = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: uuid,
        title: z.string().max(120),
        musicalKey: z.string().max(20),
        bpm: z.number().int().min(20).max(300).nullable(),
        status: z.string().max(40),
        dateStamp: z.string().max(10),
        dateCircleDay: z.string().max(2).nullable(),
        lyrics: z.object({
          blocks: z
            .array(
              z.object({
                id: z.string().max(80),
                type: z.enum(["Verse", "Pre-Chorus", "Chorus", "Bridge", "Outro", "Free"]),
                text: z.string().max(20000),
              }),
            )
            .max(60),
          // Piano ideas ride with the page. Without this the validator strips them and the idea is lost on save.
          piano: z
            .array(
              z.object({
                id: z.string().max(80),
                name: z.string().max(60),
                createdAt: z.string().max(40),
                // The studio tone travels with the idea, so a loop replays as it was written (founder, 2026-12-07).
                tone: z.enum(["steinway", "felt", "dark", "bright"]).optional(),
                notes: z
                  .array(
                    z.object({
                      midi: z.number().int().min(21).max(108),
                      at: z.number().int().min(0).max(900_000),
                      dur: z.number().int().min(40).max(30_000),
                    }),
                  )
                  .max(160),
              }),
            )
            .max(12)
            .default([]),
          // The demo: its bed (a beat or a looped piano idea) and the stems recorded over it.
          demo: z
            .object({
              bed: z
                .union([
                  z.object({
                    kind: z.literal("beat"),
                    label: z.string().max(120),
                    key: z.string().max(500),
                    // A beat picked from the store (founder, 2026-12-09). Without these the save is refused and the bed
                    // never reaches the page, so they must be named here as well as in `normalizeDemo`.
                    beatId: z.string().max(80).optional(),
                    producerId: z.string().max(80).optional(),
                    storeOwnerType: z.enum(["cta_label", "independent"]).optional(),
                    bpm: z.number().int().min(20).max(300).nullable().optional(),
                    musicalKey: z.string().max(20).optional(),
                    previewUrl: z.string().max(2000).optional(),
                    licenseStatus: z.enum(["licensed", "unlicensed_draft"]).optional(),
                  }),
                  z.object({
                    kind: z.literal("piano"),
                    label: z.string().max(120),
                    ideaId: z.string().max(80),
                    loopMinutes: z.number().int().min(1).max(15),
                  }),
                ])
                .nullable(),
              stems: z
                .array(
                  z.object({
                    id: z.string().max(80),
                    label: z.string().max(60),
                    kind: z.enum(["vocal", "piano"]),
                    key: z.string().max(500),
                    durationSec: z.number().min(0).max(3600),
                    createdAt: z.string().max(40),
                    // The studio strip keeps a take's head latency and fader with the stem (founder, 2026-12-07).
                    volume: z.number().min(0).max(1.25).optional(),
                    muted: z.boolean().optional(),
                    fx: z.enum(["raw", "clean", "warm", "wide"]).optional(),
                    offsetMs: z.number().min(0).max(300).optional(),
                  }),
                )
                .max(12),
            })
            .default({ bed: null, stems: [] }),
        }),
        scratchpad: z.string().max(20000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => saveSong(await db(), context.userId, data));

export const deleteJournalSong = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ songId: uuid }).parse(d))
  .handler(async ({ data, context }) => deleteSong(await db(), context.userId, data.songId));

export const setJournalReminder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ songId: uuid, reminderAt: z.string().datetime().nullable() }).parse(d),
  )
  .handler(async ({ data, context }) =>
    setReminder(await db(), context.userId, data.songId, data.reminderAt),
  );

// ------------------------------------------------------------------ collaboration

export const inviteJournalCollaborator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        songId: uuid,
        legalName: z.string().trim().min(1, "Add their legal name").max(120),
        email: emailAddress,
        share: z.number().min(0).max(SHARE_TOTAL),
        permission: z.enum(["edit", "comment_only"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const client = await db();
    const cover = await readCover(client, context.userId);
    const shared = cover.shared.find((s) => s.id === data.songId);
    if (shared) throw new Error("Only the songwriter who owns this page can invite a co-writer.");
    const page = await readPage(client, context.userId, data.songId);
    if (!page.isOwner)
      throw new Error("Only the songwriter who owns this page can invite a co-writer.");
    if (page.collaborators.some((c) => c.email.toLowerCase() === data.email))
      throw new Error("That email already has an invite to this song.");
    const used = page.collaborators.reduce((n, c) => n + c.proposedShare, 0);
    if (used + data.share > SHARE_TOTAL + 0.001)
      throw new Error(
        `Those shares already add up to ${used}%. Leave room for the rest of the song.`,
      );

    // The same limits the split-sheet invite lives by, checked before an invite row exists: a blocked send creates
    // nothing, so a member who switched invites off never even gets a pending invite to see.
    const recipient = data.email.toLowerCase();
    const blocked = await journalInviteBlockReason(client, context.userId, recipient);
    if (blocked) throw new Error(blocked);

    const invite = await createJournalInvite(client, context.userId, data);
    const artist = cleanInviteText(await displayName(client, context.userId)) || "A songwriter";
    const title = cleanInviteText(page.song.title) || "Untitled";
    const path = journalInvitePath(invite.invite_token);
    // Mail always points at the published site, never at the preview host the request arrived on.
    const { SITE_URL } = await import("@/lib/email-layout");
    const url = `${SITE_URL}${path}`;
    const emailed = await sendInviteEmail({
      to: recipient,
      subject: `${artist} invited you to write “${title}”`,
      heading: "Your first stop before distribution",
      body: `${artist} invited you to collaborate on their new song “${title}” in the Songwriter's Journal. The page is free to open: your ${data.share}% share and ${data.permission === "edit" ? "edit" : "view and comment"} permission are already set.`,
      cta: "Join Collaboration Session",
      url,
      key: `journal-invite-${invite.id}`,
      reason: `${artist} added you as a co-writer on “${title}”.`,
      optOutUrl: await inviteOptOutUrl(recipient),
    });
    if (emailed) {
      await logJournalInvite(client, context.userId, recipient, { collaboratorId: invite.id });
    }
    return { inviteUrl: url, emailed, inviteToken: invite.invite_token, id: invite.id };
  });

export type JournalInviteView = {
  songId: string;
  songTitle: string;
  artistName: string;
  legalName: string;
  email: string;
  permission: string;
  share: number;
  status: string;
};

/** The invite page's public read: the song and the artist, never the lyrics. */
export const getJournalInvite = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ token: z.string().trim().min(8).max(200) }).parse(d))
  .handler(async ({ data }): Promise<JournalInviteView> => {
    const client = await db();
    const invite = await inviteByToken(client, data.token);
    return {
      songId: invite.songId,
      songTitle: invite.songTitle,
      artistName: invite.artistName,
      legalName: invite.legalName,
      email: invite.email,
      permission: invite.permission,
      share: invite.share,
      status: invite.status,
    };
  });

export const acceptJournalInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ token: z.string().trim().min(8).max(200) }).parse(d))
  .handler(async ({ data, context }) =>
    acceptJournalInviteToken(await db(), context.userId, data.token),
  );

export const removeJournalCollaborator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ collaboratorId: uuid }).parse(d))
  .handler(async ({ data, context }) =>
    removeCollaborator(await db(), context.userId, data.collaboratorId),
  );

export const updateJournalCollaboratorShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ collaboratorId: uuid, share: z.number().min(0).max(SHARE_TOTAL) }).parse(d),
  )
  .handler(async ({ data, context }) => updateCollaboratorShare(await db(), context.userId, data));

export const addJournalComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        songId: uuid,
        blockIndex: z.number().int().min(0).max(200),
        text: z.string().trim().min(1, "Write a note first").max(2000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => addComment(await db(), context.userId, data));

// ------------------------------------------------------------------ memos

export const createJournalMemoUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        songId: uuid,
        name: z.string().trim().min(1).max(200),
        size: z.number().int().positive().max(MAX_MEMO_BYTES),
        type: z.string().trim().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ path: string; token: string }> => {
    const client = await db();
    await requireSong(client, context.userId, data.songId, "edit");
    const audio = /^audio\//i.test(data.type) || /\.(webm|m4a|mp3|ogg|wav|aac)$/i.test(data.name);
    if (!audio) throw new Error("Record or upload an audio file for the memo.");
    const safe = data.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-80) || "memo.webm";
    const path = `${context.userId}/${data.songId}/${crypto.randomUUID()}-${safe}`;
    const { data: signed, error } = await client.storage
      .from(JOURNAL_MEMO_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !signed) throw new Error("Couldn't start the memo upload. Try again.");
    return { path, token: signed.token };
  });

export const createJournalBeatUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        songId: uuid,
        name: z.string().trim().min(1).max(200),
        size: z.number().int().positive().max(MAX_BEAT_BYTES),
        type: z.string().trim().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ path: string; token: string }> => {
    const client = await db();
    await requireSong(client, context.userId, data.songId, "edit");
    const audio =
      /^audio\//i.test(data.type) ||
      /\.(mp3|wav|m4a|ogg|webm|aac|flac|aiff?|opus)$/i.test(data.name);
    if (!audio) throw new Error("Add an audio file for the beat.");
    const safe = data.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-80) || "beat.mp3";
    const path = `${context.userId}/${data.songId}/${crypto.randomUUID()}-${safe}`;
    const { data: signed, error } = await client.storage
      .from(JOURNAL_MEMO_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !signed) throw new Error("Couldn't start the beat upload. Try again.");
    return { path, token: signed.token };
  });

export const addJournalVoiceMemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        songId: uuid,
        label: z.string().trim().min(1, "Name the memo").max(80),
        r2Key: z.string().trim().min(1).max(500),
        durationSec: z.number().min(0).max(600),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) =>
    addMemo(await db(), context.userId, {
      songId: data.songId,
      label: data.label,
      key: data.r2Key,
      durationSec: data.durationSec,
    }),
  );

export const deleteJournalVoiceMemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ memoId: uuid }).parse(d))
  .handler(async ({ data, context }) => deleteMemo(await db(), context.userId, data.memoId));

// ------------------------------------------------------------------ stickers

const stickerInput = z.object({
  id: uuid.optional(),
  songId: uuid.nullable().optional(),
  stickerAsset: z.string().trim().min(1).max(160),
  targetLocation: z.enum(["cover", "page"]),
  posX: z.number().min(0).max(100),
  posY: z.number().min(0).max(100),
  rotation: z.number().min(-720).max(720),
  scale: z.number().min(0.2).max(4),
});

export const saveJournalSticker = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => stickerInput.parse(d))
  .handler(async ({ data, context }) => saveSticker(await db(), context.userId, data));

export const deleteJournalSticker = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ data, context }) => deleteSticker(await db(), context.userId, data.id));

// ------------------------------------------------------------------ split sheet

export const journalSplitSheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ songId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const client = await db();
    const { data: allowed, error } = await context.supabase.rpc(
      "has_tier" as never,
      { _uid: context.userId, _needed: "collaborate" } as never,
    );
    if (error) throw new Error(`Couldn't check your plan (${error.message}).`);
    if (!allowed)
      return {
        allowed: false as const,
        writers: [] as { name: string; email: string; share: number; role: string }[],
      };
    const writers = await splitWriters(client, context.userId, data.songId);
    return { allowed: true as const, ...writers };
  });

// ------------------------------------------------------------------ producer deals

export const startProducerDeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        songId: uuid,
        producerEmail: emailAddress,
        licenseType: z.enum(["non_exclusive", "limited_non_exclusive", "exclusive"]),
        offerCents: z.number().int().min(0).max(10_000_000),
        shareLyrics: z.boolean(),
        shareMemo: z.boolean(),
        shareKeyBpm: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const client = await db();
    // A deal-room invite is invite mail too: the same daily and per-address limits, and the same opt-out list.
    const recipient = data.producerEmail.toLowerCase();
    const blocked = await journalInviteBlockReason(client, context.userId, recipient);
    if (blocked) throw new Error(blocked);
    const deal = await createDeal(client, context.userId, data);
    const page = await readPage(client, context.userId, data.songId);
    const artist = cleanInviteText(await displayName(client, context.userId)) || "A songwriter";
    const title = cleanInviteText(page.song.title) || "Untitled";
    const { SITE_URL } = await import("@/lib/email-layout");
    const url = `${SITE_URL}/journal/deal/${deal.invite_token}`;
    const emailed = await sendInviteEmail({
      to: recipient,
      subject: `${artist} opened a producer deal for “${title}”`,
      heading: "A deal room is open",
      body: `${artist} wants to work with you on “${title}”. The offer is ${formatCents(data.offerCents)} for a ${data.licenseType.replace(/_/g, " ")} license. Open the room to see what they shared, counter the offer, or accept it.`,
      cta: "Open the deal room",
      url,
      key: `producer-deal-${deal.id}`,
      reason: `${artist} opened a producer deal with you on Came Through Audio.`,
      optOutUrl: await inviteOptOutUrl(recipient),
    });
    if (emailed) {
      await logJournalInvite(client, context.userId, recipient, { dealId: deal.id });
    }
    return { dealId: deal.id, inviteUrl: url, emailed };
  });

export const getProducerDealInvite = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ token: z.string().trim().min(8).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const client = await db();
    const deal = await dealByToken(client, data.token);
    const { data: song } = await client
      .from("journal_songs")
      .select("title")
      .eq("id", deal.song_id)
      .maybeSingle();
    return {
      dealId: deal.id,
      songTitle: (song as { title?: string } | null)?.title || "Untitled",
      artistName: await displayName(client, deal.songwriter_id),
      offerCents: deal.current_offer_cents,
      licenseType: deal.license_type,
      status: deal.status,
      linked: !!deal.producer_id,
    };
  });

export const acceptProducerDealInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ token: z.string().trim().min(8).max(200) }).parse(d))
  .handler(async ({ data, context }) => acceptDeal(await db(), context.userId, data.token));

export const getProducerDeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ dealId: uuid }).parse(d))
  .handler(async ({ data, context }) => readDeal(await db(), context.userId, data.dealId));

export const listProducerDeals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => listDeals(await db(), context.userId));

export const sendProducerDealAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        dealId: uuid,
        action: z.enum([
          "counter_offer",
          "accept",
          "decline",
          "note",
          "stems_delivered",
          "approved",
        ]),
        amountCents: z.number().int().min(0).max(10_000_000).nullable().optional(),
        licenseType: z
          .enum(["non_exclusive", "limited_non_exclusive", "exclusive"])
          .nullable()
          .optional(),
        note: z.string().max(4000).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const client = await db();
    const view = await addDealMessage(client, context.userId, data.dealId, data.action, {
      amountCents: data.amountCents ?? null,
      licenseType: data.licenseType ?? null,
      note: data.note,
    });
    // Approving the delivery is the release: the producer's share moves to their own account now, once. A payout that
    // cannot go yet leaves the row 'pending' and never fails the approval itself.
    if (data.action === "approved") {
      try {
        await releaseDealPayout(client, data.dealId);
      } catch (error) {
        console.error("Producer payout after approval failed:", error);
      }
      return readDeal(client, context.userId, data.dealId);
    }
    return view;
  });

async function stripeForCheckout() {
  const [{ createStripeClient }, { getPaymentsEnvironment }] = await Promise.all([
    import("@/lib/stripe.server"),
    import("@/lib/payments-env"),
  ]);
  return createStripeClient(getPaymentsEnvironment());
}

export const startDealCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ dealId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const client = await db();
    const deal = await readDeal(client, context.userId, data.dealId);
    if (!deal.isSongwriter) throw new Error("Only the songwriter funds the escrow.");
    if (deal.status !== "accepted_awaiting_payment")
      throw new Error("The offer has to be accepted before the escrow can be funded.");
    if (deal.offerCents < 100) throw new Error("Set the agreed amount first.");
    const base = await origin();
    const stripe = await stripeForCheckout();
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `Producer deal · ${deal.songTitle}`,
              description: `${deal.licenseLabel} license. Held in escrow until the stems are approved.`,
            },
            unit_amount: deal.offerCents,
          },
          quantity: 1,
        },
      ],
      success_url: `${base}/workspace?tab=journal&journal=deals&deal=${deal.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/workspace?tab=journal&journal=deals&deal=${deal.id}`,
      client_reference_id: context.userId,
      metadata: { kind: "journal_deal", dealId: deal.id, userId: context.userId },
      payment_intent_data: {
        description: `Came Through Audio producer deal · ${deal.songTitle}`,
        metadata: { kind: "journal_deal", dealId: deal.id },
      },
    });
    if (!session.url) throw new Error("Stripe didn't return a checkout link.");
    await client.from("producer_deals").update({ stripe_session_id: session.id }).eq("id", deal.id);
    return { url: session.url };
  });

export const confirmDealPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ dealId: uuid, sessionId: z.string().min(8).max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const stripe = await stripeForCheckout();
    const session = await stripe.checkout.sessions.retrieve(data.sessionId);
    if (
      session.metadata?.["kind"] !== "journal_deal" ||
      session.metadata?.["dealId"] !== data.dealId
    )
      throw new Error("That payment doesn't belong to this deal.");
    if (session.payment_status !== "paid")
      throw new Error("Stripe hasn't confirmed that payment yet.");
    const intent =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent
          ? session.payment_intent.id
          : "";
    return markDealFunded(await db(), context.userId, data.dealId, intent, session.id);
  });

export const createDealStemUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        dealId: uuid,
        name: z.string().trim().min(1).max(200),
        size: z
          .number()
          .int()
          .positive()
          .max(50 * 1024 * 1024),
        type: z.string().trim().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ path: string; token: string }> => {
    const client = await db();
    const deal = await readDeal(client, context.userId, data.dealId);
    if (!deal.isProducer) throw new Error("Only the producer delivers the stems.");
    if (deal.status !== "escrow_funded")
      throw new Error("The songwriter funds the escrow before the stems are delivered.");
    const safe = data.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-90) || "stems.zip";
    const path = `${context.userId}/deals/${data.dealId}/${crypto.randomUUID()}-${safe}`;
    const { data: signed, error } = await client.storage
      .from(PRODUCER_BEAT_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !signed) throw new Error("Couldn't start the stem upload. Try again.");
    return { path, token: signed.token };
  });

export const recordDealStems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ dealId: uuid, keys: z.array(z.string().min(1).max(500)).min(1).max(40) }).parse(d),
  )
  .handler(async ({ data, context }) =>
    recordStems(await db(), context.userId, data.dealId, data.keys),
  );

// ------------------------------------------------------------------ beat store

/**
 * Whether this writer holds a cleared license for a store beat (founder, 2026-12-09). The demo's export asks before it
 * renders: a paid order for that beat, or a journal page already marked licensed, is what clears it.
 */
export const beatLicenseStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ beatId: uuid }).parse(d))
  .handler(async ({ data, context }): Promise<{ status: "licensed" | "unlicensed_draft" }> => {
    const client = await db();
    const { data: order } = await client
      .from("beat_orders")
      .select("id")
      .eq("beat_id", data.beatId)
      .eq("buyer_id", context.userId)
      .not("paid_at", "is", null)
      .limit(1);
    return { status: order && (order as unknown[]).length ? "licensed" : "unlicensed_draft" };
  });

export const listBeatStore = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({
    beats: await listBeats(await db(), context.userId),
    orders: await listOrders(await db(), context.userId),
    feeBps: BEAT_PLATFORM_FEE_BPS,
  }));

const beatInput = z.object({
  id: uuid.optional(),
  title: z.string().trim().min(1, "Name the beat").max(120),
  musicalKey: z.string().trim().max(20).default(""),
  bpm: z.number().int().min(20).max(300).nullable().default(null),
  genre: z.string().trim().max(60).default(""),
  previewKey: z.string().trim().max(500).default(""),
  taggedPreview: z.boolean().default(true),
  nonExclusiveCents: z.number().int().min(0).max(10_000_000),
  // The four tiers (founder, 2026-12-09). `trackoutCents` is the old third tier's field and now fills Limited Exclusive
  // when the new field is left empty, so an older form keeps working.
  limitedNonExclusiveCents: z.number().int().min(0).max(10_000_000).default(0),
  limitedExclusiveCents: z.number().int().min(0).max(10_000_000).default(0),
  trackoutCents: z.number().int().min(0).max(10_000_000).default(0),
  exclusiveCents: z.number().int().min(0).max(10_000_000),
  requireBuyerProIpi: z.boolean().default(true),
  isPublished: z.boolean().default(true),
  coverKey: z.string().trim().max(500).default(""),
  isPublic: z.boolean().default(false),
  masterMp3Key: z.string().trim().max(500).default(""),
  masterWavKey: z.string().trim().max(500).default(""),
  trackoutZipKey: z.string().trim().max(500).default(""),
});

export const saveProducerBeat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => beatInput.parse(d))
  .handler(async ({ data, context }) => {
    const client = await db();
    // Listing a new beat needs a Beat Store access pass (founder, 2026-12-08). An edit of an existing listing stays open,
    // so a producer whose pass lapsed can still fix or unlist what they already have.
    if (!data.id) {
      const { hasBeatStoreAccess } = await import("@/lib/beat-store-access.server");
      if (!(await hasBeatStoreAccess(client, context.userId)))
        throw new Error(
          "A Came Through Audio Beat Store pass is needed to list a beat. Choose Monthly, Yearly or Lifetime.",
        );
    }
    return saveBeat(client, context.userId, data);
  });

/**
 * A file a licence delivers: the producer uploads it straight to their own folder in the private producer bucket, and
 * only a paid order ever gets a signed link to it. The kind is a closed set, and its size and type are checked here
 * before storage sees the request.
 */
export const createBeatFileUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        beatId: uuid,
        kind: z.enum(["mp3", "wav", "trackout"]),
        name: z.string().trim().min(1).max(200),
        size: z.number().int().positive(),
        type: z.string().trim().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ path: string; token: string }> => {
    const client = await db();
    const beat = await getBeat(client, data.beatId);
    if (beat.producer_id !== context.userId) throw new Error("That beat isn't yours to change.");
    const kind = beatFileKind(data.kind);
    if (!kind) throw new Error("That file kind isn't supported.");
    if (data.size > BEAT_FILE_MAX_BYTES[kind])
      throw new Error("That file is larger than this upload can take.");
    if (!beatFileTypeAllowed(kind, data.type))
      throw new Error("Upload an MP3, a WAV or a ZIP of the trackout stems.");
    const safe = data.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-80) || `${kind}.bin`;
    const path = `${context.userId}/beats/${data.beatId}/${crypto.randomUUID()}-${safe}`;
    const { data: signed, error } = await client.storage
      .from(PRODUCER_BEAT_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !signed) throw new Error("Couldn't start that upload. Try again.");
    return { path, token: signed.token };
  });

/** Record an uploaded deliverable on the beat. The key must sit under this beat's own folder. */
export const saveBeatFileKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        beatId: uuid,
        kind: z.enum(["mp3", "wav", "trackout"]),
        key: z.string().trim().min(1).max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => saveBeatFile(await db(), context.userId, data));

/** Take one deliverable off a listing; the rest stay as they are. */
export const removeBeatFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ beatId: uuid, kind: z.enum(["mp3", "wav", "trackout"]) }).parse(d),
  )
  .handler(async ({ data, context }) => clearBeatFile(await db(), context.userId, data));

/** The paid order's own downloads, as fresh short-lived links. */
export const getBeatDownloads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ orderId: uuid }).parse(d))
  .handler(async ({ data, context }) =>
    listBeatDownloads(await db(), context.userId, data.orderId),
  );

/** A cover image for one beat: uploaded straight to the owner's own folder in the producer bucket. */
export const createBeatCoverUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(200),
        size: z
          .number()
          .int()
          .positive()
          .max(8 * 1024 * 1024),
        type: z.string().trim().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ path: string; token: string }> => {
    const client = await db();
    if (!/^image\//i.test(data.type))
      throw new Error("Cover art has to be a JPG, PNG or WebP image.");
    const safe = data.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-80) || "cover.jpg";
    const path = `${context.userId}/covers/${crypto.randomUUID()}-${safe}`;
    const { data: signed, error } = await client.storage
      .from(PRODUCER_BEAT_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !signed) throw new Error("Couldn't start the cover upload. Try again.");
    return { path, token: signed.token };
  });

/** A producer publishes one beat to its own public page (or takes it down again). */
export const setProducerBeatPublic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid, isPublic: z.boolean() }).parse(d))
  .handler(async ({ data, context }) =>
    setBeatVisibility(await db(), context.userId, data.id, data.isPublic),
  );

/** Public: one beat's page, read without an account. Returns null when it is not published and public. */
export const getPublicBeat = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ slug: z.string().trim().min(1).max(120) }).parse(d))
  .handler(async ({ data }) => publicBeat(await db(), data.slug));

export const deleteProducerBeat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ data, context }) => deleteBeat(await db(), context.userId, data.id));

export const createBeatPreviewUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(200),
        size: z
          .number()
          .int()
          .positive()
          .max(50 * 1024 * 1024),
        type: z.string().trim().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ path: string; token: string }> => {
    const client = await db();
    const safe = data.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-80) || "beat.mp3";
    const path = `${context.userId}/beats/${crypto.randomUUID()}-${safe}`;
    const { data: signed, error } = await client.storage
      .from(PRODUCER_BEAT_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !signed) throw new Error("Couldn't start the preview upload. Try again.");
    return { path, token: signed.token };
  });

/**
 * One Checkout Session for one beat order, shared by the listed price and an accepted offer (founder, 2026-12-07; split
 * routing since 2026-12-09): the amount is always a server-decided number — the tier column or the offer's stored cents —
 * never one from the browser. The session is created ON the producer's connected account, as a direct charge with no fee
 * for an independent producer and for the two non-exclusive tiers, and as a destination charge that keeps CTA's 25% on
 * a signed producer's Limited Exclusive and Exclusive. The house owner's beat settles to CTA (see `saleSplit`).
 */
async function beatCheckout(input: {
  beat: { id: string; title: string; producer_id: string; public_slug?: string | null };
  tier: BeatTier;
  amountCents: number;
  buyerId: string;
  orderId: string;
  offerId?: string | undefined;
}) {
  const base = await origin();
  const client = await db();
  const [{ createBeatStoreStripeClient }, { getPaymentsEnvironment }, { payoutAccount }, { payoutState }] =
    await Promise.all([
      import("@/lib/stripe.server"),
      import("@/lib/payments-env"),
      import("@/lib/payouts.server"),
      import("@/lib/payouts"),
    ]);
    const producerAccount = await payoutAccount(client, input.beat.producer_id);
  // Every route here charges on the producer's account (the house owner's account stands in for CTA until CTA's own
  // Connect account is set up), so it must be able to take card payments as well as receive them.
  if (!producerAccount || payoutState(producerAccount) !== "ready" || !producerAccount.charges_enabled)
    throw new Error(
      "This producer hasn't finished connecting their payout account, so the beat can't be bought yet. Try again later.",
    );
  const { beatSaleRouting, canSellSigned } = await import("@/lib/order-ledger.server");
  const routing = await beatSaleRouting(client, input.beat.producer_id, input.tier, input.amountCents);
  // A label-signed producer who is not the house owner cannot sell a label beat until Connect is complete.
  if (routing.owner.producer_type === "label_signed" && !routing.owner.is_house_owner && !canSellSigned(producerAccount))
    throw new Error("This label beat can't be bought until the producer finishes their payout setup.");
  const stripe = createBeatStoreStripeClient(getPaymentsEnvironment());
  // The producer's own beat page is where the buyer comes back, with the outcome on it. A listing without a public
  // address yet falls back to the journal.
  const slug = input.beat.public_slug?.trim();
  const back = slug
    ? `${base}/beat/${encodeURIComponent(slug)}`
    : `${base}/workspace?tab=journal&journal=beats`;
  // The return names the order and the session it came from, so the beat page can confirm the payment itself when the
  // buyer comes straight back (founder, 2026-12-09). Stripe fills the session id into the link.
  const withStatus = (status: "success" | "cancelled") =>
    `${back}${back.includes("?") ? "&" : "?"}checkout=${status}&order=${input.orderId}${
      status === "success" ? "&session_id={CHECKOUT_SESSION_ID}" : ""
    }`;
  // Which Stripe account takes the charge (founder, 2026-12-10). The house owner's own sale settles to CTA, so it is a
  // platform charge with everything transferred to the house account. A signed producer's sale is a destination charge:
  // the platform takes the card and the application fee, then sends the producer's net to their connected account.
  // An independent's sale stays a direct charge on the producer's own account with no fee.
  const houseSale = routing.owner.is_house_owner && routing.split.chargeAccount !== "connect";
  // A signed producer's sale is always a destination charge, even at 0% (founder, 2026-12-10): its non-exclusive
  // tiers used a charge on the producer's own account, which needs a secret key that can act for that account. One
  // direction for every signed sale means one kind of key, and the account check in Admin can say if it is missing.
  const destination = routing.split.payoutMode === "settled_connect_split";
  const platformCharge = houseSale || destination;
  // A refusal is logged with its Stripe reason before it reaches the buyer, so Admin's Beat Store check can say why a
  // purchase failed instead of leaving staff to guess (founder, 2026-12-10).
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: {
            name: `${input.beat.title} · ${input.tier.replace(/_/g, " ")}`,
            description: `Beat license from ${await displayName(client, input.beat.producer_id)}.`,
          },
          unit_amount: input.amountCents,
        },
        quantity: 1,
      },
    ],
    success_url: withStatus("success"),
    cancel_url: withStatus("cancelled"),
    client_reference_id: input.buyerId,
    metadata: {
      kind: "beat_order",
      orderId: input.orderId,
      beatId: input.beat.id,
      userId: input.buyerId,
      ...(input.offerId ? { offerId: input.offerId } : {}),
    },
    payment_intent_data: {
      description: `Came Through Audio beat license · ${input.beat.title}`,
      metadata: {
        kind: "beat_order",
        orderId: input.orderId,
        splitMode: routing.split.payoutMode,
        ...(input.offerId ? { offerId: input.offerId } : {}),
      },
      // CTA's cut as the application fee: 0% for an independent producer and the two non-exclusive tiers, 25% of gross
      // for a signed producer's Limited Exclusive and Exclusive, and the whole amount on the house owner's sale. The
      // transfer then carries what is left to the connected account, so the fee stays on CTA's balance (never reversed).
      ...(routing.split.applicationFeeCents > 0
        ? { application_fee_amount: routing.split.applicationFeeCents }
        : {}),
      ...(platformCharge
        ? {
            transfer_data: {
              destination: producerAccount.stripe_account_id,
              ...(routing.split.producerNet > 0 ? { amount: routing.split.producerNet } : {}),
            },
          }
        : {}),
    },
  }, platformCharge ? undefined : { stripeAccount: producerAccount.stripe_account_id }).catch(async (error: unknown) => {
    const { logStoreFailure } = await import("@/lib/store-failure.server");
    await logStoreFailure(client, error, "beat checkout session");
    throw error;
  });
  if (!session.url) throw new Error("Stripe didn't return a checkout link.");
  await client
    .from("beat_orders")
    .update({ stripe_session_id: session.id })
    .eq("id", input.orderId);
  return { url: session.url, orderId: input.orderId };
}

export const buyProducerBeat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        beatId: uuid,
        tier: z.enum(["non_exclusive", "limited_non_exclusive", "limited_exclusive", "exclusive"]),
        legalName: z.string().trim().min(1, "Add your legal name").max(160),
        pro: z.string().trim().max(40).default(""),
        ipi: z.string().trim().max(40).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const client = await db();
    const beat = await getBeat(client, data.beatId);
    if (beat.is_exclusive_sold) throw new Error("This beat has been sold exclusively and is off the store.");
    if (beat.require_buyer_pro_ipi && (!data.pro.trim() || !data.ipi.trim()))
      throw new Error("This producer needs your PRO and IPI number before the license is issued.");
    const amount = beatPrice(beat, data.tier as BeatTier);
    if (amount < 100) throw new Error("This license isn't priced yet.");
    const order = await openOrder(client, context.userId, {
      beat,
      tier: data.tier as BeatTier,
      amountCents: amount,
      legalName: data.legalName,
      pro: data.pro,
      ipi: data.ipi,
    });
    return beatCheckout({
      beat,
      tier: data.tier as BeatTier,
      amountCents: amount,
      buyerId: context.userId,
      orderId: order.id,
    }).catch(async (error: unknown) => {
      // The beat page stays put when the producer can't take money yet, so drop the order that never reached Stripe
      // instead of stacking another "Awaiting payment" row (founder, 2026-12-09).
      await discardOrder(client, order.id);
      throw error;
    });
  });

/** A buyer's price for a licence, sent to the producer instead of paying the listed one (founder, 2026-12-07). */
export const offerBeatLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        beatId: uuid,
        tier: z.enum(["non_exclusive", "limited_non_exclusive", "limited_exclusive", "exclusive"]),
        amountCents: z.number().int().min(100, "Name an offer of at least $1.").max(10_000_000),
        legalName: z.string().trim().min(1, "Add your legal name").max(160),
        pro: z.string().trim().max(40).default(""),
        ipi: z.string().trim().max(40).default(""),
        message: z.string().trim().max(500).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const client = await db();
    // A card is saved before an offer is sent (founder, 2026-12-07): acceptance charges it straight away, so an offer
    // from an account with no card would leave the producer holding an acceptance nobody can collect.
    const card = await readBuyerCard(client, context.userId);
    if (!card?.payment_method_id)
      throw new Error(
        "Add a card before you make an offer — the producer's acceptance charges it and delivers the beat.",
      );
    const offer = await createBeatOffer(client, context.userId, {
      beatId: data.beatId,
      tier: data.tier,
      amountCents: data.amountCents,
      legalName: data.legalName,
      pro: data.pro,
      ipi: data.ipi,
      message: data.message,
    });
    return offer;
  });

/**
 * The producer takes the offer (founder, 2026-12-07). The buyer's saved card is charged at the offered amount straight
 * away, so the licence lands without a second step; when the card needs the buyer present, or there is no card, the
 * buyer gets the checkout link by email instead and the producer never leaves the page. A charge alone can mark the
 * order paid — the amount always comes from the offer row.
 */
export const acceptBeatLicenseOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const client = await db();
    const offer = await acceptBeatOffer(client, context.userId, data.id);
    const beat = await getBeat(client, offer.beat_id);
    if (!beat.is_published) throw new Error("That beat isn't for sale anymore.");
    if (beat.require_buyer_pro_ipi && (!offer.buyer_pro.trim() || !offer.buyer_ipi.trim()))
      throw new Error("That buyer hasn't given a PRO and IPI yet.");
    const order =
      (await orderForOffer(client, offer.id, offer.buyer_id)) ??
      (await openOrder(client, offer.buyer_id, {
        beat,
        tier: offer.license_tier as BeatTier,
        amountCents: offer.amount_cents,
        legalName: offer.buyer_legal_name,
        pro: offer.buyer_pro,
        ipi: offer.buyer_ipi,
        offerId: offer.id,
      }));

    const [{ createBeatStoreStripeClient }, { getPaymentsEnvironment }, { payoutAccount }, { payoutState }] =
      await Promise.all([
        import("@/lib/stripe.server"),
        import("@/lib/payments-env"),
        import("@/lib/payouts.server"),
        import("@/lib/payouts"),
      ]);
    const producerAccount = await payoutAccount(client, beat.producer_id);
    const card = await readBuyerCard(client, offer.buyer_id);
    let charge: ChargeOutcome | "no_card" = "no_card";
    let paymentIntentId = "";
    if (
      card?.payment_method_id &&
      producerAccount &&
      payoutState(producerAccount) === "ready" &&
      producerAccount.charges_enabled
    ) {
      try {
        const stripe = createBeatStoreStripeClient(getPaymentsEnvironment());
        const accountId = producerAccount.stripe_account_id;
        // A beat sale is a direct charge on the producer's own account (founder, 2026-12-08), and the buyer's saved card
        // lives on the platform account. Stripe's clone path copies the card onto the connected account, so the accepted
        // offer is charged there and Came Through Audio takes nothing from it.
        const cloned = await stripe.paymentMethods.create(
          { payment_method: card.payment_method_id },
          { stripeAccount: accountId },
        );
        const customer = await stripe.customers.create(
          { metadata: { userId: offer.buyer_id, kind: "beat_buyer" } },
          { stripeAccount: accountId },
        );
        await stripe.paymentMethods.attach(
          cloned.id,
          { customer: customer.id },
          { stripeAccount: accountId },
        );
        const intent = await stripe.paymentIntents.create(
          {
            amount: order.amount_cents,
            currency: "usd",
            customer: customer.id,
            payment_method: cloned.id,
            off_session: true,
            confirm: true,
            description: `Came Through Audio beat license · ${beat.title}`,
            metadata: {
              kind: "beat_order",
              orderId: order.id,
              beatId: beat.id,
              userId: offer.buyer_id,
            },
          },
          { idempotencyKey: `beat-offer-${offer.id}`, stripeAccount: accountId },
        );
        paymentIntentId = intent.id;
        charge =
          intent.status === "succeeded"
            ? "succeeded"
            : chargeOutcome(intent.last_payment_error?.code ?? null);
        // An accepted offer is a sale like any other, so CTA's 25% on a signed producer's exclusive must be recorded
        // here too (founder, 2026-12-10). It is logged only; the money still goes to the producer's account whole.
      } catch (error) {
        // A decline is an answer, not a crash: the buyer finishes on a checkout link instead.
        charge = chargeOutcome((error as { code?: string }).code ?? null);
        if (charge === "failed")
          console.error("Off-session charge for an accepted offer failed", error);
      }
    }

    const settlement = offerSettlement(charge);
    if (settlement === "paid") {
      await recordOrderPaid(client, order.id, paymentIntentId, `offer:${offer.id}`);
      try {
        const { beatSaleRouting, recordSplit } = await import("@/lib/order-ledger.server");
        const routing = await beatSaleRouting(client, beat.producer_id, offer.license_tier, order.amount_cents);
        await recordSplit(client, {
          orderId: order.id,
          beatId: order.beat_id,
          producerId: beat.producer_id,
          storeOwnerType: routing.owner.producer_type === "label_signed" ? "cta_label" : "independent",
          licenseTier: offer.license_tier,
          gross: order.amount_cents,
          ctaCut: routing.split.ctaCut,
          producerNet: routing.split.producerNet,
          payoutMode: routing.split.payoutMode,
          payoutReference: paymentIntentId,
          stripeAccountId: routing.account?.stripe_account_id ?? null,
        });
      } catch (error) {
        console.error("Beat order was paid but its split wasn't recorded:", error);
      }
      try {
        // Funds were charged on the producer's account, so nothing is owed or transferred: the order is simply paid.
        const { markDirectOrderPaid } = await import("@/lib/payouts.server");
        await markDirectOrderPaid(client, order.id);
      } catch (error) {
        console.error(`Accepted offer ${offer.id} was paid but its order wasn't marked paid:`, error);
      }
    }

    // Either way the buyer hears: a receipt with the downloads, or the link that finishes the payment.
    let checkoutUrl: string | null = null;
    if (settlement === "needs_payment")
      checkoutUrl = (
        await beatCheckout({
          beat,
          tier: offer.license_tier as BeatTier,
          amountCents: offer.amount_cents,
          buyerId: offer.buyer_id,
          orderId: order.id,
          offerId: offer.id,
        })
      ).url;
    const { sendBeatOfferAcceptedEmail } = await import("@/lib/beat-delivery.server");
    await sendBeatOfferAcceptedEmail(client, offer.id, {
      checkoutUrl,
      paid: settlement === "paid",
    });
    return { status: settlement, orderId: order.id };
  });

/** The buyer starts saving a card: Stripe's setup checkout returns to the journal with `card=saved`. */
export const startCardSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const client = await db();
    const stripe = await stripeForCheckout();
    let card = await readBuyerCard(client, context.userId);
    if (!card) {
      const { data: buyer } = await context.supabase.auth.getUser();
      const customer = await stripe.customers.create(
        {
          ...(buyer.user?.email ? { email: buyer.user.email } : {}),
          metadata: { userId: context.userId, kind: "beat_buyer" },
        },
        { idempotencyKey: `beat-customer-${context.userId}` },
      );
      await ensureBuyerCardCustomer(client, context.userId, customer.id);
      card = await readBuyerCard(client, context.userId);
    }
    const base = await origin();
    const session = await stripe.checkout.sessions.create({
      mode: "setup",
      customer: card!.stripe_customer_id,
      success_url: `${base}/workspace?tab=journal&journal=beats&card=saved`,
      cancel_url: `${base}/workspace?tab=journal&journal=beats`,
      metadata: { kind: "card_setup", userId: context.userId },
    });
    if (!session.url) throw new Error("Stripe didn't return a card setup link.");
    return { url: session.url };
  });

/** What the offer form checks before it lets a buyer send one. */
export const cardOnFile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const card = await readBuyerCard(await db(), context.userId);
    if (!card?.payment_method_id) return null;
    return { brand: card.brand, last4: card.last4 };
  });

/** An accepted offer the card could not finish: a fresh checkout link for its buyer, who alone can open it. */
export const payAcceptedOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ offerId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const client = await db();
    const { data: offerRow } = await client
      .from("beat_offers")
      .select("*")
      .eq("id", data.offerId)
      .maybeSingle();
    if (!offerRow || offerRow.buyer_id !== context.userId)
      throw new Error("That offer belongs to another buyer.");
    if (offerRow.status !== "accepted")
      throw new Error("The producer hasn't accepted that offer yet.");
    const order = await orderForOffer(client, data.offerId, context.userId);
    if (!order)
      throw new Error("That offer has no order yet — ask the producer to accept it again.");
    if (order.paid_at) return { paid: true as const, url: null };
    const beat = await getBeat(client, order.beat_id);
    const session = await beatCheckout({
      beat,
      tier: order.license_tier as BeatTier,
      amountCents: order.amount_cents,
      buyerId: context.userId,
      orderId: order.id,
      offerId: order.offer_id ?? undefined,
    });
    return { paid: false as const, url: session.url };
  });

export const declineBeatLicenseOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ data, context }) => declineBeatOffer(await db(), context.userId, data.id));

export const withdrawBeatLicenseOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: uuid }).parse(d))
  .handler(async ({ data, context }) => withdrawBeatOffer(await db(), context.userId, data.id));

/** The producer's inbox of offers, and the buyer's own list. Each returns only the caller's rows. */
export const listMyBeatOffers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => listProducerBeatOffers(await db(), context.userId));

export const listOffersIMade = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => listBuyerBeatOffers(await db(), context.userId));

export const confirmBeatOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        orderId: uuid,
        // The return link carries the session; an older link, or one whose session id was dropped, falls back to the
        // session recorded on the order, which checkout itself wrote.
        sessionId: z.string().min(8).max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const client = await db();
    // A beat sale is a direct charge on the producer's account (founder, 2026-12-08), so the session is read there. An
    // older order paid on the platform account still reads through the ordinary client.
    const { data: orderRow } = await client
      .from("beat_orders")
      .select("producer_id, buyer_id, stripe_session_id")
      .eq("id", data.orderId)
      .maybeSingle();
    const order = orderRow as {
      producer_id: string;
      buyer_id: string;
      stripe_session_id: string | null;
    } | null;
    // Only the order's own buyer can ask it to be confirmed; the mark below checks it again.
    if (!order) throw new Error("That order doesn't exist.");
    if (order.buyer_id !== context.userId) throw new Error("That order belongs to another buyer.");
    const sessionId = data.sessionId || order.stripe_session_id || "";
    if (!sessionId) throw new Error("That order has no payment to check yet.");
    const [{ createBeatStoreStripeClient }, { getPaymentsEnvironment }, { payoutAccount }] =
      await Promise.all([
        import("@/lib/stripe.server"),
        import("@/lib/payments-env"),
        import("@/lib/payouts.server"),
      ]);
    const producerAccount = await payoutAccount(client, order.producer_id);
    const direct = !!producerAccount?.charges_enabled;
    const stripe = direct
      ? createBeatStoreStripeClient(getPaymentsEnvironment())
      : await stripeForCheckout();
    const session = await stripe.checkout.sessions.retrieve(
      sessionId,
      undefined,
      direct ? { stripeAccount: producerAccount!.stripe_account_id } : undefined,
    );
    if (
      session.metadata?.["kind"] !== "beat_order" ||
      session.metadata?.["orderId"] !== data.orderId
    )
      throw new Error("That payment doesn't belong to this order.");
    if (session.payment_status !== "paid")
      throw new Error("Stripe hasn't confirmed that payment yet.");
    const intent =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent
          ? session.payment_intent.id
          : "";
    const paid = await markOrderPaid(client, context.userId, data.orderId, intent, session.id);
    // The money was charged on the producer's own account, so nothing is owed or transferred: the order is paid.
    try {
      const { markDirectOrderPaid } = await import("@/lib/payouts.server");
      await markDirectOrderPaid(client, data.orderId);
    } catch (error) {
      console.error("Beat order was paid but its order wasn't marked paid:", error);
    }
    return paid;
  });

// ------------------------------------------------------------------ producer payouts

/**
 * A missing Stripe key is a deployment gap the member can neither see nor fix, so the toast says payouts are not on yet
 * rather than naming an environment variable. Anything else keeps its own message.
 */
function payoutError(error: unknown): Error {
  if (error instanceof Error && /is not configured/.test(error.message))
    return new Error("Payouts aren't switched on yet. Please try again shortly.");
  // Stripe refuses a new account until the platform itself has signed up for Connect (founder, 2026-12-10). Say where
  // that is done, instead of showing the producer the raw Stripe sentence about a dashboard they cannot open.
  if (error instanceof Error && /signed up for Connect/i.test(error.message))
    return new Error(
      "Bank setup is not open yet: the store owner must finish the Stripe Connect signup at dashboard.stripe.com/connect. Then try again.",
    );
  return error instanceof Error ? error : new Error("Couldn't reach payouts. Try again.");
}

export const getJournalPayoutStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => payoutStatus(await db(), context.userId));

/** The producer's one-time Stripe setup: a bank account and identity details, collected by Stripe itself. */
export const startJournalPayoutOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const claims = context.claims as { email?: unknown };
    const email = typeof claims.email === "string" ? claims.email : "";
    try {
      return await startPayoutOnboarding(await db(), context.userId, email, await origin());
    } catch (error) {
      throw payoutError(error);
    }
  });

/** Back from Stripe's setup: re-read the account so the page says ready the moment it is. */
export const refreshJournalPayoutStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      return await syncPayoutAccount(await db(), context.userId);
    } catch (error) {
      throw payoutError(error);
    }
  });

/** A payout that could not go when the work was approved (no account yet, or Stripe paused it) can be sent again. */
export const retryJournalPayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ dealId: uuid.optional(), orderId: uuid.optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const client = await db();
    if (!data.dealId && !data.orderId) throw new Error("Name the deal or order to pay.");
    try {
      if (data.dealId) {
        const { data: row } = await client
          .from("producer_deals")
          .select("producer_id")
          .eq("id", data.dealId)
          .maybeSingle();
        if (!row || row.producer_id !== context.userId)
          throw new Error("Only the producer is paid for this deal.");
        return { result: await releaseDealPayout(client, data.dealId) };
      }
      const { data: row } = await client
        .from("beat_orders")
        .select("producer_id")
        .eq("id", data.orderId!)
        .maybeSingle();
      if (!row || row.producer_id !== context.userId)
        throw new Error("Only the producer is paid for this order.");
      return { result: await releaseOrderPayout(client, data.orderId!) };
    } catch (error) {
      throw payoutError(error);
    }
  });

export type {
  BeatView,
  CollaboratorView,
  CommentView,
  CoverView,
  DealView,
  MemoView,
  OrderView,
  SongPage,
  SongSummary,
  StickerView,
  VersionView,
} from "@/lib/journal.server";
