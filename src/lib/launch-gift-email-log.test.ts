import { describe, expect, it, vi } from "vitest";
import {
  giftEmailRecord,
  giftEmailsSentTimes,
  launchEmailsSent,
  markGiftEmailed,
} from "./launch-gift-email-log";

type Row = { party_id: string; sent_at: string };

/** A stand-in for the database: records what was read and written, and can fail either side. */
function fakeDb(o: { rows?: Row[]; readError?: string; writeError?: string } = {}) {
  const reads: { table: string; column: string; values: string[] }[] = [];
  const written: unknown[] = [];
  const tables: string[] = [];
  const db = {
    from: (table: string) => {
      tables.push(table);
      return {
        select: (columns: string) => ({
          in: (column: string, values: string[]) => {
            reads.push({ table, column, values });
            return Promise.resolve({
              data: o.rows ?? [],
              error: o.readError ? { message: o.readError } : null,
            });
          },
        }),
        upsert: (row: unknown) => {
          written.push(row);
          return Promise.resolve({
            error: o.writeError ? { message: o.writeError } : null,
          });
        },
      };
    },
  };
  return { db, reads, written, tables };
}

describe("launch-gift email log", () => {
  it("reads who has been emailed, one time per signer", async () => {
    const sent = fakeDb({
      rows: [
        { party_id: "p1", sent_at: "2026-12-04T13:05:00.000Z" },
        { party_id: "p2", sent_at: "2026-12-04T13:06:00.000Z" },
      ],
    });
    const log = await launchEmailsSent(sent.db, ["p1", "p2", "p3"]);
    expect(log.ready).toBe(true);
    expect(log.emails.get("p1")).toBe("2026-12-04T13:05:00.000Z");
    expect(log.emails.get("p2")).toBe("2026-12-04T13:06:00.000Z");
    // A signer with no row has never been emailed.
    expect(log.emails.get("p3")).toBeUndefined();
    expect(sent.tables).toEqual(["launch_gift_emails"]);
    expect(sent.reads[0]).toEqual({
      table: "launch_gift_emails",
      column: "party_id",
      values: ["p1", "p2", "p3"],
    });
  });

  it("asks the database nothing when there are no signers", async () => {
    const sent = fakeDb();
    const log = await launchEmailsSent(sent.db, []);
    expect(log).toEqual({ emails: new Map(), ready: true });
    expect(sent.tables).toEqual([]);
  });

  it("reports an unreadable log as unknown, never as unsent", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sent = fakeDb({ readError: 'relation "launch_gift_emails" does not exist' });
    const log = await launchEmailsSent(sent.db, ["p1"]);
    expect(log.ready).toBe(false);
    expect(log.emails.size).toBe(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("records the signer, the moment and who pressed the button", async () => {
    const sent = fakeDb();
    const now = new Date("2026-12-04T09:00:00.000Z");
    await markGiftEmailed(
      sent.db,
      "p1",
      { userId: "u1", email: "founder@camethroughaudio.com" },
      now,
    );
    expect(sent.written).toEqual([
      {
        party_id: "p1",
        sent_at: "2026-12-04T09:00:00.000Z",
        sent_by: "u1",
        sent_by_email: "founder@camethroughaudio.com",
      },
    ]);
  });

  it("leaves the actor blank rather than writing an empty string", () => {
    expect(
      giftEmailRecord("p1", { userId: "", email: "" }, new Date("2026-12-04T09:00:00Z")),
    ).toEqual({
      party_id: "p1",
      sent_at: "2026-12-04T09:00:00.000Z",
      sent_by: null,
      sent_by_email: null,
    });
  });

  it("never fails a send because the record could not be written", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sent = fakeDb({ writeError: "permission denied for table launch_gift_emails" });
    await expect(
      markGiftEmailed(sent.db, "p1", { userId: "u1", email: "a@b.co" }),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("keeps the last row it is given for a signer", () => {
    const times = giftEmailsSentTimes([
      { party_id: "p1", sent_at: "2026-12-04T09:00:00.000Z" },
      { party_id: "p1", sent_at: "2026-12-05T09:00:00.000Z" },
    ]);
    expect(times.get("p1")).toBe("2026-12-05T09:00:00.000Z");
  });
});
