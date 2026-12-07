import { SITE_URL } from "./email-layout";
import { safeRedirectPath } from "./safe-redirect";

/**
 * No third-party address in member-facing mail (founder, 2026-12-04). A password reset used to carry the auth provider's
 * own verify address — `https://<project-ref>.supabase.co/auth/v1/verify?token=…&redirect_to=…` — printed in full under
 * the button, so the one address a member was asked to trust named a company they had never heard of and carried a live
 * token. Every link we email is now on our own site: the token goes to `/auth/verify`, which exchanges it for a session
 * in the browser and sends the member on to the page that finishes the job.
 *
 * The sign-up confirmation joined them (founder, 2026-12-05): the provider's hosted template was the last member-facing
 * mail naming its own address, so account creation mints its link here too and we send it ourselves.
 *
 * Keep this the only place an auth link is built: the provider's own action link is its URL, on its own domain, and it
 * must never appear in an email.
 */

/** The four emails we mint ourselves: a reset, a staff invite, a new account's confirmation, and an email change. */
export type AuthLinkKind = "recovery" | "invite" | "signup" | "email_change";

/**
 * The address an auth email links to: our own `/auth/verify`, carrying the one-time token. A confirmation also carries
 * where it should land once the address is confirmed (`next`), so a plan picked at sign-up still resumes on another
 * device; it is a same-site path or it is dropped.
 */
export function authLink(tokenHash: string, kind: AuthLinkKind, next?: string): string {
  const token = encodeURIComponent(tokenHash);
  const base = `${SITE_URL}/auth/verify?token_hash=${token}&type=${kind}`;
  if (kind !== "signup") return base;
  return `${base}&next=${encodeURIComponent(safeRedirectPath(next, "/workspace"))}`;
}

/**
 * The provider's answer when someone tries to sign in before confirming their address (founder, 2026-12-07). It is not a
 * wrong password and not a lost account, so the sign-in pages give it its own words and a way to send the link again
 * instead of printing "Email not confirmed" at them.
 */
export function emailNeedsConfirmation(message?: string | null): boolean {
  return /email not confirmed/i.test(message ?? "");
}

/** What an answer from the token exchange means for the page that asked. */
export type VerifyVerdict = "open" | "half" | "expired";

/**
 * Reads the auth provider's answer to one of our links (founder, 2026-12-05). A change of address confirmed from one
 * side is a success with no session: the provider answers 200 with "proceed to confirm the link sent to the other
 * email", which its client hands back as no error and no session. That is one step of two, not an expired link, so it
 * gets its own verdict instead of the failure copy. Any other link that comes back without a session did not finish its
 * job, so it reads as expired and the member is offered a fresh one.
 */
export function verifyVerdict(
  kind: AuthLinkKind,
  reply: { failed: boolean; hasSession: boolean },
): VerifyVerdict {
  if (reply.failed) return "expired";
  if (reply.hasSession) return "open";
  return kind === "email_change" ? "half" : "expired";
}

/** Where `/auth/verify` sends the member once the token has been exchanged. */
export function authLanding(kind: AuthLinkKind, next?: string): string {
  // A confirmed address opens the page that says the account is ready, and hands over to the workspace from there.
  if (kind === "signup")
    return `/verified?next=${encodeURIComponent(safeRedirectPath(next, "/workspace"))}`;
  // A changed address is a profile change: land where the member started it.
  if (kind === "email_change") return "/profile";
  // The staff invite says what it is for on the same page (founder, 2026-11-05).
  return kind === "invite" ? "/reset-password?invite=1" : "/reset-password";
}
