/**
 * The record of launch-gift emails that actually went out (founder, 2026-12-04).
 *
 * The launch gift is emailed by hand on launch day, and the panel used to have no way to tell a signer we reached from
 * one nobody did: a press that hit a host with no sending key, or a bounce, left no trace to look for. `launch_gift_emails`
 * holds one row per signer, and this module is the whole of its contract with the app — read it for the panel, write it
 * after Resend accepts a message.
 *
 * Nothing here touches the gift itself. `sent_at` is the message; the `subscriptions` row `launch_gift_<party id>` is the
 * three months, and it still starts only when the signer presses Start. A read that fails is reported as unknown rather
 * than as "not sent", so a transient error never sends a founder back to re-email everybody.
 */

export type GiftEmailActor = { userId: string; email: string };

/** A row of `launch_gift_emails`: `sent_at` is the last launch email that went out to that signer. */
export type GiftEmailLogEntry = { party_id: string; sent_at: string };

/** What a send writes. `sent_by_email` keeps the trail readable after the account is removed. */
export type GiftEmailLogRecord = {
  party_id: string;
  sent_at: string;
  sent_by: string | null;
  sent_by_email: string | null;
};

/** Only the two Supabase calls the log makes, so a test can stand in for the database. */
type LogClient = {
  from: (table: string) => {
    select: (columns: string) => {
      in: (
        column: string,
        values: string[],
      ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
    };
    upsert: (row: GiftEmailLogRecord) => PromiseLike<{ error: { message: string } | null }>;
  };
};

const TABLE = "launch_gift_emails";

/** Party id to the last time that signer's launch email went out. */
export function giftEmailsSentTimes(
  rows: GiftEmailLogEntry[] | null | undefined,
): Map<string, string> {
  return new Map((rows ?? []).map((r) => [r.party_id, r.sent_at]));
}

/** What a send records: the signer, the moment, and the account that pressed the button. */
export function giftEmailRecord(
  partyId: string,
  actor: GiftEmailActor,
  now: Date = new Date(),
): GiftEmailLogRecord {
  return {
    party_id: partyId,
    sent_at: now.toISOString(),
    sent_by: actor.userId || null,
    sent_by_email: actor.email || null,
  };
}

/**
 * Reads the log for the signers on screen. `ready: false` means the log itself could not be read — the migration is not
 * applied yet, or the query failed — which the panel shows as "record unavailable" instead of "not sent".
 */
export async function launchEmailsSent(
  db: unknown,
  partyIds: string[],
): Promise<{ emails: Map<string, string>; ready: boolean }> {
  if (!partyIds.length) return { emails: new Map(), ready: true };
  const client = db as unknown as LogClient;
  const { data, error } = await client
    .from(TABLE)
    .select("party_id, sent_at")
    .in("party_id", partyIds);
  if (error) {
    console.warn("Launch-gift email log unreadable:", error.message);
    return { emails: new Map(), ready: false };
  }
  return { emails: giftEmailsSentTimes(data as GiftEmailLogEntry[]), ready: true };
}

/**
 * Records a send that Resend accepted. Best effort on purpose: the message is what matters, so a bookkeeping failure is
 * logged loudly and never turned into a failed send — the row then still offers Send email, which is the safer way to be
 * wrong.
 */
export async function markGiftEmailed(
  db: unknown,
  partyId: string,
  actor: GiftEmailActor,
  now: Date = new Date(),
): Promise<void> {
  const client = db as unknown as LogClient;
  const { error } = await client.from(TABLE).upsert(giftEmailRecord(partyId, actor, now));
  if (error)
    console.warn(
      `[launch-gift] launch email went out but was not recorded for party ${partyId}: ${error.message}`,
    );
}
