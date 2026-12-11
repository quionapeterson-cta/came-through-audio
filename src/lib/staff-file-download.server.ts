import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { badgeApproverState } from "@/lib/badge-art-access.server";
import { resolveAccess } from "@/lib/departments";
import { INBOX_BUCKET } from "@/lib/inbox-attachments";
import { mailboxesFor, type InboxMailbox } from "@/lib/inbox-mailboxes";
import type { StaffFileInput } from "@/lib/staff-file";

const inputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("saved-pdf"), id: z.string().uuid() }),
  z.object({
    kind: z.literal("inbox-attachment"),
    id: z.string().uuid(),
    storagePath: z.string().trim().min(3).max(400),
  }),
  z.object({
    kind: z.literal("badge-art"),
    id: z.string().uuid(),
    variant: z.enum(["web", "master"]),
  }),
]);

type Db = SupabaseClient<Database>;
type Caller = { supabase: Db; userId: string };
type StoredFile = { blob: Blob; filename: string; mimeType?: string | null };

const NO_STORE = "private, no-store, max-age=0";
const fail = (message: string, status: number) =>
  Response.json(
    { error: message },
    { status, headers: { "Cache-Control": NO_STORE, "X-Content-Type-Options": "nosniff" } },
  );

/** Header-safe fallback; the browser uses the original record's name when saving the returned Blob. */
function disposition(filename: string, inline: boolean): string {
  const safe =
    filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_").slice(0, 180) || "file";
  return `${inline ? "inline" : "attachment"}; filename="${safe}"`;
}

