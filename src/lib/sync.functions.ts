import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireStaffAccess } from "./staff-access.server";
import { listPublicBeats, type Db } from "./journal.server";
import { canActivateSync, canMoveSync, submissionProblems, syncCatalog, syncLive } from "./sync-licensing";

/**
 * B2B sync licensing (founder, 2026-12-09): the /sync catalog, a quote request, an outside producer's submission, the
 * two signatures on the 50/50 net schedule, and the staff review that moves a submission along.
 *
 * The catalog is read on the server and sorted label-signed first. A quote request creates a `sync_inquiries` row and
 * never a lease checkout. Every status move is checked here, so the browser can only ask for a move the rules allow.
 * Staff review goes through `requireStaffAccess`, the same `user_roles` lookup every staff panel uses.
 */
async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Db;
}

/** The /sync catalog: every live sync beat, label-signed first, then the curated outside beats. */
export const listSyncCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const beats = await listPublicBeats(await db());
  // A sync buyer needs the separate tracks: a beat with no trackout file is not in the catalog yet.
  return { beats: syncCatalog(beats, { stemsOnly: true }) };
});

/** A buyer asks for a sync quote. It is a message to a person, never a charge. */
export const requestSyncQuote = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        beatId: z.string().uuid(),
        name: z.string().trim().min(1, "Add your name").max(160),
        email: z.string().trim().email("Add an email we can answer").max(254),
        company: z.string().trim().max(160).default(""),
        project: z.string().trim().max(2000).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const client = await db();
    const { data: beat } = await client
      .from("producer_beats")
      .select("id, producer_id, sync_status, store_owner_type, trackout_zip_key, is_exclusive_sold")
      .eq("id", data.beatId)
      .maybeSingle();
    const row = beat as {
      id: string;
      producer_id: string;
      sync_status: string;
      store_owner_type: string | null;
      trackout_zip_key: string | null;
      is_exclusive_sold: boolean | null;
    } | null;
    // The same rule the catalog reads (founder, 2026-12-10): a label beat with its stems is open without a review.
    const open =
      !!row &&
      syncLive({
        storeOwnerType: row.store_owner_type ?? "independent",
        syncStatus: row.sync_status,
        availableFiles: { trackout: !!row.trackout_zip_key },
        isExclusiveSold: !!row.is_exclusive_sold,
      });
    if (!row || !open) throw new Error("That beat isn't open for sync quotes right now.");
    const { error } = await client.from("sync_inquiries" as never).insert({
      beat_id: row.id,
      producer_id: row.producer_id,
      name: data.name,
      email: data.email,
      company: data.company,
      project: data.project,
    } as never);
    if (error) throw new Error("Couldn't send that request. Try again.");
    return { ok: true as const };
  });

/** An outside producer submits a beat for sync: the declaration, the co-producers and the IPI come first. */
export const submitBeatForSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        beatId: z.string().uuid(),
        noUnclearedSamples: z.boolean(),
        coProducers: z
          .array(z.object({ name: z.string().trim().max(120), share: z.string().trim().max(10) }))
          .max(20)
          .default([]),
        ipi: z.string().trim().max(40).default(""),
        mood: z.string().trim().max(60).default(""),
        note: z.string().trim().max(2000).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ status: string }> => {
    const client = await db();
    const { data: beat } = await client
      .from("producer_beats")
      .select("id, producer_id")
      .eq("id", data.beatId)
      .maybeSingle();
    const row = beat as { id: string; producer_id: string } | null;
    if (!row || row.producer_id !== context.userId) throw new Error("That beat isn't yours.");
    const problems = submissionProblems(data);
    if (problems.length) throw new Error(problems.join(" "));
    const { error } = await client.from("sync_submissions" as never).upsert(
      {
        beat_id: row.id,
        producer_id: context.userId,
        status: "submitted",
        no_uncleared_samples: data.noUnclearedSamples,
        co_producers: data.coProducers.filter((c) => c.name.trim()),
        ipi: data.ipi,
        mood: data.mood,
        note: data.note,
      } as never,
      { onConflict: "beat_id" },
    );
    if (error) throw new Error("Couldn't send that submission. Try again.");
    await client
      .from("producer_beats")
      .update({ sync_status: "submitted", ...(data.mood ? { mood: data.mood } : {}) } as never)
      .eq("id", row.id);
    return { status: "submitted" };
  });

