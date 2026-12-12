import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { listPublicBeats, type Db } from "./journal.server";
import { hasBeatStoreAccess } from "./beat-store-access.server";
import {
  LABEL_STORE_SEGMENT,
  isSignedProducer,
  producerSlug,
  shelfOwnerId,
  storeProducers,
  type StoreBeat,
  type Storefront,
} from "./beat-store";
import { beatStorePass } from "./plans";
import { stickerCoverArt } from "./beat-cover";
import type { StoreRowBeat } from "@/components/BeatStore";

/**
 * The beat storefronts' reads and the access pass checkout (founder, 2026-12-08).
 *
 * `/store` is the official label shelf and `/store/<slug>` is one producer's shelf. Both are read on the server, so the
 * page arrives with its cards and a share link previews. Nothing here hands a storage key or a preview stream to a
 * signed-out browser.
 */
async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Db;
}

async function origin() {
  const { getRequest } = await import("@tanstack/react-start/server");
  return new URL(getRequest().url).origin;
}

/** The official Came Through Audio Beat Store: every public beat, grouped under the producer who made it. */
export const listStoreBeats = createServerFn({ method: "GET" }).handler(async () => {
  const beats = await listPublicBeats(await db());
  return { beats, producers: storeProducers(beats) };
});

/** The avatar a producer saved, kept to something a page can render safely. */
function avatarUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const src = value.trim();
  if (!src) return null;
  if (/^https:\/\//i.test(src)) return src;
  if (src.startsWith("/")) return src;
  // An uploaded photo is saved as a data URL. A badge path is not, and neither is anything huge.
  if (src.startsWith("data:image/") && src.length <= 400_000) return src;
  return null;
}

function profileBio(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, 600);
}

type ProfileRow = {
  id: string;
  stage_name: string | null;
  legal_name: string | null;
  artist_defaults: unknown;
};

/**
 * One producer's shelf, read without an account. A slug is made from the stage name (else the legal name), so the
 * address follows the name. Only beats that are both published and public are shown, and only this producer's.
 */
export const getProducerStorefront = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ producerSlug: z.string().trim().min(1).max(80) }).parse(d))
  .handler(async ({ data }): Promise<Storefront | null> => {
    const client = await db();
    const slug = producerSlug(data.producerSlug);
    if (!slug) return null;

    const { data: profileRows } = await client
      .from("profiles")
      .select("id, stage_name, legal_name, artist_defaults")
      .limit(2000);
    const rows = (profileRows ?? []) as ProfileRow[];
    // Two accounts can carry one stage name (the founder's own and the demo account do), so every profile the address
    // could mean is a candidate rather than the first row the read happened to return.
    const candidates = rows.filter((row) => {
      const candidate = row.stage_name?.trim() || row.legal_name?.trim() || "";
      return !!candidate && producerSlug(candidate) === slug;
    });
    if (!candidates.length) return null;

    const { data: beatRows } = await client
      .from("producer_beats")
      .select("*")
      .in("producer_id", candidates.map((row) => row.id))
      .eq("is_published", true)
      .eq("is_public", true)
      .order("created_at", { ascending: false })
      .limit(200);
    const publicRows = (beatRows ?? []) as {
      producer_id: string;
      id: string;
      title: string;
      public_slug: string | null;
      musical_key: string;
      bpm: number | null;
      genre: string;
      cover_r2_key: string | null;
      preview_r2_key: string | null;
      non_exclusive_price_cents: number;
      trackout_price_cents: number;
      exclusive_price_cents: number;
    }[];
    // The shelf belongs to the account that actually has beats in the store (newest beat first), so a shared name can
    // never hand the link to an account with nothing on it. With no beats anywhere, the first candidate owns the name.
    const ownerId = shelfOwnerId(candidates, publicRows);
    const profile = candidates.find((row) => row.id === ownerId) ?? candidates[0]!;
    const name = profile.stage_name?.trim() || profile.legal_name?.trim() || "";
    const defaults = (profile.artist_defaults ?? {}) as { avatar?: unknown; bio?: unknown };

    const beats: StoreBeat[] = [];
    for (const row of publicRows.filter((beat) => beat.producer_id === profile.id)) {
      const beatSlug = row.public_slug?.trim();
      if (!beatSlug) continue;
      beats.push({
        id: row.id,
        slug: beatSlug,
        title: row.title,
        producerName: name,
        producerSlug: slug,
        musicalKey: row.musical_key,
        bpm: row.bpm,
        genre: row.genre,
        coverUrl: row.cover_r2_key ? `/beat/${encodeURIComponent(beatSlug)}/cover` : null,
        // The preview plays from our own route, which checks the beat is public before it signs a link (2026-12-10).
        previewUrl: row.preview_r2_key ? `/beat/${encodeURIComponent(beatSlug)}/audio` : null,
        // A sticker cover is drawn from its own art path beside the card (founder, 2026-12-09).
        coverArt: row.cover_r2_key ? stickerCoverArt(row.cover_r2_key) : null,
        nonExclusiveCents: row.non_exclusive_price_cents,
        trackoutCents: row.trackout_price_cents,
        limitedNonExclusiveCents: storeRow(row).limited_non_exclusive_price_cents ?? 0,
        limitedExclusiveCents: storeRow(row).limited_exclusive_price_cents ?? 0,
        exclusiveCents: row.exclusive_price_cents,
        mood: storeRow(row).mood ?? "",
        durationSec: storeRow(row).duration_sec ?? null,
        ...(storeRow(row).available_files ? { availableFiles: storeRow(row).available_files! } : {}),
        storeOwnerType: storeRow(row).store_owner_type ?? "independent",
        ownerSlug: storeRow(row).store_owner_type === "cta_label" ? LABEL_STORE_SEGMENT : slug,
        itemType: storeRow(row).item_type ?? "beat",
      });
    }

    // The label store keeps every label-signed beat, even one sold exclusively (shown with the gold lock), so a link
    // never 404s. A producer's own shelf shows only what is still for sale.
    const seller = storeRow(publicRows[0] ?? {}).store_owner_type === "cta_label";
    return {
      producer: {
        name,
        slug,
        bio: profileBio(defaults.bio),
        avatarUrl: avatarUrl(defaults.avatar),
        signed: seller || isSignedProducer(name),
      },
      beats,
    };
  });

