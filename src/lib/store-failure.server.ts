/**
 * One place a Beat Store refusal is written down (founder, 2026-12-10).
 *
 * The membership side refuses a purchase at Buy and nobody hears it: the member sees an error, and staff learn about it
 * from a support ticket. The staff screen needs the reason instead. A refused payment, a charge on a producer's account
 * or a card clone keeps its Stripe error code and message in `billing_actions` with `action = 'beat_store_failure'`,
 * which only staff read, so the check in Admin can name the last failure even when Stripe cannot be asked again.
 *
 * The write never throws: a failure to log a failure must not become a second, different error for the buyer.
 */
import { getPaymentsEnvironment } from "./payments-env";
import type { Db } from "./journal.server";

export const STORE_FAILURE_ACTION = "beat_store_failure";

export async function logStoreFailure(db: Db, error: unknown, where: string): Promise<void> {
  try {
    const e = error as { code?: string; message?: string; type?: string; raw?: { message?: string } };
    const reason = [e?.code, e?.type].filter(Boolean).join(" · ") || "refused";
    const message = (e?.raw?.message ?? e?.message ?? String(error)).slice(0, 500);
    let environment: "sandbox" | "live" = "sandbox";
    try {
      environment = getPaymentsEnvironment();
    } catch {
      /* no key in this build: the row still records what Stripe said */
    }
    await db.from("billing_actions").insert({
      actor_id: "00000000-0000-0000-0000-000000000000",
      actor_email: "beat store (automatic)",
      action: STORE_FAILURE_ACTION,
      target: where.slice(0, 200),
      reason,
      status: "failed",
      error: message,
      environment,
    } as never);
  } catch (inner) {
    console.error("Could not record a Beat Store failure:", inner);
  }
}
