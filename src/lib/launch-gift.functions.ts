import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { emailLayout, escapeHtml, SITE_URL } from "./email-layout";
import { mailKey, sendMail, type MailResult } from "./mailer";
import { COMPANY_LEGAL_NAME } from "./contract-blueprints";
import { getPaymentsEnvironment } from "./payments-env";
import {
  giftDay,
  launchGiftEnd,
  launchGiftId,
  LAUNCH_GIFT_PLAN,
  LAUNCH_GIFT_PRICE_ID,
} from "./launch-gift";

/**
 * The launch gift promised in the testimonial release (§11): a free 3-month Catalog Management account.
 *
 * It is automatic (founder, 2026-11-28): the server starts the three months for a signer the moment their signature
 * lands, and Admin → Company Contracts catches up anyone who signed before that. Nobody has to claim it, and a super
 * admin never has to press a button for someone who already has an account. The /launch-gift page stays as the safety
 * net: a signer whose account appeared later starts it there themselves.
 *
 * Like collaborator trials, it's a server-written plan row the browser can never write: its id
 * `launch_gift_<party id>` links it to the signed release (one gift per signer) and records what started it.
 *
 * Who counts: everyone who has signed a release, from the moment they sign. Two things used to hide them — the release
 * goes out in two versions (the built-in blueprint, and the founder's saved-template wording, which saves as blueprint
 * "custom"), and the company countersigns last, so a release stayed "sent" long after its participant had signed. A
 * release is therefore recognised by its §11 wording as well as its blueprint, and it counts while it is still out for
 * signature.
 *
 * A signer's gift needs a free account with the address they signed with. Until that account exists we email them the
 * address to use, and the gift waits for them.
 */
const RELEASES = ["company-testimonial-release", "photo-video-release"];
/** The release's §11 heading, in the signed text, so a saved-template or reworded copy still counts. */
const GIFT_CLAUSE = /launch gift/i;

export type LaunchGiftRow = {
  partyId: string;
  contractTitle: string;
  name: string;
  email: string;
  signedAt: string;
  hasAccount: boolean;
  giftEndsAt: string | null;
};

/** The signed-in person's own gift: the release they signed, and whether it is running or still theirs to start. */
export type MyLaunchGift = {
  contractTitle: string;
  name: string;
  signedAt: string;
  startsAt: string | null;
  endsAt: string | null;
  canStart: boolean;
};

async function adminDb() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

type Db = Awaited<ReturnType<typeof adminDb>>;

async function superAdminDb(context: {
  supabase: {
    rpc: (
      fn: "has_role",
      args: { _user_id: string; _role: "super_admin" },
    ) => PromiseLike<{ data: unknown }>;
  };
  userId: string;
}) {
  const { data: isSuper } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (!isSuper) throw new Error("Only super admins can grant launch gifts.");
  return adminDb();
}

type ReleaseContract = {
  id: string;
  title: string;
  blueprint: string;
  status: string;
  body?: string | null;
};

type ReleaseParty = {
  id: string;
  legal_name: string;
  email: string;
  signed_at: string | null;
  contract_id: string;
};

/** Either version of the release: the built-in blueprint, or saved-template or reworded wording that keeps §11. */
const isRelease = (c: ReleaseContract) =>
  RELEASES.includes(c.blueprint) || GIFT_CLAUSE.test(c.body ?? "");

/** Every release that is or has been out for signature, whichever version it was sent as. */
async function releaseContracts(db: Db) {
  const columns = "id, title, blueprint, status, body";
  const [{ data: byBlueprint }, { data: byText }] = await Promise.all([
    db
      .from("contracts" as never)
      .select(columns)
      .in("blueprint", RELEASES)
      .in("status", ["sent", "signed"]),
    db
      .from("contracts" as never)
      .select(columns)
      .ilike("body", "%LAUNCH GIFT%")
      .in("status", ["sent", "signed"]),
  ]);
  const all = new Map<string, ReleaseContract>();
  for (const c of [...(byBlueprint ?? []), ...(byText ?? [])] as ReleaseContract[])
    all.set(c.id, c);
  return [...all.values()].filter(isRelease);
}

