import { SITE_URL } from "./email-layout";

/**
 * No third-party address in member-facing mail (founder, 2026-12-04). A password reset used to carry the auth provider's
 * own verify address — `https://<project-ref>.supabase.co/auth/v1/verify?token=…&redirect_to=…` — printed in full under
 * the button, so the one address a member was asked to trust named a company they had never heard of and carried a live
 * token. Every link we email is now on our own site: the token goes to `/auth/verify`, which exchanges it for a session
 * in the browser and sends the member on to the page that finishes the job.
 *
 * Keep this the only place an auth link is built: the provider's own action link is its URL, on its own domain, and it
 * must never appear in an email.
 */

/** The two emails we mint ourselves: a password reset, and a staff invite that lands on the same page. */
export type AuthLinkKind = "recovery" | "invite";

/** The address an auth email links to: our own `/auth/verify`, carrying the one-time token. */
export function authLink(tokenHash: string, kind: AuthLinkKind): string {
  const token = encodeURIComponent(tokenHash);
  return `${SITE_URL}/auth/verify?token_hash=${token}&type=${kind}`;
}

/** Where `/auth/verify` sends the member once the token has been exchanged. */
export function authLanding(kind: AuthLinkKind): string {
  // The staff invite says what it is for on the same page (founder, 2026-11-05).
  return kind === "invite" ? "/reset-password?invite=1" : "/reset-password";
}