function fileResponse(file: StoredFile): Response {
  const declared = (file.mimeType ?? file.blob.type ?? "").split(";")[0]!.toLowerCase();
  // Never execute an inbound HTML, SVG, script or other active attachment on the app's own origin.
  const inline = ["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(declared);
  const contentType = file.mimeType || file.blob.type || "application/octet-stream";
  return new Response(file.blob, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(file.blob.size),
      "Content-Disposition": disposition(file.filename, inline),
      "Cache-Control": NO_STORE,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function download(db: Db, bucket: string, path: string, filename: string, mimeType?: string | null) {
  const { data, error } = await db.storage.from(bucket).download(path);
  if (error) {
    console.error(`Private staff file: ${bucket} download failed:`, error.message);
    return fail("Couldn't open that file. Please try again.", 502);
  }
  if (!data) return fail("That file is no longer available.", 404);
  return fileResponse({ blob: data, filename, ...(mimeType ? { mimeType } : {}) });
}

async function accessFor(caller: Caller) {
  const { data, error } = await caller.supabase
    .from("user_roles")
    .select("role, departments")
    .eq("user_id", caller.userId);
  if (error) return { error: fail("We couldn't confirm your access. Please try again.", 503) };
  return {
    access: resolveAccess(
      (data ?? []) as { role: string; departments?: string[] | null }[],
    ),
  };
}

function attachmentList(value: unknown): {
  filename: string;
  mimeType?: string;
  storagePath?: string;
}[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((one) => {
    if (!one || typeof one !== "object") return [];
    const row = one as { filename?: unknown; mimeType?: unknown; storagePath?: unknown };
    if (typeof row.filename !== "string") return [];
    return [
      {
        filename: row.filename,
        ...(typeof row.mimeType === "string" ? { mimeType: row.mimeType } : {}),
        ...(typeof row.storagePath === "string" && row.storagePath
          ? { storagePath: row.storagePath }
          : {}),
      },
    ];
  });
}

/**
 * Authorizes and returns one private file. Every call reads the caller's current roles; there is deliberately no
 * signed URL whose lifetime could outlive those roles. The record supplies the storage key, except that an inbox key
 * must also exactly match an attachment already stored on the named message.
 */
export async function serveStaffFile(
  input: StaffFileInput,
  caller: Caller,
  admin: Db = supabaseAdmin,
): Promise<Response> {
  if (input.kind === "saved-pdf") {
    const { access, error } = await accessFor(caller);
    if (error) return error;
    if (!access) return fail("Only current staff can open Saved PDFs.", 403);
    // This read and the storage read both run as the caller, so their existing staff RLS is a second boundary.
    const { data: row, error: readError } = await caller.supabase
      .from("saved_pdfs")
      .select("name, storage_path")
      .eq("id", input.id)
      .maybeSingle();
    if (readError) return fail("Couldn't check that file. Please try again.", 503);
    if (!row) return fail("That file is no longer available.", 404);
    return download(caller.supabase, "saved-pdfs", row.storage_path, row.name, "application/pdf");
  }

  if (input.kind === "inbox-attachment") {
    const { access, error } = await accessFor(caller);
    if (error) return error;
    const mailboxes = mailboxesFor(access ?? null);
    if (!mailboxes.length) return fail("You no longer have access to this mailbox.", 403);

    const { data: message, error: messageError } = await admin
      .from("admin_inbox_messages")
      .select("attachments, thread_id")
      .eq("id", input.id)
      .maybeSingle();
    if (messageError) return fail("Couldn't check that attachment. Please try again.", 503);
    if (!message) return fail("That attachment is no longer available.", 404);
    const { data: thread, error: threadError } = await admin
      .from("admin_inbox_threads")
      .select("mailbox")
      .eq("id", message.thread_id)
      .maybeSingle();
    if (threadError) return fail("Couldn't check that mailbox. Please try again.", 503);
    const mailbox = thread?.mailbox as InboxMailbox | undefined;
    if (!mailbox || !mailboxes.includes(mailbox)) return fail("That attachment is no longer available.", 404);
    const file = attachmentList(message.attachments).find(
      (one) => one.storagePath === input.storagePath,
    );
    if (!file?.storagePath) return fail("That file isn't on this message.", 404);
    return download(admin, INBOX_BUCKET, file.storagePath, file.filename, file.mimeType);
  }

  const { data: manager, error: managerError } = await caller.supabase.rpc("can_manage_badges", {
    _user_id: caller.userId,
  });
  if (managerError) return fail("We couldn't confirm your badge access. Please try again.", 503);
  if (!manager) return fail("Only current badge reviewers can open this art.", 403);
  const approver = await badgeApproverState(caller, admin);
  if (!approver.canApprove) return fail("Only the founder or the Branding department lead can open this art.", 403);

  const { data: row, error } = await admin
    .from("badge_submissions")
    .select("art_path, art_name, art_mime, master_path, master_name, master_mime")
    .eq("id", input.id)
    .maybeSingle();
  if (error) return fail("Couldn't check that artwork. Please try again.", 503);
  if (!row) return fail("That artwork is no longer available.", 404);
  const path = input.variant === "web" ? row.art_path : row.master_path;
  const filename = input.variant === "web" ? row.art_name : row.master_name;
  const mimeType = input.variant === "web" ? row.art_mime : row.master_mime;
  if (!path || !filename) return fail("That artwork is no longer available.", 404);
  return download(admin, "badge-submissions", path, filename, mimeType);
}

/** Verifies the bearer session before parsing a file request or touching any private record. */
async function authenticate(request: Request): Promise<{ caller: Caller } | { refusal: Response }> {
  const url = process.env["SUPABASE_URL"];
  const publishable =
    process.env["SUPABASE_PUBLISHABLE_KEY"]?.trim() || process.env["SUPABASE_ANON_KEY"]?.trim();
  if (!url || !publishable) return { refusal: fail("File downloads aren't configured right now.", 503) };
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || token.split(".").length !== 3) {
    return { refusal: fail("Sign in again to open that file.", 401) };
  }
  const supabase = createClient<Database>(url, publishable, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  const userId = data?.claims?.sub;
  if (error || !userId) return { refusal: fail("Sign in again to open that file.", 401) };
  return { caller: { supabase, userId } };
}

export async function handleStaffFileDownload(request: Request): Promise<Response> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > 4096) return fail("That download request is too large.", 413);
  const auth = await authenticate(request);
  if ("refusal" in auth) return auth.refusal;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("That download request couldn't be read.", 400);
  }
  const parsed = inputSchema.safeParse(body);
  if (!parsed.success) return fail("That download request isn't valid.", 400);
  try {
    return await serveStaffFile(parsed.data, auth.caller);
  } catch (error) {
    console.error(
      "Private staff file: download check failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return fail("Couldn't confirm your access, so the file wasn't opened.", 503);
  }
}
