import { createServerFn } from "@tanstack/react-start";
import { listPublicBeats, type Db } from "./journal.server";

/**
 * The master storefront's read (founder, 2026-12-07). It takes no account and no arguments: every public, published
 * beat, read on the server so the page arrives with its cards instead of fetching them in the browser.
 */
async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Db;
}

export const listStoreBeats = createServerFn({ method: "GET" }).handler(async () =>
  listPublicBeats(await db()),
);
