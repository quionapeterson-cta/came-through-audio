// LOCKED: SERVER ONLY — the secret key never reaches the browser.
//
// Supabase's retired legacy `service_role` JWT and the rotated secret key are two names for one power, so the server reads
// whichever one its host holds: `SUPABASE_SECRET_KEY` first (the rotated name), then `SUPABASE_SERVICE_ROLE_KEY` (the name
// Cloudflare's Worker secrets and GitHub Actions already use, founder, 2026-12-11). No value is written here; both keys
// come from the host's own secrets.

/** The service-role key this server was given, or undefined when the host holds neither name. */
export function supabaseServiceKey(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const secret = env["SUPABASE_SECRET_KEY"]?.trim();
  if (secret) return secret;
  const legacyName = env["SUPABASE_SERVICE_ROLE_KEY"]?.trim();
  return legacyName || undefined;
}
