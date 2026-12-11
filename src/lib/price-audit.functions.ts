import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canAuditPayments, resolveAccess } from "@/lib/departments";
import { getPaymentsEnvironment } from "@/lib/payments-env";
import { readCountedPaymentsEnvironment } from "@/lib/payments-env.server";
import { soldPrices } from "@/lib/price-list";
import { auditLivePrices, type AuditedPrice, type StripePriceLike } from "@/lib/price-audit";
import { accountProblem, beatStoreSoldPrices } from "@/lib/beat-store-audit";
import { beatStoreHealthRows, healthProblems, type BeatStoreHealth } from "@/lib/beat-store-health";
import { payoutState } from "@/lib/payouts";
import { STORE_FAILURE_ACTION } from "@/lib/store-failure.server";
import {
  beatStoreSecretKey,
  beatStoreSecretKeyNames,
  createBeatStoreStripeClient,
  createStripeClient,
  getStripeErrorMessage,
} from "@/lib/stripe.server";

/**
 * The staff half of the payments check (founder, 2026-11-20): Billing, Support, Software and super admins only, the
 * people who answer a failed purchase. Both reads are server-side so a member can never see the live account's state.
 */

const DENIED =
  "The payments check is for the Billing, Support and Software teams and super admins.";

type Ctx = {
  supabase: {
    from: (table: "user_roles") => {
      select: (columns: string) => {
        eq: (column: string, value: unknown) => PromiseLike<{ data: unknown }>;
      };
    };
  };
  userId: string;
};

async function requirePaymentsAudit(context: Ctx): Promise<void> {
  const { data } = await context.supabase
    .from("user_roles")
    .select("role, departments")
    .eq("user_id", context.userId);
  const access = resolveAccess((data ?? []) as { role: string; departments?: string[] | null }[]);
  if (!canAuditPayments(access)) throw new Error(DENIED);
}

export type PaymentModeStatus = {
  /** The mode this build checks out in (its Stripe key). */
  app: "sandbox" | "live";
  /** What site_settings `payments` says the database counts. */
  counted: "sandbox" | "live" | null;
  /** The setting couldn't be read, so checkout is refused whatever the build says. */
  readFailed: boolean;
  /** The build and the database disagree, so checkout is refused before Stripe is called. */
  mismatch: boolean;
};

/** Whether this build's payment mode and the database's counted environment agree. Read by the staff banner. */
export const paymentModeStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PaymentModeStatus> => {
    await requirePaymentsAudit(context as unknown as Ctx);
    const app = getPaymentsEnvironment();
    const counted = await readCountedPaymentsEnvironment();
    return {
      app,
      counted: counted.read ? counted.env : null,
      readFailed: !counted.read,
      mismatch: counted.read ? counted.env !== app : false,
    };
  });

export type BeatStorePriceAuditResult = {
  /** The mode this build checks out in, so the panel can say which site it belongs to. */
  app: "sandbox" | "live";
  /** The Stripe account the Beat Store key reads, when it is allowed to read it. */
  beatStoreAccount: string | null;
  /** The Stripe account membership billing reads, for the same-account check. */
  membershipAccount: string | null;
  /** Things worth saying that are not a failure, such as an account read a restricted key refused. */
  notes: string[];
  rows: AuditedPrice[];
  problems: string[];
  ok: boolean;
  checkedAt: string;
  /** Set when the Beat Store's Stripe account itself couldn't be read. */
  error: string | null;
  /** Whether a beat itself can be bought: the keys, the mode and every producer's account (founder, 2026-12-10). */
  health: BeatStoreHealth;
  /** The last refusals the store wrote down, newest first, so a failure is readable after Stripe stops answering. */
  recentFailures: StoreFailureRow[];
};

export type StoreFailureRow = {
  at: string;
  where: string;
  code: string;
  message: string;
};

/**
 * The beat side of the check: what the build has, the payment mode the database counts, and each selling producer's
 * account. Read from settings and rows only, so this part answers even when Stripe itself cannot be reached.
 */
