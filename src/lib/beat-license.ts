/**
 * The token on a beat license's download link (founder, 2026-12-08).
 *
 * The license PDF belongs to one buyer and carries their legal name, PRO and IPI, so the link cannot be a bare order id.
 * `listBeatDownloads` mints a token from the order id and the deployment's own secret, and the route checks it before a
 * byte is drawn. It is the same idea as the invite tokens: the link is the capability, and an unreadable database or a
 * wrong secret is a refusal, never an open door.
 */

const encoder = new TextEncoder();

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
}

export async function beatLicenseToken(orderId: string, secret: string): Promise<string> {
  if (!secret) return "";
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(orderId));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A constant-time-enough compare: the same length and each character checked. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length || !a) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function beatLicenseTokenValid(
  orderId: string,
  token: string | null,
  secret: string,
): Promise<boolean> {
  if (!token) return false;
  return same(await beatLicenseToken(orderId, secret), token);
}

/** The download address a paid order shows its buyer. */
export function beatLicensePath(orderId: string, token: string): string {
  return `/api/beat/license/${encodeURIComponent(orderId)}?t=${encodeURIComponent(token)}`;
}