/** The producer signs the separate 50/50 net schedule. CTA countersigns from the staff review. */
export const signSyncTerms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ beatId: z.string().uuid(), name: z.string().trim().min(1).max(160) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<{ producerSignedAt: string }> => {
    const client = await db();
    const { data: beat } = await client
      .from("producer_beats")
      .select("id, producer_id")
      .eq("id", data.beatId)
      .maybeSingle();
    const row = beat as { id: string; producer_id: string } | null;
    if (!row || row.producer_id !== context.userId) throw new Error("That beat isn't yours.");
    const at = new Date().toISOString();
    const { error } = await client.from("sync_terms" as never).upsert(
      {
        beat_id: row.id,
        producer_id: context.userId,
        producer_signed_at: at,
        producer_signed_name: data.name,
      } as never,
      { onConflict: "beat_id" },
    );
    if (error) throw new Error("Couldn't sign the schedule. Try again.");
    return { producerSignedAt: at };
  });

/**
 * The staff review screen's list (founder, 2026-12-09): every beat that has been sent for sync, newest first, with the
 * producer's declaration, its signatures and the status the move rules read. Staff only, by the same gate the review uses.
 */
export const listSyncSubmissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireStaffAccess(context, "Only staff can review a sync submission.");
    const client = await db();
    const { data: beats, error } = await client
      .from("producer_beats")
      .select("id, producer_id, title, sync_status, sync_enabled, store_owner_type")
      .neq("sync_status", "none")
      .order("updated_at", { ascending: false })
      .limit(200);
    if (error) throw new Error("Couldn't read the sync submissions.");
    const rows = (beats ?? []) as {
      id: string;
      producer_id: string;
      title: string;
      sync_status: string;
      sync_enabled: boolean;
      store_owner_type: string | null;
    }[];
    const [{ data: subs }, { data: terms }] = await Promise.all([
      client.from("sync_submissions" as never).select("*") as unknown as Promise<{ data: unknown[] | null }>,
      client.from("sync_terms" as never).select("*") as unknown as Promise<{ data: unknown[] | null }>,
    ]);
    const subOf = new Map(
      ((subs ?? []) as { beat_id: string }[]).map((s) => [s.beat_id, s as Record<string, unknown>]),
    );
    const termsOf = new Map(
      ((terms ?? []) as { beat_id: string }[]).map((t) => [t.beat_id, t as Record<string, unknown>]),
    );
    const { displayName } = await import("./journal.server");
    return {
      rows: await Promise.all(
        rows.map(async (beat) => {
          const sub = subOf.get(beat.id) ?? {};
          const t = termsOf.get(beat.id) ?? {};
          return {
            beatId: beat.id,
            title: beat.title,
            status: beat.sync_status,
            syncEnabled: !!beat.sync_enabled,
            storeOwnerType: beat.store_owner_type === "cta_label" ? "cta_label" : "independent",
            producerName: await displayName(client, beat.producer_id),
            noUnclearedSamples: sub["no_uncleared_samples"] === true,
            ipi: String(sub["ipi"] ?? ""),
            note: String(sub["note"] ?? ""),
            coProducers: Array.isArray(sub["co_producers"])
              ? (sub["co_producers"] as { name: string; share: string }[])
              : [],
            producerSignedAt: (t["producer_signed_at"] as string | null) ?? null,
            ctaSignedAt: (t["cta_signed_at"] as string | null) ?? null,
          };
        }),
      ),
    };
  });

