import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  BEAT_PLATFORM_FEE_BPS,
  GENRE_VOICINGS,
  JOURNAL_MEMO_BUCKET,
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
import {
  acceptDeal,
  acceptJournalInviteToken,
  addComment,
  addDealMessage,
  addMemo,
  createDeal,
  createJournalInvite,
  createSong,
  dealByToken,
  deleteBeat,
  deleteMemo,
  deleteSong,
  deleteSticker,
  displayName,
  getBeat,
  inviteByToken,
  listBeats,
  listDeals,
  listOrders,
  markDealFunded,
  markOrderPaid,
  openOrder,
  readCover,
  readDeal,
  readPage,
  recordStems,
  removeCollaborator,
  renameBook,
  requireSong,
  saveBeat,
  saveSong,
  saveSticker,
  setReminder,
  setTheme,
  splitWriters,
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
    { reason: input.reason, preheader: input.heading },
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

    const invite = await createJournalInvite(client, context.userId, data);
    const artist = await displayName(client, context.userId);
    const path = journalInvitePath(invite.invite_token);
    // Mail always points at the published site, never at the preview host the request arrived on.
    const { SITE_URL } = await import("@/lib/email-layout");
    const url = `${SITE_URL}${path}`;
    const emailed = await sendInviteEmail({
      to: data.email,
      subject: `${artist} invited you to write “${page.song.title || "Untitled"}”`,
      heading: "Your first stop before distribution",
      body: `${artist} invited you to collaborate on their new song “${page.song.title || "Untitled"}” in the Songwriter's Journal. The page is free to open: your ${data.share}% share and ${data.permission === "edit" ? "edit" : "view and comment"} permission are already set.`,
      cta: "Join Collaboration Session",
      url,
      key: `journal-invite-${invite.id}`,
      reason: `${artist} added you as a co-writer on “${page.song.title || "Untitled"}”.`,
    });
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
    const deal = await createDeal(client, context.userId, data);
    const page = await readPage(client, context.userId, data.songId);
    const artist = await displayName(client, context.userId);
    const { SITE_URL } = await import("@/lib/email-layout");
    const url = `${SITE_URL}/journal/deal/${deal.invite_token}`;
    const emailed = await sendInviteEmail({
      to: data.producerEmail,
      subject: `${artist} opened a producer deal for “${page.song.title || "Untitled"}”`,
      heading: "A deal room is open",
      body: `${artist} wants to work with you on “${page.song.title || "Untitled"}”. The offer is ${formatCents(data.offerCents)} for a ${data.licenseType.replace(/_/g, " ")} license. Open the room to see what they shared, counter the offer, or accept it.`,
      cta: "Open the deal room",
      url,
      key: `producer-deal-${deal.id}`,
      reason: `${artist} opened a producer deal with you on Came Through Audio.`,
    });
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
  .handler(async ({ data, context }) =>
    addDealMessage(await db(), context.userId, data.dealId, data.action, {
      amountCents: data.amountCents ?? null,
      licenseType: data.licenseType ?? null,
      note: data.note,
    }),
  );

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
      success_url: `${base}/workspace?tab=learn&journal=deals&deal=${deal.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/workspace?tab=learn&journal=deals&deal=${deal.id}`,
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
  trackoutCents: z.number().int().min(0).max(10_000_000),
  exclusiveCents: z.number().int().min(0).max(10_000_000),
  requireBuyerProIpi: z.boolean().default(true),
  isPublished: z.boolean().default(true),
});

export const saveProducerBeat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => beatInput.parse(d))
  .handler(async ({ data, context }) => saveBeat(await db(), context.userId, data));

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

export const buyProducerBeat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        beatId: uuid,
        tier: z.enum(["non_exclusive", "trackout", "exclusive"]),
        legalName: z.string().trim().min(1, "Add your legal name").max(160),
        pro: z.string().trim().max(40).default(""),
        ipi: z.string().trim().max(40).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const client = await db();
    const beat = await getBeat(client, data.beatId);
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
    const base = await origin();
    const stripe = await stripeForCheckout();
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `${beat.title} · ${data.tier.replace(/_/g, " ")}`,
              description: `Beat license from ${await displayName(client, beat.producer_id)}.`,
            },
            unit_amount: amount,
          },
          quantity: 1,
        },
      ],
      success_url: `${base}/workspace?tab=learn&journal=beats&order=${order.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/workspace?tab=learn&journal=beats`,
      client_reference_id: context.userId,
      metadata: { kind: "beat_order", orderId: order.id, beatId: beat.id, userId: context.userId },
      payment_intent_data: {
        description: `Came Through Audio beat license · ${beat.title}`,
        metadata: { kind: "beat_order", orderId: order.id },
      },
    });
    if (!session.url) throw new Error("Stripe didn't return a checkout link.");
    await client.from("beat_orders").update({ stripe_session_id: session.id }).eq("id", order.id);
    return { url: session.url, orderId: order.id };
  });

export const confirmBeatOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ orderId: uuid, sessionId: z.string().min(8).max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const stripe = await stripeForCheckout();
    const session = await stripe.checkout.sessions.retrieve(data.sessionId);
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
    return markOrderPaid(await db(), context.userId, data.orderId, intent, session.id);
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
