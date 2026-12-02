import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveAccess } from "./departments";
import { emailLayout, escapeHtml } from "./email-layout";
import { mailKey, sendMail } from "./mailer";
import { INBOX_ADDRESS, mailboxesFor, type InboxMailbox } from "./inbox-mailboxes";

/**
 * Admin Inbox, part 3 (founder, 2026-11-17): reading the stored mail and answering it from Admin.
 *
 * Files stay with the message (founder, 2026-11-17): each attachment the mail carried is kept in the private
 * admin-inbox bucket up to 10 MB, and an authorized mailbox reader opens it through a fresh permission-checked request
 * for a key the message already holds.
 *
 * Unread is never a stored number. It is counted from the messages themselves — inbound rows with no `read_at` — so two
 * deliveries landing together can never leave a badge reading low for good. Opening a thread is what marks it read.
 *
 * The reads go through the service role because the panel asks for several tables at once, so the gate has to exist before
 * that client is used: `mailboxesFor` decides who reads which mailbox (a super admin all seven, the registration desk
 * registrations@, the marketing team its four), and every query and every reply is narrowed to that list here.
 */

/**
 * The company mailboxes this inbox stores (founder, 2026-11-19): a super admin sees all seven, the registration desk sees
 * registrations@, and the marketing team sees the four addresses it answers as. `mailboxesFor` is that one rule.
 */
export type { InboxMailbox } from "./inbox-mailboxes";

export type InboxAttachment = {
  filename: string;
  mimeType?: string;
  size?: number;
  /** The key the file itself was stored under in the private admin-inbox bucket. Absent when it wasn't kept. */
  storagePath?: string;
  /** False when the file was too big to keep: the name is the record, and `reason` says why. */
  kept?: boolean;
  reason?: string;
};

export type InboxThreadSummary = {
  id: string;
  mailbox: InboxMailbox;
  subject: string;
  counterpartEmail: string;
  counterpartName: string | null;
  lastMessageAt: string;
  /** Derived: inbound messages in this thread with no read_at. */
  unread: number;
};

export type InboxMessage = {
  id: string;
  direction: "inbound" | "outbound";
  fromEmail: string;
  fromName: string | null;
  subject: string;
  text: string | null;
  attachments: InboxAttachment[];
  receivedAt: string;
  readAt: string | null;
  sendStatus: string | null;
};

export type InboxThread = InboxThreadSummary & { messages: InboxMessage[] };

type Db = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

/**
 * Who may read the inbox, and how much of it. The service role is used below, so this gate is the rule rather than a
 * convenience: it returns the mailboxes this person may open, and every query is narrowed to exactly that list.
 */
