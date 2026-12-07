import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { emailLayout, escapeHtml, SITE_URL } from "./email-layout";
import { mailKey, sendMail, type MailResult } from "./mailer";
import { launchEmailsSent, markGiftEmailed } from "./launch-gift-email-log";
import { COMPANY_LEGAL_NAME } from "./contract-blueprints";
import { getPaymentsEnvironment } from "./payments-env";
import {
  giftDay,
  launchGiftEnd,
  launchGiftId,
  launchGiftTerms,
  type LaunchGiftTerms,
} from "./launch-gift";

/**
 * The launch gift promised in the testimonial release (§11): free catalog access, three months of Catalog Management by
 * default, or the shorter term a release names instead (founder, 2026-12-07: the release signed by
 * DrewStarproductions@gmail.com promises a 30-day Catalog Plus account, so its signer gets 30 days of Catalog Plus).
 *
 * Sent on launch day, started by the signer (founder, 2026-12-04): signing only reserves it, and nothing is written or
 * emailed at that moment. On launch day a super admin presses Send launch gifts in Admin → Company Contracts → Launch
 * gifts, which emails every signer who has not started theirs that it is ready. The three months begin the day the
 * signer presses Start on /launch-gift — not the day they signed and not the day the email went out — so signing early
 * costs them nothing and nobody has to catch up on a missed launch.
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
 * A signer's gift goes on a free account with the address they signed with. The launch email says which address to use,
 * so an account created after the email still matches, and the gift waits for them to start it.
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
  /** The plan and length this signer's release promises, so the panel never calls a 30-day gift "three months". */
  giftPlan: string;
  giftLabel: string;
  /**
   * When a launch gift email last went out to this signer (founder, 2026-12-04), or null when nobody has sent one. It
   * records the message, never the gift: the three months still start only when the signer presses Start.
   */
  launchEmailSentAt: string | null;
  /** False when the email log could not be read at all, so "not sent" is never claimed from a missing record. */
  emailLogReady: boolean;
};

