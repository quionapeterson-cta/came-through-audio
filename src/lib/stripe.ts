import { loadStripe, type Stripe } from "@stripe/stripe-js";

// Declared locally (duplicated with the server utility) so this client
// module has no cross-tree imports. Structurally identical to the server
// StripeEnv — values pass through server-function inputs without issue.
export type StripeEnv = "sandbox" | "live";

const clientToken = import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"] as string | undefined;

/**
 * The Beat Store's own publishable key, one name per mode (founder, 2026-12-11): `VITE_BEAT_STORE_CLIENT_TOKEN_SANDBOX`
 * for test mode and `VITE_BEAT_STORE_CLIENT_TOKEN` for live. Empty when this build has neither.
 */
const beatStoreLiveToken = import.meta.env["VITE_BEAT_STORE_CLIENT_TOKEN"] as string | undefined;
const beatStoreSandboxToken = import.meta.env["VITE_BEAT_STORE_CLIENT_TOKEN_SANDBOX"] as
  | string
  | undefined;

export function getBeatStoreClientToken(): string | undefined {
  const token =
    paymentsEnvironment() === "live" ? beatStoreLiveToken : beatStoreSandboxToken;
  return token?.trim() || undefined;
}

// Derive environment from the token PREFIX, not its mere presence.
// Missing/unknown → throw; never silently route to 'live'.
function paymentsEnvironment(): StripeEnv {
  if (clientToken?.startsWith("pk_test_")) return "sandbox";
  if (clientToken?.startsWith("pk_live_")) return "live";
  throw new Error(
    "Stripe payments are not configured for this build. " +
      "Checkout stays unavailable until go-live is complete.",
  );
}

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!stripePromise) {
    paymentsEnvironment();
    stripePromise = loadStripe(clientToken as string);
  }
  return stripePromise;
}

export function getStripeEnvironment(): StripeEnv {
  return paymentsEnvironment();
}