async function inboxDb(context: {
  supabase: unknown;
  userId: string;
}): Promise<{ db: Db; mailboxes: InboxMailbox[] }> {
  const client = context.supabase as {
    from: (table: string) => {
      select: (columns: string) => {
        eq: (column: string, value: string) => PromiseLike<{ data: unknown }>;
      };
    };
  };
  const { data: roles } = await client
    .from("user_roles")
    .select("role, departments")
    .eq("user_id", context.userId);
  const access = resolveAccess((roles ?? []) as { role: string; departments?: string[] | null }[]);
  const mailboxes = mailboxesFor(access);
  if (!mailboxes.length) {
    throw new Error(
      "Only a super admin, the registration desk or the marketing team can read the company inbox.",
    );
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { db: supabaseAdmin, mailboxes };
}

type ThreadRow = {
  id: string;
  mailbox: InboxMailbox;
  subject: string;
  counterpart_email: string;
  counterpart_name: string | null;
  last_message_at: string;
};

type MessageRow = {
  id: string;
  thread_id: string;
  direction: "inbound" | "outbound";
  from_email: string;
  from_name: string | null;
  subject: string;
  body_text: string | null;
  attachments: unknown;
  received_at: string;
  read_at: string | null;
  send_status: string | null;
};

const MSG_COLUMNS =
  "id, thread_id, direction, from_email, from_name, subject, body_text, attachments, received_at, read_at, send_status";

function attachmentsOf(value: unknown): InboxAttachment[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((one) => one as Partial<InboxAttachment> | null)
    .filter((one): one is Partial<InboxAttachment> => !!one && typeof one.filename === "string")
    .map((one) => ({
      filename: one.filename as string,
      ...(one.mimeType ? { mimeType: one.mimeType } : {}),
      ...(typeof one.size === "number" ? { size: one.size } : {}),
      ...(typeof one.storagePath === "string" && one.storagePath
        ? { storagePath: one.storagePath }
        : {}),
      ...(typeof one.kept === "boolean" ? { kept: one.kept } : {}),
      ...(typeof one.reason === "string" && one.reason ? { reason: one.reason } : {}),
    }));
}

function toMessage(row: MessageRow): InboxMessage {
  return {
    id: row.id,
    direction: row.direction,
    fromEmail: row.from_email,
    fromName: row.from_name,
    subject: row.subject,
    text: row.body_text,
    attachments: attachmentsOf(row.attachments),
    receivedAt: row.received_at,
    readAt: row.read_at,
    sendStatus: row.send_status,
  };
}

/** Recent threads, newest first, each with its unread count counted from its unread inbound rows. */
export const listInboxThreads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<InboxThreadSummary[]> => {
    const { db, mailboxes } = await inboxDb(context);
    // Only the mailboxes this person may read are ever queried: the desk sees registrations@, marketing its four, a
    // super admin all seven.
    const query = db
      .from("admin_inbox_threads" as never)
      .select("id, mailbox, subject, counterpart_email, counterpart_name, last_message_at")
      .in("mailbox", mailboxes)
      .order("last_message_at", { ascending: false })
      .limit(200);
    const { data, error } = await query;
    if (error) throw new Error("Couldn't load the inbox. Run migration 20261117120000 first.");
    const rows = (data ?? []) as unknown as ThreadRow[];
    if (!rows.length) return [];

    // The unread rows themselves, not a counter: this is the same source the badge uses, per thread.
    const { data: unreadRows } = await db
      .from("admin_inbox_messages" as never)
      .select("thread_id")
      .eq("direction", "inbound")
      .is("read_at", null)
      .in(
        "thread_id",
        rows.map((r) => r.id),
      )
      .limit(5000);
    const counts = new Map<string, number>();
    for (const row of (unreadRows ?? []) as unknown as { thread_id: string }[]) {
      counts.set(row.thread_id, (counts.get(row.thread_id) ?? 0) + 1);
    }

    return rows.map((row) => ({
      id: row.id,
      mailbox: row.mailbox,
      subject: row.subject,
      counterpartEmail: row.counterpart_email,
      counterpartName: row.counterpart_name,
      lastMessageAt: row.last_message_at,
      unread: counts.get(row.id) ?? 0,
    }));
  });

/** The badge on the tab: every unread inbound message, counted at the source. */
export const inboxUnreadCount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<number> => {
    const { db, mailboxes } = await inboxDb(context);
    const query = db
      .from("admin_inbox_messages" as never)
      .select("id", { count: "exact", head: true })
      .eq("direction", "inbound")
      .is("read_at", null)
      .in("mailbox", mailboxes);
    const { count, error } = await query;
    if (error) {
      // A silent 0 is the exact undercount the derived count exists to prevent (founder, 2026-11-17): a failed count
      // fails here, and the tab says the number is unknown rather than showing an empty inbox.
      console.error("Admin inbox: couldn't count unread mail:", error.message);
      throw new Error("Couldn't count unread mail, so the badge is unknown rather than zero.");
    }
    return count ?? 0;
  });

/** One conversation, oldest message first. Opening it is reading it, so its unread inbound rows are marked read. */
export const openInboxThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ threadId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<InboxThread> => {
    const { db, mailboxes } = await inboxDb(context);
    const { data: thread } = await db
      .from("admin_inbox_threads" as never)
      .select("id, mailbox, subject, counterpart_email, counterpart_name, last_message_at")
      .eq("id", data.threadId)
      .maybeSingle();
    const row = thread as unknown as ThreadRow | null;
    if (!row) throw new Error("That conversation is no longer here.");
    if (!mailboxes.includes(row.mailbox))
      throw new Error("That conversation belongs to another mailbox.");

    const { data: messages, error } = await db
      .from("admin_inbox_messages" as never)
      .select(MSG_COLUMNS)
      .eq("thread_id", row.id)
      .order("received_at", { ascending: true })
      .limit(500);
    if (error) throw new Error("Couldn't load this conversation.");

    const readAt = new Date().toISOString();
    const { error: readError } = await db
      .from("admin_inbox_messages" as never)
      .update({ read_at: readAt } as never)
      .eq("thread_id", row.id)
      .eq("direction", "inbound")
      .is("read_at", null);
    // A failed mark-read must not hide the conversation: the next open tries again, and the count stays honest.
    if (readError) console.error("Admin inbox: couldn't mark the thread read:", readError.message);

    const list = ((messages ?? []) as unknown as MessageRow[]).map(toMessage);
    return {
      id: row.id,
      mailbox: row.mailbox,
      subject: row.subject,
      counterpartEmail: row.counterpart_email,
      counterpartName: row.counterpart_name,
      lastMessageAt: row.last_message_at,
      unread: 0,
      messages: list.map((m) =>
        m.direction === "inbound" ? { ...m, readAt: m.readAt ?? readAt } : m,
      ),
    };
  });