/** The signed-in person's own gift: the release they signed, and whether it is running or still theirs to start. */
export type MyLaunchGift = {
  contractTitle: string;
  name: string;
  signedAt: string;
  /** The plan and length their own release promises, so /launch-gift never says "3 months" to a 30-day signer. */
  plan: string;
  label: string;
  startsAt: string | null;
  endsAt: string | null;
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
  const [{ data: byBlueprint, error: blueprintError }, { data: byText, error: textError }] =
    await Promise.all([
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
  // A failed read must not pass for "no releases": that would hide every signer behind an empty list.
  if (blueprintError || textError) throw new Error("Couldn't load the signed releases. Try again.");
  const all = new Map<string, ReleaseContract>();
  for (const c of [...(byBlueprint ?? []), ...(byText ?? [])] as ReleaseContract[])
    all.set(c.id, c);
  return [...all.values()].filter(isRelease);
}

/** The gift row, if it has been started: `launch_gift_<party id>` is the record, so this is the whole check. */
async function giftRow(db: Db, partyId: string) {
  const { data, error } = await db
    .from("subscriptions")
    .select("current_period_start, current_period_end, status")
    .eq("paddle_subscription_id", launchGiftId(partyId))
    .maybeSingle();
  // A failed read is not "no gift" (founder, 2026-12-04): read as absent it would email a signer whose three months are
  // already running, and let a second Start through. Nothing here is right without the answer, so say so instead.
  if (error) throw new Error("Couldn't read the launch gift. Try again.");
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
          .ilike(
            "email",
            email.replace(/[\\%_]/g, (c) => `\\${c}`),
          )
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
 * The email is how a signer learns the gift is ready, so a failed send leaves them with a gift nobody told them about.
 * This line and the Send email button in Admin → Launch gifts are the whole recovery path, and `no-key` names the
 * missing variable, because on a host with no sending key every gift email fails.
 */
function reportGiftEmailFailure(what: string, partyId: string, email: string, res: MailResult) {
  const reason = res.status ?? res.detail ?? "network";
  console.error(
    `[launch-gift] ${what} FAILED for party ${partyId} (${email}) [${reason}]` +
      (res.detail === "no-key"
        ? " — no sending key on this host: set RESEND_API_KEY on the app Worker (Settings → Variables and Secrets)."
        : " — nothing starts without it; send it again from Admin → Company Contracts → Launch gifts."),
  );
}

/** The active-gift email, built in one place so the first send and a resend can never drift apart. */
async function sendActiveGiftEmail(
  party: { id: string; legal_name: string; email: string },
  terms: LaunchGiftTerms,
  end: Date,
  key: string,
): Promise<boolean> {
  const email = party.email.trim();
  const html = emailLayout(
    `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">Your launch gift</p>
<h1 style="font-size:24px;margin:8px 0 16px">${terms.plan}, free for ${terms.label}</h1>
<p style="font-size:15px;line-height:1.6">Hi ${escapeHtml(party.legal_name || "there")}, thank you for signing our Photo, Video &amp; Testimonial Release. Your free ${terms.plan} account is active now, through ${giftDay(end)}. Every tool is open: your catalog, splits, WAV embedding, contracts and blueprints.</p>
<p style="font-size:15px;line-height:1.6">Use this email address to sign in: <strong>${escapeHtml(email)}</strong></p>
<a href="${SITE_URL}/workspace" style="display:inline-block;background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:8px">Open your workspace</a>
<p style="font-size:13px;line-height:1.6;color:#555">It ends on its own after ${terms.label}; you won't be charged, and nothing renews.</p>
`,
    {
      reason: `You're receiving this because you signed a testimonial release with ${COMPANY_LEGAL_NAME}, which includes this launch gift.`,
    },
  );
  const res = await sendMail({
    from: "collaborate",
    to: [email],
    subject: `Your free ${terms.label} of ${terms.plan} are active`,
    html,
    key,
  });
  if (!res.ok) reportGiftEmailFailure("ACTIVE-GIFT EMAIL", party.id, email, res);
  return res.ok;
}

/**
 * Starts the gift (the signer's own terms) from today, then emails them. This is the redemption: called when the signer
 * presses Start, and by
 * a super admin only as the manual override. The caller checks the row first, so it runs once per party.
 */
async function startGift(
  db: Db,
  party: { id: string; legal_name: string; email: string },
  userId: string,
  startedBy: string,
) {
  const terms = launchGiftTerms(party.email);
  const start = new Date();
  const end = launchGiftEnd(start, terms);
  const { error } = await db.from("subscriptions").insert({
    user_id: userId,
    paddle_subscription_id: launchGiftId(party.id),
    paddle_customer_id: `granted_by_${startedBy}`,
    product_id: "launch_gift",
    price_id: terms.priceId,
    status: "active",
    cancel_at_period_end: true,
    current_period_start: start.toISOString(),
    current_period_end: end.toISOString(),
    environment: getPaymentsEnvironment(),
  });
  if (error) throw new Error("Couldn't start the gift. Try again.");

  await sendActiveGiftEmail(party, terms, end, mailKey("launch-gift", party.id));
  return end;
}

/**
 * The launch-day email: the gift is ready, the three months start when the signer starts it. It serves someone who
 * already has an account and someone who does not yet, because it names the address the gift is tied to. Its own key
 * (`launch-gift-ready`) means a press today still reaches anyone who got the old reserved note at signing, and the key
 * carries the day, so a double click is one email while a press on a later day still reaches a signer whose first note
 * went missing.
 *
 * The one-row Send email button passes a key bucketed to the minute instead (founder, 2026-12-04): reusing the launch
 * key there meant Resend treated the retry as the repeat it was told to drop, answered `ok`, and the panel reported an
 * email that never went out — the exact recovery path a spent key leaves you needing.
 */
async function sendLaunchGiftEmail(
  party: { id: string; legal_name: string; email: string },
  terms: LaunchGiftTerms,
  key = mailKey("launch-gift-ready", party.id, new Date().toISOString().slice(0, 10)),
) {
  const email = party.email.trim();
  const html = emailLayout(
    `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">Your launch gift</p>
<h1 style="font-size:24px;margin:8px 0 16px">${terms.plan}, free for ${terms.label}</h1>
<p style="font-size:15px;line-height:1.6">Hi ${escapeHtml(party.legal_name || "there")}, thank you for signing our Photo, Video &amp; Testimonial Release. Came Through Audio is live, so your launch gift is ready: ${terms.label} of ${terms.plan}, free.</p>
<p style="font-size:15px;line-height:1.6">Nothing is counting down until you start it. Sign in, or create your free account, with this email address: <strong>${escapeHtml(email)}</strong> — the gift is tied to that one address. Then press "Start my free ${terms.label}" and it begins that day.</p>
<a href="${SITE_URL}/launch-gift" style="display:inline-block;background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:8px">Start my free ${terms.label}</a>
<p style="font-size:13px;line-height:1.6;color:#555">It ends on its own ${terms.label} after you start it; you won't be charged, and nothing renews. Already signed up with a different address? Reply to this email and we'll move the gift for you.</p>
`,
    {
      reason: `You're receiving this because you signed a testimonial release with ${COMPANY_LEGAL_NAME}, which includes this launch gift.`,
    },
  );
  const res = await sendMail({
    from: "collaborate",
    to: [email],
    subject: `Your free ${terms.label} of ${terms.plan} are ready`,
    html,
    key,
  });
  if (!res.ok) reportGiftEmailFailure("LAUNCH-GIFT EMAIL", party.id, email, res);
  return res.ok;
}

/** The rows the admin panel shows: every signed release participant and whether their gift has been started. */
async function giftRows(db: Db): Promise<LaunchGiftRow[]> {
  const { parties, titles } = await signedReleaseParties(db);
  const ids = parties.map((p) => launchGiftId(p.id));
  const { data: gifts, error: giftsError } = ids.length
    ? await db
        .from("subscriptions")
        .select("paddle_subscription_id, current_period_end")
        .in("paddle_subscription_id", ids)
    : {
        data: [] as { paddle_subscription_id: string; current_period_end: string | null }[],
        error: null,
      };
  // Read as empty, a failed query lists every signer as "Not started" — the panel would offer Start on gifts already
  // running. Say the list couldn't be read instead.
  if (giftsError) throw new Error("Couldn't load the launch gifts. Try again.");
  const ends = new Map((gifts ?? []).map((g) => [g.paddle_subscription_id, g.current_period_end]));
  const emailed = await launchEmailsSent(
    db,
    parties.map((p) => p.id),
  );
  return Promise.all(
    parties.map(async (p) => {
      const { data: uid } = await db.rpc(
        "user_id_by_email" as never,
        { _email: p.email.trim() } as never,
      );
      const terms = launchGiftTerms(p.email);
      return {
        partyId: p.id,
        contractTitle: titles.get(p.contract_id) ?? "",
        name: p.legal_name,
        email: p.email,
        signedAt: p.signed_at ?? "",
        hasAccount: !!uid,
        giftEndsAt: ends.get(launchGiftId(p.id)) ?? null,
        giftPlan: terms.plan,
        giftLabel: terms.label,
        launchEmailSentAt: emailed.emails.get(p.id) ?? null,
        emailLogReady: emailed.ready,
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
 * Super admin: the launch-day send (founder, 2026-12-04). Emails every signer who has not started their gift that it is
 * ready and starts nothing — each one starts their own gift from /launch-gift. Nothing goes out until a super
 * admin presses the button, so this is what turns on the gifts on launch day, and it is safe to press again: the email
 * carries one idempotency key per signer per day. Every accepted send is recorded in `launch_gift_emails`, which is what
 * lets the panel show who has actually been reached.
 */
export const sendLaunchGifts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({ context }): Promise<{ rows: LaunchGiftRow[]; sent: number; failed: number }> => {
      const db = await superAdminDb(context);
      const actor = { userId: context.userId, email: claimantEmail(context) };
      const { parties } = await signedReleaseParties(db);
      let sent = 0,
        failed = 0;
      for (const party of parties) {
        try {
          // A started gift already has its active email; sending again is the row's own button, not the launch send.
          if (await giftRow(db, party.id)) continue;
          if (await sendLaunchGiftEmail(party, launchGiftTerms(party.email))) {
            sent += 1;
            await markGiftEmailed(db, party.id, actor);
          } else failed += 1;
        } catch (e) {
          // One bad row must not stop the rest of a launch day's signers.
          failed += 1;
          console.error("[launch-gift] send skipped", party.id, e instanceof Error ? e.message : e);
        }
      }
      return { rows: await giftRows(db), sent, failed };
    },
  );

/** What the signed-in person sees on /launch-gift: their signed release, its terms, and whether the gift is waiting. */
export const myLaunchGift = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyLaunchGift | null> => {
    const db = await adminDb();
    const { parties, titles } = await ownReleaseParties(db, claimantEmail(context));
    const party = parties[0];
    if (!party) return null;
    const gift = await giftRow(db, party.id);
    const terms = launchGiftTerms(party.email);
    return {
      contractTitle: titles.get(party.contract_id) ?? "",
      name: party.legal_name,
      signedAt: party.signed_at ?? "",
      plan: terms.plan,
      label: terms.label,
      startsAt: gift?.current_period_start ?? null,
      endsAt: gift?.current_period_end ?? null,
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

/**
 * Super admin's override: starts the signer's own launch gift today for someone who signed a release, and emails
 * them. Normally the signer presses Start themselves on /launch-gift, and that press is what starts the clock; this is
 * for a signer who asks us to do it for them. Once per signer.
 */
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
 * Super admin: sends one signer's gift email again (founder, 2026-11-28).
 *
 * A gift can be waiting with no email behind it — the launch send hit a host with no sending key, Resend refused it, or
 * it bounced — and the launch email's idempotency key is spent, so Resend would drop an identical retry. For a started
 * gift this re-sends the active message, whose own key is likewise spent. Either way the email carries a key bucketed to
 * the minute, so a double click is still one email, and the three months are read, never restarted or extended.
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
    // Not started yet: the launch-day email is the one they need, and the gift still waits for their own Start.
    if (!gift?.current_period_end) {
      const sent = await sendLaunchGiftEmail(
        p,
        launchGiftTerms(p.email),
        mailKey("launch-gift-resend", p.id, Math.floor(Date.now() / 60_000)),
      );
      if (!sent)
        throw new Error(
          "The email didn't go out — this host has no working sending key. Nothing else changed.",
        );
      await markGiftEmailed(db, p.id, {
        userId: context.userId,
        email: claimantEmail(context),
      });
      return { sent: true as const, to: p.email };
    }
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
      launchGiftTerms(p.email),
      new Date(gift.current_period_end),
      mailKey("launch-gift-resend", p.id, Math.floor(Date.now() / 60_000)),
    );
    if (!sent)
      throw new Error(
        "The email didn't go out — this host has no working sending key. The gift itself is unchanged.",
      );
    return { sent: true as const, to: p.email };
  });