/**
 * One public beat as every store row draws it, read without an account (founder, 2026-12-09): the `?record_beat=` link
 * from a public store row needs the beat the buyer tapped, and the demo needs it before the writer is signed in on that
 * page. Only a beat that is published and public is returned, so the address cannot reach a private listing.
 */
export const getPublicStoreBeat = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ beatSlug: z.string().trim().min(1).max(120) }).parse(d))
  .handler(async ({ data }): Promise<{ beat: StoreRowBeat } | null> => {
    const client = await db();
    const { data: beatRows } = await client
      .from("producer_beats")
      .select("*")
      .eq("public_slug", data.beatSlug)
      .eq("is_published", true)
      .eq("is_public", true)
      .limit(1);
    const row = (beatRows ?? [])[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    const producerId = row["producer_id"] as string;
    const { data: profile } = await client
      .from("profiles")
      .select("id, stage_name, legal_name, artist_defaults")
      .eq("id", producerId)
      .maybeSingle();
    const p = profile as ProfileRow | null;
    const name = p?.stage_name?.trim() || p?.legal_name?.trim() || "";
    const ownerType = storeRow(row).store_owner_type ?? "independent";
    const slug = (row["public_slug"] as string) || data.beatSlug;
    return {
      beat: {
        id: row["id"] as string,
        slug,
        title: (row["title"] as string) || "Beat",
        producerName: name,
        producerId,
        producerSlug: producerSlug(name),
        musicalKey: (row["musical_key"] as string) ?? "",
        bpm: (row["bpm"] as number | null) ?? null,
        genre: (row["genre"] as string) ?? "",
        coverUrl: row["cover_r2_key"] ? `/beat/${encodeURIComponent(slug)}/cover` : null,
        previewUrl: row["preview_r2_key"] ? `/beat/${encodeURIComponent(slug)}/audio` : null,
        coverArt: row["cover_r2_key"] ? stickerCoverArt(row["cover_r2_key"] as string) : null,
        nonExclusiveCents: (row["non_exclusive_price_cents"] as number) ?? 0,
        trackoutCents: (row["trackout_price_cents"] as number) ?? 0,
        limitedNonExclusiveCents: storeRow(row).limited_non_exclusive_price_cents ?? 0,
        limitedExclusiveCents: storeRow(row).limited_exclusive_price_cents ?? 0,
        exclusiveCents: (row["exclusive_price_cents"] as number) ?? 0,
        mood: storeRow(row).mood ?? "",
        durationSec: storeRow(row).duration_sec ?? null,
        ...(storeRow(row).available_files ? { availableFiles: storeRow(row).available_files! } : {}),
        storeOwnerType: ownerType,
        ownerSlug: ownerType === "cta_label" ? LABEL_STORE_SEGMENT : producerSlug(name),
        itemType: storeRow(row).item_type ?? "beat",
        isExclusiveSold: !!row["is_exclusive_sold"],
      },
    };
  });

/** A producer_beats row read with the four-tier columns, which an older select type does not name yet. */
function storeRow(row: unknown): {
  limited_non_exclusive_price_cents?: number | null;
  limited_exclusive_price_cents?: number | null;
  mood?: string | null;
  duration_sec?: number | null;
  available_files?: { mp3?: boolean; wav?: boolean; trackout?: boolean } | null;
  store_owner_type?: "cta_label" | "independent" | null;
  item_type?: "beat" | "merch" | "pack" | null;
} {
  return (row ?? {}) as {
    limited_non_exclusive_price_cents?: number | null;
    limited_exclusive_price_cents?: number | null;
    mood?: string | null;
    duration_sec?: number | null;
    available_files?: { mp3?: boolean; wav?: boolean; trackout?: boolean } | null;
    store_owner_type?: "cta_label" | "independent" | null;
    item_type?: "beat" | "merch" | "pack" | null;
  };
}

/** Whether this account may list a beat, so the workspace knows before a tap what it will show. */
export const beatStoreAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({
    hasPass: await hasBeatStoreAccess(await db(), context.userId),
  }));