/** The gift row, if it has been started: `launch_gift_<party id>` is the record, so this is the whole check. */
async function giftRow(db: Db, partyId: string) {
  const { data } = await db
    .from("subscriptions")
    .select("current_period_start, current_period_end, status")
    .eq("paddle_subscription_id", launchGiftId(partyId))
    .maybeSingle();
  return data as {
    current_period_start: string | null;
    current_period_end: string | null;
    status: string;
  } | null;
}

/** The account's own email, which is the proof that the release was signed by them: the link was sent there. */
const claimantEmail = (context: { claims: unknown }) =>
  String((context.claims as { email?: string } | null)?.email ?? "").trim();

/** The releases this account signed in its own name, earliest first. */
async function ownReleaseParties(db: Db, email: string) {
  const [{ data }, releases] = await Promise.all([
    email
      ? db
          .from("contract_parties" as never)
          .select("id, legal_name, email, signed_at, contract_id")
          .eq("is_owner", false)
          .not("signed_at", "is", null)
          // Escaped, so `%` or `_` in an address is a literal character, never a wildcard.
          .ilike("email", email.replace(/[\\%_]/g, (c) => `\\${c}`))
      : Promise.resolve({ data: [] as unknown[] }),
    releaseContracts(db),
  ]);
  const titles = new Map(releases.map((c) => [c.id, c.title]));
  const mine = email.toLowerCase();
  const parties = ((data ?? []) as unknown as ReleaseParty[])
    .filter((p) => (p.email ?? "").trim().toLowerCase() === mine)
    .filter((p) => titles.has(p.contract_id))
    .sort((a, b) => (a.signed_at ?? "").localeCompare(b.signed_at ?? ""));
  return { parties, titles };
}

/** Every signer of a release, newest signature first, whatever their account looks like. */
async function signedReleaseParties(db: Db) {
  const releases = await releaseContracts(db);
  const titles = new Map(releases.map((c) => [c.id, c.title]));
  if (!titles.size) return { parties: [] as ReleaseParty[], titles };
  const { data, error } = await db
    .from("contract_parties" as never)
    .select("id, legal_name, email, signed_at, contract_id")
    .in("contract_id", [...titles.keys()])
    .eq("is_owner", false)
    .not("signed_at", "is", null)
    .order("signed_at", { ascending: false });
  if (error) throw new Error("Couldn't load signed releases.");
  return { parties: (data ?? []) as unknown as ReleaseParty[], titles };
}

/**
 * One loud line when a gift email doesn't go out (founder, 2026-11-28).
 *
 * The three months are already written by the time the send runs, so a failed send leaves a signer with a running gift
 * and no message telling them. This line and the Resend email button in Admin → Launch gifts are the whole recovery
 * path, and `no-key` names the missing variable, because on a host with no sending key every gift email fails.
 */
function reportGiftEmailFailure(what: string, partyId: string, email: string, res: MailResult) {
  const reason = res.status ?? res.detail ?? "network";
  console.error(
    `[launch-gift] ${what} FAILED for party ${partyId} (${email}) [${reason}]` +
      (res.detail === "no-key"
        ? " — no sending key on this host: set RESEND_API_KEY on the app Worker (Settings → Variables and Secrets)."
        : " — the gift stands; resend it from Admin → Company Contracts → Launch gifts."),
  );
}

