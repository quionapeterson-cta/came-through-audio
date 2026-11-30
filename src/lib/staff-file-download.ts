import { supabase } from "@/integrations/supabase/client";
import { saveBlob } from "@/lib/catalog";
import type { StaffFileInput, StaffFileResult } from "@/lib/staff-file";

/**
 * Fetches one private staff file through the session-checked download endpoint. There is no reusable storage address:
 * a removed staff role or mailbox right refuses the next request before any bytes are returned.
 */
export async function fetchStaffFile(input: StaffFileInput): Promise<StaffFileResult> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Sign in again to open that file.");

  const response = await fetch("/api/staff/file", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    let message = "Couldn't open that file. Please try again.";
    try {
      const body = (await response.json()) as { error?: unknown };
      if (typeof body.error === "string" && body.error) message = body.error;
    } catch {
      // The status already gave us a safe message; a non-JSON error page adds nothing useful.
    }
    throw new Error(message);
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  return { blob: await response.blob(), inline: disposition.startsWith("inline") };
}

/** Opens inert images and PDFs as before; every other attachment is saved rather than run on our origin. */
export function openStaffFile(file: StaffFileResult, filename: string): void {
  if (!file.inline) {
    saveBlob(file.blob, filename);
    return;
  }
  const url = URL.createObjectURL(file.blob);
  window.open(url, "_blank", "noopener,noreferrer");
  // A blob address is local to this browser tab, not a shareable storage credential.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