/**
 * One Stripe Checkout for an access pass, on the Beat Store's own client. The price always comes from Stripe's lookup
 * key, and the amount is checked against the published price before anything is charged.
 */
export const startBeatStoreCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ lookupKey: z.string().trim().min(1).max(60) }).parse(d))
  .handler(async ({ data, context }): Promise<{ url: string }> => {
    const pass = beatStorePass(data.lookupKey);
    if (!pass) throw new Error("That pass isn't one we sell.");
    const [
      { createBeatStoreStripeClient },
      { CHECKOUT_UNAVAILABLE, checkoutEnvironmentError, getPaymentsEnvironment },
      { amountProblem },
      { readCountedPaymentsEnvironment },
    ] = await Promise.all([
      import("./stripe.server"),
      import("./payments-env"),
      import("./price-check"),
      import("./payments-env.server"),
    ]);
    const env = getPaymentsEnvironment();
    // A pass bought in a mode the database does not count takes money for a pass that never shows (founder, 2026-12-09).
    // Refused before Stripe is called, the same rule membership checkout uses. A count that could not be read falls back
    // to the mode the app sells in, so a read that failed is not made to look like a mode that disagreed (2026-12-11).
    const counted = await readCountedPaymentsEnvironment();
    const refusal = counted.read
      ? checkoutEnvironmentError(env, counted.env)
      : checkoutEnvironmentError(env, env);
    if (refusal) throw new Error(refusal);
    const stripe = createBeatStoreStripeClient(env);
    const prices = await stripe.prices.list({
      lookup_keys: [pass.lookupKey],
      active: true,
      limit: 1,
    });
    const price = prices.data[0];
    if (!price) {
      console.error(`Stripe price with lookup key ${pass.lookupKey} not found (${env})`);
      throw new Error("This pass isn't available to buy yet. Contact support and we'll help right away.");
    }
    const problem = amountProblem(pass.lookupKey, price.unit_amount);
    if (problem) throw new Error(problem);

    const base = await origin();
    const back = `${base}/workspace?tab=journal&journal=beats`;
    const metadata = { kind: "beat_store_pass", userId: context.userId, priceId: pass.lookupKey };
    const session = await stripe.checkout.sessions.create({
      mode: pass.mode,
      line_items: [{ price: price.id, quantity: 1 }],
      success_url: `${back}&beatPass=success`,
      cancel_url: `${back}&beatPass=cancelled`,
      client_reference_id: context.userId,
      metadata,
      // The subscription carries the same facts, because its webhook event is what records the monthly or yearly pass.
      ...(pass.mode === "subscription" ? { subscription_data: { metadata } } : {}),
    });
    if (!session.url) throw new Error("Stripe didn't return a checkout link.");
    return { url: session.url };
  });