async function readBeatStoreHealth(app: "sandbox" | "live"): Promise<BeatStoreHealth> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const counted = await readCountedPaymentsEnvironment();
  const { data: beats } = await supabaseAdmin
    .from("producer_beats" as never)
    .select("producer_id")
    .eq("is_published", true)
    .eq("is_public", true);
  const tiers = new Map<string, number>();
  for (const row of (beats ?? []) as { producer_id: string }[]) {
    tiers.set(row.producer_id, (tiers.get(row.producer_id) ?? 0) + 1);
  }
  const ids = [...tiers.keys()];
  const stores = new Map<string, { type: string; house: boolean }>();
  const accounts = new Map<string, { state: ReturnType<typeof payoutState>; charges: boolean }>();
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: storeRows } = await supabaseAdmin
      .from("producer_stores" as never)
      .select("user_id, producer_type, is_house_owner")
      .in("user_id", ids);
    for (const s of (storeRows ?? []) as { user_id: string; producer_type: string; is_house_owner: boolean }[]) {
      stores.set(s.user_id, { type: s.producer_type, house: !!s.is_house_owner });
    }
    const { data: accountRows } = await supabaseAdmin
      .from("producer_payout_accounts" as never)
      .select("user_id, details_submitted, payouts_enabled, charges_enabled")
      .in("user_id", ids);
    for (const a of (accountRows ?? []) as {
      user_id: string;
      details_submitted: boolean;
      payouts_enabled: boolean;
      charges_enabled: boolean;
    }[]) {
      accounts.set(a.user_id, {
        state: payoutState(a),
        charges: !!a.charges_enabled,
      });
    }
    const { data: profileRows } = await supabaseAdmin
      .from("profiles" as never)
      .select("id, artist_name, display_name")
      .in("id", ids);
    for (const p of (profileRows ?? []) as {
      id: string;
      artist_name: string | null;
      display_name: string | null;
    }[]) {
      names.set(p.id, p.artist_name || p.display_name || "unnamed producer");
    }
  }
  const beatStoreKeyNames = beatStoreSecretKeyNames(app);
  const beatStoreKeyName = beatStoreKeyNames[0] ?? "STRIPE_BEAT_STORE_SECRET_KEY";
  const beatStoreKey = !!beatStoreSecretKey(app);
  const platformAccount = !!process.env["STRIPE_PLATFORM_ACCOUNT_ID"]?.trim();
  const rows = beatStoreHealthRows({
    buildsIn: app,
    counted: counted.read ? counted.env : null,
    countedReadFailed: !counted.read,
    beatStoreKeyName,
    beatStoreKey,
    platformAccount,
    producers: ids.map((id) => {
      const account = accounts.get(id);
      return {
        name: names.get(id) ?? id,
        status: stores.get(id)?.type === "label_signed" ? "signed" : "independent",
        state: account?.state ?? "not_connected",
        chargesEnabled: account?.charges ?? false,
        soldTiers: tiers.get(id) ?? 0,
      };
    }),
  });
  return {
    rows,
    problems: healthProblems(rows),
    checkedAt: new Date().toISOString(),
    error: null,
  };
}

/** The last refusals the store wrote down, newest first. A read that fails says so instead of claiming no failure. */
async function readStoreFailures(): Promise<StoreFailureRow[]> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("billing_actions" as never)
      .select("created_at, target, reason, error")
      .eq("action", STORE_FAILURE_ACTION)
      .order("created_at", { ascending: false })
      .limit(5);
    return ((data ?? []) as { created_at: string; target: string; reason: string; error: string | null }[]).map(
      (r) => ({ at: r.created_at, where: r.target, code: r.reason, message: r.error ?? "" }),
    );
  } catch {
    return [];
  }
}

/**
 * The Beat Store's three access passes, checked the way the membership prices are (founder, 2026-12-09): read back with
 * the Beat Store's own Stripe key and compared with the published amount, currency and billing type. It also compares the
 * account that key reads with the membership account, because a pass subscription is recorded by the membership webhook.
 */
