import { createFileRoute } from "@tanstack/react-router";
import { cronRefusal } from "@/lib/cron-auth";

/**
 * Daily cron endpoint: emails collaborators inside the five-day trial window, and again on the day the trial ends,
 * whether or not they sign in. Both notices share the bearer secret; returns counts only.
 *
 * The two passes are independent on purpose: each one's failure is logged for that pass alone and answered with zero
 * counts, so a database error in one never stops the other or loses its count. The response shape never changes.
 */
export const Route = createFileRoute("/api/public/cron/trial-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const refusal = cronRefusal(
          process.env["CRON_SECRET"],
          request.headers.get("authorization"),
        );
        if (refusal) return new Response(refusal.body, { status: refusal.status });
        const origin = new URL(request.url).origin;
        const { sendAllDueTrialReminders, sendAllLastDayReminders } = await import(
          "@/lib/collab-trial.server"
        );
        const none = { scanned: 0, sent: 0 };
        const [fiveDay, lastDay] = await Promise.all([
          sendAllDueTrialReminders(`${origin}/plans`).catch((e: unknown) => {
            console.error("Five-day trial reminder pass failed", e);
            return none;
          }),
          sendAllLastDayReminders(`${origin}/plans`).catch((e: unknown) => {
            console.error("Last-day trial reminder pass failed", e);
            return none;
          }),
        ]);
        return Response.json({
          scanned: fiveDay.scanned,
          sent: fiveDay.sent,
          lastDayScanned: lastDay.scanned,
          lastDaySent: lastDay.sent,
        });
      },
    },
  },
});
