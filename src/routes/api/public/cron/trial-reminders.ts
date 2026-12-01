import { createFileRoute } from "@tanstack/react-router";

/**
 * Daily cron endpoint: emails collaborators inside the five-day trial window, and again on the day the trial ends,
 * whether or not they sign in. Both notices share the bearer secret; returns counts only.
 */
export const Route = createFileRoute("/api/public/cron/trial-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["CRON_SECRET"];
        const auth = request.headers.get("authorization") ?? "";
        if (!secret || auth !== `Bearer ${secret}`) {
          return new Response("Unauthorized", { status: 401 });
        }
        const origin = new URL(request.url).origin;
        const { sendAllDueTrialReminders, sendAllLastDayReminders } = await import(
          "@/lib/collab-trial.server"
        );
        const fiveDay = await sendAllDueTrialReminders(`${origin}/plans`);
        const lastDay = await sendAllLastDayReminders(`${origin}/plans`);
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