/** Staff review: move a submission along, and countersign the schedule when it is approved. */
export const reviewSyncSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        beatId: z.string().uuid(),
        to: z.enum(["in_review", "approved_pending_terms", "active_in_sync", "rejected"]),
        note: z.string().trim().max(2000).default(""),
        countersignName: z.string().trim().max(160).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ status: string }> => {
    await requireStaffAccess(context, "Only staff can review a sync submission.");
    const client = await db();
    const { data: beat } = await client
      .from("producer_beats")
      .select("id, sync_status, sync_enabled, store_owner_type")
      .eq("id", data.beatId)
      .maybeSingle();
    const row = beat as
      | { id: string; sync_status: string; sync_enabled: boolean; store_owner_type: string }
      | null;
    if (!row) throw new Error("That beat isn't in the store.");
    // A resubmitted beat reads `rejected`: the review may take it to `in_review` from there.
    if (!canMoveSync(row.sync_status, data.to) && !(row.sync_status === "rejected" && data.to === "in_review"))
      throw new Error("That submission can't move there from where it is.");
    if (data.to === "active_in_sync") {
      const { data: terms } = await client
        .from("sync_terms" as never)
        .select("producer_signed_at, cta_signed_at")
        .eq("beat_id", row.id)
        .maybeSingle();
      const signed = row.store_owner_type === "cta_label";
      if (
        !canActivateSync({
          signed,
          syncEnabled: row.sync_enabled,
          status: row.sync_status,
          terms: (terms ?? null) as { producer_signed_at: string | null; cta_signed_at: string | null } | null,
        })
      )
        throw new Error(
          signed
            ? "Switch the beat's sync flag on first."
            : "Both signatures must be on the 50/50 net schedule before the beat goes live in sync.",
        );
    }
    if (data.to === "approved_pending_terms" && data.countersignName) {
      await client
        .from("sync_terms" as never)
        .update({ cta_signed_at: new Date().toISOString(), cta_signed_name: data.countersignName } as never)
        .eq("beat_id", row.id);
    }
    const { error } = await client
      .from("producer_beats")
      .update({ sync_status: data.to } as never)
      .eq("id", row.id);
    if (error) throw new Error("Couldn't move that submission. Try again.");
    await client
      .from("sync_submissions" as never)
      .update({ status: data.to, staff_note: data.note } as never)
      .eq("beat_id", row.id);
    return { status: data.to };
  });

/** One ledger row as the admin table reads it. */
export type LedgerRow = {
  id: string;
  order_id: string | null;
  beat_id: string | null;
  producer_id: string | null;
  store_owner_type: string;
  license_tier: string | null;
  kind: string;
  gross_amount: number;
  stripe_fee: number;
  cta_cut: number;
  producer_net: number;
  is_adjustment: boolean;
  payout_mode: string;
  payout_reference: string | null;
  note: string;
  created_at: string;
};

/**
 * The admin ledger (founder, 2026-12-09): every split row, filtered by producer, tier, date range and status. A sync
 * deal's producer half reads `owed_to_producer` until it is sent, then `paid`.
 */
export const listSplitLedger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        producerId: z.string().uuid().optional(),
        tier: z.string().trim().max(40).optional(),
        from: z.string().trim().max(40).optional(),
        to: z.string().trim().max(40).optional(),
        mode: z
          .enum(["settled_direct", "settled_connect_split", "owner_retained", "owed_to_producer", "paid"])
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireStaffAccess(context, "Only staff can read the ledger.");
    const client = await db();
    let query = client
      .from("order_splits" as never)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (data.producerId) query = query.eq("producer_id", data.producerId);
    if (data.tier) query = query.eq("license_tier", data.tier);
    if (data.mode) query = query.eq("payout_mode", data.mode);
    if (data.from) query = query.gte("created_at", data.from);
    if (data.to) query = query.lte("created_at", data.to);
    const { data: rows, error } = await query;
    if (error) throw new Error("Couldn't read the ledger.");
    return { rows: (rows ?? []) as LedgerRow[] };
  });