/** The active-gift email, built in one place so the first send and a resend can never drift apart. */
async function sendActiveGiftEmail(
  party: { id: string; legal_name: string; email: string },
  end: Date,
  key: string,
): Promise<boolean> {
  const email = party.email.trim();
  const html = emailLayout(
    `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">Your launch gift</p>
<h1 style="font-size:24px;margin:8px 0 16px">${LAUNCH_GIFT_PLAN}, free for 3 months</h1>
<p style="font-size:15px;line-height:1.6">Hi ${escapeHtml(party.legal_name || "there")}, thank you for signing our Photo, Video &amp; Testimonial Release. Your free ${LAUNCH_GIFT_PLAN} account is active now, through ${giftDay(end)}. Every tool is open: your catalog, splits, WAV embedding, contracts and blueprints.</p>
<p style="font-size:15px;line-height:1.6">Use this email address to sign in: <strong>${escapeHtml(email)}</strong></p>
<a href="${SITE_URL}/workspace" style="display:inline-block;background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:8px">Open your workspace</a>
<p style="font-size:13px;line-height:1.6;color:#555">It ends on its own in 3 months; you won't be charged, and nothing renews.</p>
`,
    {
      reason: `You're receiving this because you signed a testimonial release with ${COMPANY_LEGAL_NAME}, which includes this launch gift.`,
    },
  );
  const res = await sendMail({
    from: "collaborate",
    to: [email],
    subject: `Your free 3 months of ${LAUNCH_GIFT_PLAN} are active`,
    html,
    key,
  });
  if (!res.ok) reportGiftEmailFailure("ACTIVE-GIFT EMAIL", party.id, email, res);
  return res.ok;
}

/** Starts the 3 months from today, then emails them. Called only once per party — the caller checks the row first. */
async function startGift(
  db: Db,
  party: { id: string; legal_name: string; email: string },
  userId: string,
  startedBy: string | null,
) {
  const start = new Date();
  const end = launchGiftEnd(start);
  const { error } = await db.from("subscriptions").insert({
    user_id: userId,
    paddle_subscription_id: launchGiftId(party.id),
    paddle_customer_id: startedBy ? `granted_by_${startedBy}` : "granted_automatically",
    product_id: "launch_gift",
    price_id: LAUNCH_GIFT_PRICE_ID,
    status: "active",
    cancel_at_period_end: true,
    current_period_start: start.toISOString(),
    current_period_end: end.toISOString(),
    environment: getPaymentsEnvironment(),
  });
  if (error) throw new Error("Couldn't start the gift. Try again.");

  await sendActiveGiftEmail(party, end, mailKey("launch-gift", party.id));
  return end;
}

/** Tells a signer whose account isn't here yet which address to use. Resend drops a repeat of the same key. */
async function sendReservedGift(party: { id: string; legal_name: string; email: string }) {
  const email = party.email.trim();
  const html = emailLayout(
    `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">Your launch gift</p>
<h1 style="font-size:24px;margin:8px 0 16px">${LAUNCH_GIFT_PLAN}, free for 3 months, is reserved</h1>
<p style="font-size:15px;line-height:1.6">Hi ${escapeHtml(party.legal_name || "there")}, thank you for signing our Photo, Video &amp; Testimonial Release. Your launch gift is reserved: three free months of ${LAUNCH_GIFT_PLAN}.</p>
<p style="font-size:15px;line-height:1.6">It goes on the account that uses this email address: <strong>${escapeHtml(email)}</strong>. Create your free account with that same address (or sign in if you already have one) and the three months are applied for you.</p>
<a href="${SITE_URL}/launch-gift" style="display:inline-block;background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:8px">Use this email to sign up</a>
<p style="font-size:13px;line-height:1.6;color:#555">Already signed up with a different address? Reply to this email and we'll move the gift for you.</p>
`,
    {
      reason: `You're receiving this because you signed a testimonial release with ${COMPANY_LEGAL_NAME}, which includes this launch gift.`,
    },
  );
  const res = await sendMail({
    from: "collaborate",
    to: [email],
    subject: `Your free 3 months of ${LAUNCH_GIFT_PLAN} are reserved`,
    html,
    key: mailKey("launch-gift-waiting", party.id),
  });
  if (!res.ok) reportGiftEmailFailure("RESERVED-GIFT EMAIL", party.id, email, res);
  return res.ok;
}

/**
 * The automatic grant for one signed release participant: start the three months when their account exists, otherwise
 * email which address to use. Safe to call again and again — the gift row is the record, and the waiting email has one
 * idempotency key.
 */
