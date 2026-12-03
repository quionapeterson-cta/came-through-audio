import { createFileRoute } from "@tanstack/react-router";
import { cronRefusal } from "@/lib/cron-auth";

/** Hourly cron endpoint: Top priority task deadline emails (24 hours and 1 hour before). Same bearer secret as the others. */
export const Route = createFileRoute("/api/public/cron/task-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const refusal = cronRefusal(
          process.env["CRON_SECRET"],
          request.headers.get("authorization"),
        );
        if (refusal) return new Response(refusal.body, { status: refusal.status });
        const { sendDueTaskReminders } = await import("@/lib/task-reminders.server");
        return Response.json(await sendDueTaskReminders());
      },
    },
  },
});
