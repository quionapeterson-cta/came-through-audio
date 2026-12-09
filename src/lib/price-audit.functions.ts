import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canAuditPayments, resolveAccess } from "@/lib/departments";
import { getPaymentsEnvironment } from "@/lib/payments-env";
import { readCountedPaymentsEnvironment } from "@/lib/payments-env.server";
import { soldPrices } from "@/lib/price-list";
import { auditLivePrices, type AuditedPrice, type StripePriceLike } from "@/lib/price-audit";
import { accountProblem, beatStoreSoldPrices } from "@/lib/beat-store-audit";
import {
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
};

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
