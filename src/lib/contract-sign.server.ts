import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { contractSigningPath } from "./contract-sign-link";

/**
 * The private part of a company agreement's signing link. An HMAC of the party id, so it is never stored, can't be
 * guessed, and the same link works for the email, a resend and Copy link.
 */
/**
 * SESSION_SECRET signs the links. A deployment without it still has to answer a signer with words they can act on
 * (founder, 2026-12-14): the read used to stop on a thrown error that reached the page as "Seroval Error", which said
 * nothing about the real trouble.
 */
export const SIGN_LINKS_UNCONFIGURED =
  "Signing links are not switched on for this site yet. Please contact the Came Through Audio team for your agreement.";

/** The signing key, or null when this deployment has none. */
export function signLinkSecret(): string | null {
  const secret = process.env["SESSION_SECRET"];
  return secret && secret.trim() ? secret : null;
}

export function signLinkToken(partyId: string) {
  const secret = signLinkSecret();
  if (!secret) throw new Error(SIGN_LINKS_UNCONFIGURED);
  return createHmac("sha256", secret).update(`contract-sign|${partyId}`).digest("hex").slice(0, 40);
}

export function validSignLinkToken(partyId: string, token: string) {
  const want = Buffer.from(signLinkToken(partyId));
  const got = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * The private signing link. The path and the `t` parameter are the ones the page reads (contract-sign-link.ts); a link
 * built anywhere else by hand is how an email once pointed at a page that did not open.
 */
export const signLink = (origin: string, partyId: string) =>
  `${origin}${contractSigningPath(partyId, signLinkToken(partyId))}`;

export const newSignCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export const hashSignCode = (partyId: string, code: string) =>
  createHash("sha256")
    .update(`${process.env["SESSION_SECRET"] ?? "cta"}|${partyId}|${code}`)
    .digest("hex");

/** "j•••@example.com", so the page can say where the code went without showing the whole address. */
export const maskEmail = (email: string) => email.replace(/^(.)[^@]*/, "$1•••");
