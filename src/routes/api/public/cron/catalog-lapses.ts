import { createFileRoute } from "@tanstack/react-router";
import { cronRefusal } from "@/lib/cron-auth";

/**
 * Daily cron endpoint: renewal reminders (90, 60, 30, 7, 3 and 1 day ahead), keeping ended plans read-only on Free, the
 * two-year inactivity deadline (stored files, proof videos and catalog, and the account when it never came back), its
 * notices, staff offboarding, the seats whose paid period has passed, and the pauses whose monthly Vault subscription
 * should already have ended. Protected
 * by the same bearer secret as the trial reminders; returns counts only.
 */
export const Route = createFileRoute("/api/public/cron/catalog-lapses")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const refusal = cronRefusal(
          process.env["CRON_SECRET"],
          request.headers.get("authorization"),
        );
        if (refusal) return new Response(refusal.body, { status: refusal.status });
        const { runCatalogLapses, runVaultEndings, sendRenewalReminders } =
          await import("@/lib/retention.server");
        const { runStaffOffboarding } = await import("@/lib/staff-offboarding.server");
        const { runSeatEndings } = await import("@/lib/seats.server");
        const { runInactiveAccounts } = await import("@/lib/inactivity.server");
        // Each part runs even if another fails, so a reminder problem never holds up the offboarding or a deletion.
        const [renewals, lapses, offboarding, seats, inactivity, vaults] = await Promise.allSettled(
          [
            sendRenewalReminders(),
            runCatalogLapses(),
            runStaffOffboarding(),
            runSeatEndings(),
            runInactiveAccounts(),
            runVaultEndings(),
          ],
        );
        const out = (r: PromiseSettledResult<object>) =>
          r.status === "fulfilled" ? r.value : { error: String(r.reason) };
        return Response.json({
          ...out(renewals),
          ...out(lapses),
          ...out(offboarding),
          ...out(seats),
          ...out(inactivity),
          ...out(vaults),
        });
      },
    },
  },
});
