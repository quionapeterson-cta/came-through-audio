import { createFileRoute } from "@tanstack/react-router";

/** Private staff downloads: POST rather than a reusable URL, with the member's current bearer session. */
export const Route = createFileRoute("/api/staff/file")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleStaffFileDownload } = await import("@/lib/staff-file-download.server");
        return handleStaffFileDownload(request);
      },
    },
  },
});