async function autoGrant(db: Db, party: ReleaseParty, startedBy: string | null) {
  const existing = await giftRow(db, party.id);
  if (existing) return { endsAt: existing.current_period_end, started: false };
  const { data: userId } = await db.rpc(
    "user_id_by_email" as never,
    { _email: party.email.trim() } as never,
  );
  if (!userId) {
    await sendReservedGift(party).catch((e) =>
      console.error("[launch-gift] reserved email failed", e instanceof Error ? e.message : e),
    );
    return { endsAt: null, started: false };
  }
  const end = await startGift(db, party, userId as unknown as string, startedBy);
  return { endsAt: end.toISOString(), started: true };
}

/**
 * Called from the signing handler the moment a release signature lands, so the gift is in the account before the
 * signer closes the tab. Never throws into the signature.
 */
export async function grantLaunchGiftForParty(partyId: string): Promise<void> {
  try {
    const db = await adminDb();
    const { data: row } = await db
      .from("contract_parties" as never)
      .select("id, legal_name, email, signed_at, contract_id")
      .eq("id", partyId)
      .maybeSingle();
    const party = row as unknown as ReleaseParty | null;
    if (!party || !party.signed_at) return;
    const { data: contract } = await db
      .from("contracts" as never)
      .select("id, title, blueprint, status, body")
      .eq("id", party.contract_id)
      .maybeSingle();
    const k = contract as unknown as ReleaseContract | null;
    if (!k || !isRelease(k)) return;
    await autoGrant(db, party, null);
  } catch (e) {
    console.error("[launch-gift] automatic grant failed", e instanceof Error ? e.message : e);
  }
}

/** The rows the admin panel shows, after a sync has had its chance to start and email the gifts. */
async function giftRows(db: Db): Promise<LaunchGiftRow[]> {
  const { parties, titles } = await signedReleaseParties(db);
  const ids = parties.map((p) => launchGiftId(p.id));
  const { data: gifts } = ids.length
    ? await db
        .from("subscriptions")
        .select("paddle_subscription_id, current_period_end")
        .in("paddle_subscription_id", ids)
    : { data: [] as { paddle_subscription_id: string; current_period_end: string | null }[] };
  const ends = new Map((gifts ?? []).map((g) => [g.paddle_subscription_id, g.current_period_end]));
  return Promise.all(
    parties.map(async (p) => {
      const { data: uid } = await db.rpc(
        "user_id_by_email" as never,
        { _email: p.email.trim() } as never,
      );
      return {
        partyId: p.id,
        contractTitle: titles.get(p.contract_id) ?? "",
        name: p.legal_name,
        email: p.email,
        signedAt: p.signed_at ?? "",
        hasAccount: !!uid,
        giftEndsAt: ends.get(launchGiftId(p.id)) ?? null,
      };
    }),
  );
}

/** Every participant who has signed a release, whether they have an account yet, and their gift. */
export const listLaunchGifts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LaunchGiftRow[]> => {
    return giftRows(await superAdminDb(context));
  });

/**
 * Super admin: starts every gift that is owed and not running yet, then returns the rows. The panel calls this when it
 * opens, so anyone who signed before the automatic grant existed is caught up without a button.
 */
export const syncLaunchGifts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LaunchGiftRow[]> => {
    const db = await superAdminDb(context);
    const { parties } = await signedReleaseParties(db);
    for (const party of parties) {
      try {
        await autoGrant(db, party, context.userId);
      } catch (e) {
        // One bad row must not stop the rest of a launch day's signers.
        console.error("[launch-gift] grant skipped", party.id, e instanceof Error ? e.message : e);
      }
    }
    return giftRows(db);
  });

/** What the signed-in person sees on /launch-gift: their signed release, and whether their 3 months are waiting. */
export const myLaunchGift = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyLaunchGift | null> => {
    const db = await adminDb();
    const { parties, titles } = await ownReleaseParties(db, claimantEmail(context));
    const party = parties[0];
    if (!party) return null;
    const gift = await giftRow(db, party.id);
    return {
      contractTitle: titles.get(party.contract_id) ?? "",
      name: party.legal_name,
      signedAt: party.signed_at ?? "",
      startsAt: gift?.current_period_start ?? null,
      endsAt: gift?.current_period_end ?? null,
      canStart: !gift,
    };
  });