/**
 * A short, stable digest of a reply's words (founder, 2026-12-02): the same words in the same thread in the same minute
 * are one send, so a double click or a retried request cannot send the reply twice, while different words are always
 * their own send and never collapse into each other.
 */
function replyDigest(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * A reply written in Admin, sent from admin@ (founder, 2026-11-17) to the address that wrote to us, and stored on the
 * thread so the conversation is complete the next time someone opens it.
 */
export const replyToInboxThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        threadId: z.string().uuid(),
        body: z.string().trim().min(2, "Write a reply first.").max(8000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ ok: true; messageId: string }> => {
    const { db, mailboxes } = await inboxDb(context);
    const { data: thread } = await db
      .from("admin_inbox_threads" as never)
      .select("id, mailbox, subject, counterpart_email")
      .eq("id", data.threadId)
      .maybeSingle();
    const row = thread as unknown as Pick<
      ThreadRow,
      "id" | "mailbox" | "subject" | "counterpart_email"
    > | null;
    if (!row) throw new Error("That conversation is no longer here.");
    if (!mailboxes.includes(row.mailbox))
      throw new Error("That conversation belongs to another mailbox.");

    // The reply leaves from the mailbox the mail arrived at, so the answer comes back to the desk that owns it. The
    // mailbox is already one this person may read, and reading it is what grants answering it.
    const replyMailbox = row.mailbox;
    const replyAddress = INBOX_ADDRESS[row.mailbox];

    const base = row.subject.trim() || "(no subject)";
    const subject = /^(re|fwd?)\s*:/i.test(base) ? base : `Re: ${base}`;
    const body = data.body.trim();
    const html = emailLayout(
      `<p style="font-size:15px;line-height:1.6;white-space:pre-wrap">${escapeHtml(body)}</p>`,
      {
        // A reply carries no heading, so the subject it answers is what the preview says.
        preheader: subject,
        reason: "You're receiving this because you wrote to us and this is our reply.",
      },
    );

    // The row's id names the stored message; the send's key is the thread, the words and the minute, so a double
    // click or a retried request sends one email while a different reply is always its own send.
    const messageId = crypto.randomUUID();
    const { data: lastInbound } = await db
      .from("admin_inbox_messages" as never)
      .select("message_id")
      .eq("thread_id", row.id)
      .eq("direction", "inbound")
      .order("received_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // The last mail we received is what this answers, so the headers name it and the two conversations match.
    const inReplyTo = (lastInbound as { message_id: string | null } | null)?.message_id ?? null;

    const sent = await sendMail({
      from: replyMailbox,
      to: [row.counterpart_email],
      replyTo: replyAddress,
      subject,
      html,
      ...(inReplyTo ? { inReplyTo } : {}),
      key: mailKey(
        "inbox-reply",
        row.id,
        replyDigest(body),
        Math.floor(Date.now() / 60_000),
      ),
    });
    if (!sent.ok) {
      console.error(
        `Admin inbox: reply failed [${sent.status ?? sent.detail}]: ${sent.detail ?? ""}`,
      );
      throw new Error(
        sent.detail === "no-key"
          ? "Email sending is not configured yet."
          : `The reply was not sent (${sent.status ?? "network"}). Nothing was stored, so you can send it again.`,
      );
    }

    const now = new Date().toISOString();
    const { error: insertError } = await db.from("admin_inbox_messages" as never).insert({
      id: messageId,
      thread_id: row.id,
      mailbox: row.mailbox,
      direction: "outbound",
      in_reply_to: inReplyTo,
      from_email: replyAddress,
      from_name: "Came Through Audio",
      to_emails: [row.counterpart_email],
      subject,
      body_text: body,
      body_html: html,
      resend_id: sent.id ?? null,
      send_status: "sent",
      received_at: now,
      created_by: context.userId,
    } as never);
    if (insertError) {
      // The mail went out; say so plainly instead of asking for a send that would be a second copy.
      console.error("Admin inbox: the reply sent but could not be stored:", insertError.message);
      throw new Error(
        "The reply was sent, but it couldn't be saved to the thread. Refresh to see it.",
      );
    }

    await db
      .from("admin_inbox_threads" as never)
      .update({ last_message_at: now } as never)
      .eq("id", row.id);
    return { ok: true, messageId };
  });