export const beatStorePriceAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BeatStorePriceAuditResult> => {
    await requirePaymentsAudit(context as unknown as Ctx);
    const app = getPaymentsEnvironment();
    const checkedAt = new Date().toISOString();
    const sold = beatStoreSoldPrices();
    const health = await readBeatStoreHealth(app);
    const recentFailures = await readStoreFailures();
    let beatStoreAccount: string | null = null;
    let membershipAccount: string | null = null;
    const notes: string[] = [];
    try {
      const stripe = createBeatStoreStripeClient(app);
      const page = await stripe.prices.list({
        lookup_keys: sold.map((row) => row.lookupKey),
        active: true,
        limit: 10,
      });
      const audit = auditLivePrices(page.data as StripePriceLike[], sold);
      // The account reads are extra evidence, so a key that may not read accounts still gets its prices checked.
      try {
        beatStoreAccount = (await stripe.accounts.retrieve(null)).id;
      } catch (e) {
        notes.push(
          `The Beat Store key could not read its own Stripe account (${getStripeErrorMessage(e)}), so the prices below are checked but the account is not confirmed.`,
        );
      }
      try {
        membershipAccount = (await createStripeClient(app).accounts.retrieve(null)).id;
      } catch (e) {
        notes.push(
          `Membership billing could not read its Stripe account (${getStripeErrorMessage(e)}), so the same-account check was skipped.`,
        );
      }
      const mismatch = accountProblem({ beatStoreAccount, membershipAccount });
      const problems = mismatch ? [...audit.problems, mismatch] : audit.problems;
      return {
        app,
        beatStoreAccount,
        membershipAccount,
        notes,
        rows: audit.rows,
        problems,
        ok: problems.length === 0,
        checkedAt,
        error: null,
        health,
        recentFailures,
      };
    } catch (e) {
      const reason = getStripeErrorMessage(e);
      console.error("Beat Store price audit could not read Stripe:", reason, e);
      return {
        app,
        beatStoreAccount,
        membershipAccount,
        notes,
        rows: [],
        problems: [
          `Couldn't read the Beat Store's Stripe account (${reason}), so no pass price could be checked.`,
        ],
        ok: false,
        checkedAt,
        error: reason,
        health,
        recentFailures,
      };
    }
  });

export type LivePriceAuditResult = {
  /** The mode this build checks out in, so the panel can say which site it belongs to. */
  app: "sandbox" | "live";
  rows: AuditedPrice[];
  problems: string[];
  ok: boolean;
  checkedAt: string;
  /** Set when Stripe itself couldn't be read; the problems list carries the message too. */
  error: string | null;
};

/**
 * Every lookup key the site sells, checked against the live Stripe account: present, active, USD, the billing type the
 * key is sold as, and charging exactly the published amount. A failure here is the same refusal checkout would give at
 * Buy, reported before a member meets it.
 */
export const livePriceAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LivePriceAuditResult> => {
    await requirePaymentsAudit(context as unknown as Ctx);
    const app = getPaymentsEnvironment();
    const checkedAt = new Date().toISOString();
    try {
      const stripe = createStripeClient("live");
      const keys = soldPrices().map((row) => row.lookupKey);
      // Stripe allows at most 10 lookup keys per request, so fetch in batches of 10. Active only, the same filter
      // checkout uses: an archived price keeps its lookup key, and reading it here would fail the audit on a duplicate
      // that Buy can never pick (founder, 2026-11-28).
      const data: unknown[] = [];
      for (let i = 0; i < keys.length; i += 10) {
        const batch = keys.slice(i, i + 10);
        const page = await stripe.prices.list({ lookup_keys: batch, active: true, limit: 100 });
        data.push(...page.data);
      }
      const audit = auditLivePrices(data as StripePriceLike[]);
      return {
        app,
        rows: audit.rows,
        problems: audit.problems,
        ok: audit.ok,
        checkedAt,
        error: null,
      };
    } catch (e) {
      const reason = getStripeErrorMessage(e);
      console.error("Live price audit could not read Stripe:", reason, e);
      return {
        app,
        rows: [],
        problems: [
          `Couldn't read the live Stripe account (${reason}), so no price could be checked.`,
        ],
        ok: false,
        checkedAt,
        error: reason,
      };
    }
  });
