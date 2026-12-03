/**
 * The bearer guard every cron endpoint shares (founder, 2026-12-03). Its two refusals must stay different things: a
 * caller with the wrong token is a `401`, but a Worker that has no `CRON_SECRET` at all can never let anybody in, and
 * answering that as a `401` makes cron-job.org's history read like one bad token for ever — the fault a deployment can
 * actually fix is the one nobody would see. That case answers `503 Cron not configured` instead.
 *
 * Nothing about a refusal says whether the secret exists beyond the status: a caller still learns nothing it could use.
 */
export type CronRefusal = { status: 401 | 503; body: string };

export function cronRefusal(
  secret: string | undefined,
  authorization: string | null,
): CronRefusal | null {
  if (!secret) {
    console.error("Cron: CRON_SECRET is not set, so every cron endpoint refuses every caller.");
    return { status: 503, body: "Cron not configured" };
  }
  if ((authorization ?? "") !== `Bearer ${secret}`) return { status: 401, body: "Unauthorized" };
  return null;
}