/** Starts the 3 months today, whenever the signer is ready. Safe to press twice: the row is the record. */
export const redeemLaunchGift = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminDb();
    const { parties } = await ownReleaseParties(db, claimantEmail(context));
    const party = parties[0];
    if (!party)
      throw new Error(
        "We couldn't find a release signed with this account's email. Sign in with the email you signed with.",
      );
    const gift = await giftRow(db, party.id);
    if (gift?.current_period_end) return { endsAt: gift.current_period_end };
    const end = await startGift(db, party, context.userId, context.userId);
    return { endsAt: end.toISOString() };
  });

/** Starts the 3-month Catalog Management gift today for someone who signed a release, and emails them. Once per signer. */
export const grantLaunchGift = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { partyId: string }) =>
    z.object({ partyId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await superAdminDb(context);
    const { data: row } = await db
      .from("contract_parties" as never)
      .select("id, legal_name, email, is_owner, signed_at, contract_id")
      .eq("id", data.partyId)
      .maybeSingle();
    const p = row as unknown as (ReleaseParty & { is_owner: boolean }) | null;
    if (!p || p.is_owner || !p.signed_at)
      throw new Error("Launch gifts are only for people who have signed a release.");
    const { data: contract } = await db
      .from("contracts" as never)
      .select("id, title, blueprint, status, body")
      .eq("id", p.contract_id)
      .maybeSingle();
    const k = contract as unknown as ReleaseContract | null;
    if (!k || !isRelease(k) || (k.status !== "sent" && k.status !== "signed"))
      throw new Error("Launch gifts are only for people who have signed a release.");
    const existing = await giftRow(db, p.id);
    if (existing) throw new Error("This release's launch gift was already started.");
    const { data: userId } = await db.rpc(
      "user_id_by_email" as never,
      { _email: p.email.trim() } as never,
    );
    if (!userId)
      throw new Error(
        `No account uses ${p.email} yet. Ask them to sign up free with that email, then grant the gift.`,
      );
    const end = await startGift(db, p, userId as unknown as string, context.userId);
    return { endsAt: end.toISOString() };
  });

/**
 * Super admin: sends the active-gift email again (founder, 2026-11-28).
 *
 * A gift can be running with no email behind it — the first send hit a host with no sending key, Resend refused it, or it
 * bounced — and the first send's idempotency key is spent, so Resend would drop an identical retry. The resend therefore
 * carries its own key, bucketed to the minute so a double click is still one email. It only re-sends the message: the
 * three months are read, never restarted or extended.
 */
export const resendLaunchGiftEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { partyId: string }) =>
    z.object({ partyId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = await superAdminDb(context);
    const { data: row } = await db
      .from("contract_parties" as never)
      .select("id, legal_name, email, is_owner, signed_at, contract_id")
      .eq("id", data.partyId)
      .maybeSingle();
    const p = row as unknown as (ReleaseParty & { is_owner: boolean }) | null;
    if (!p || p.is_owner || !p.signed_at)
      throw new Error("Launch gifts are only for people who have signed a release.");
    const gift = await giftRow(db, p.id);
    if (!gift?.current_period_end)
      throw new Error("That gift hasn't started yet — start it first, which emails them.");
    const { data: userId } = await db.rpc(
      "user_id_by_email" as never,
      { _email: p.email.trim() } as never,
    );
    if (!userId)
      throw new Error(
        `No account uses ${p.email} yet, so the active-gift email would have nowhere to point. Grant the gift once they sign up with that address.`,
      );
    const sent = await sendActiveGiftEmail(
      p,
      new Date(gift.current_period_end),
      mailKey("launch-gift-resend", p.id, Math.floor(Date.now() / 60_000)),
    );
    if (!sent)
      throw new Error(
        "The email didn't go out — this host has no working sending key. The gift itself is unchanged.",
      );
    return { sent: true as const, to: p.email };
  });
