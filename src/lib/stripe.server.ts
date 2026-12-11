import Stripe from "stripe";
const getEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not configured`);
  return value;
};

export type StripeEnv = "sandbox" | "live";

const GATEWAY_STRIPE_BASE = "https://connector-gateway.lovable.dev/stripe";

export function getConnectionApiKey(env: StripeEnv): string {
  return env === "sandbox" ? getEnv("STRIPE_SANDBOX_API_KEY") : getEnv("STRIPE_LIVE_API_KEY");
}

const API_VERSION = "2026-03-25.dahlia";

/**
 * Hosting off Lovable (e.g. Cloudflare): set STRIPE_SANDBOX_SECRET_KEY / STRIPE_LIVE_SECRET_KEY to the account's own
 * secret keys (sk_test_… / sk_live_…) and Stripe is called directly. Without them, calls go through Lovable's gateway.
 */
function directSecretKey(env: StripeEnv): string | undefined {
  return (
    process.env[env === "sandbox" ? "STRIPE_SANDBOX_SECRET_KEY" : "STRIPE_LIVE_SECRET_KEY"] ||
    undefined
  );
}

// Routes api.stripe.com requests through the connector gateway, unless the account's own secret key is set.
// Only api.stripe.com is proxied (not files.stripe.com or connect.stripe.com).
export function createStripeClient(env: StripeEnv): Stripe {
  const direct = directSecretKey(env);
  if (direct)
    return new Stripe(direct, {
      apiVersion: API_VERSION,
      httpClient: Stripe.createFetchHttpClient(),
    });
  const connectionApiKey = getConnectionApiKey(env);
  const lovableApiKey = getEnv("LOVABLE_API_KEY");

  return new Stripe(connectionApiKey, {
    // Pin the wire API version explicitly so request/response shapes (e.g.
    // period fields on subscription items, Checkout Session ui_mode enum)
    // don't silently change if a future SDK bump lands a new default or
    // if the installed `stripe` package resolves to a different major.
    // The surrounding knowledge files assume dahlia semantics.
    apiVersion: API_VERSION,
    httpClient: Stripe.createFetchHttpClient((input, init) => {
      const stripeUrl = input instanceof Request ? input.url : input.toString();
      const gatewayUrl = stripeUrl.replace("https://api.stripe.com", GATEWAY_STRIPE_BASE);
      return fetch(gatewayUrl, {
        ...init,
        headers: {
          ...Object.fromEntries(
            new Headers(
              init?.headers ?? (input instanceof Request ? input.headers : undefined),
            ).entries(),
          ),
          "X-Connection-Api-Key": connectionApiKey,
          "Lovable-API-Key": lovableApiKey,
        },
      });
    }),
  });
}

/**
 * The billing console's own client. Set STRIPE_BILLING_LIVE_SECRET_KEY / STRIPE_BILLING_SANDBOX_SECRET_KEY to a
 * restricted key (Refunds: write; Charges and Subscriptions: read; never Payouts), so a staff refund never needs the
 * account's full key. Falls back to the normal client when those aren't set.
 */
export function createBillingStripeClient(env: StripeEnv): Stripe {
  const own =
    process.env[
      env === "sandbox" ? "STRIPE_BILLING_SANDBOX_SECRET_KEY" : "STRIPE_BILLING_LIVE_SECRET_KEY"
    ];
  if (own)
    return new Stripe(own, { apiVersion: API_VERSION, httpClient: Stripe.createFetchHttpClient() });
  return createStripeClient(env);
}

/**
 * The Beat Store's own secret key for one mode (founder, 2026-12-11). Both keys stay set, so a test run and a live sale
 * each read their own name: sandbox reads `STRIPE_BEAT_STORE_SANDBOX_SECRET_KEY`, live reads
 * `STRIPE_BEAT_STORE_LIVE_SECRET_KEY` and then `STRIPE_BEAT_STORE_SECRET_KEY` (the founder's live name).
 */
export function beatStoreSecretKeyNames(env: StripeEnv): string[] {
  return env === "sandbox"
    ? ["STRIPE_BEAT_STORE_SANDBOX_SECRET_KEY"]
    : ["STRIPE_BEAT_STORE_LIVE_SECRET_KEY", "STRIPE_BEAT_STORE_SECRET_KEY"];
}

/** The Beat Store's own secret key for this mode, or undefined when none is set. */
export function beatStoreSecretKey(env: StripeEnv): string | undefined {
  for (const name of beatStoreSecretKeyNames(env)) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
}

/**
 * The Beat Store's own Stripe client (founder, 2026-12-08). A beat sale is a direct charge on the producer's connected
 * account, so it uses its own key (`beatStoreSecretKey`) and never touches the membership keys
 * (`VITE_PAYMENTS_CLIENT_TOKEN`, `STRIPE_LIVE_SECRET_KEY` are only a fallback for local dev). It calls Stripe directly
 * at api.stripe.com rather than through the connector gateway, because a destination charge is tied to the account.
 */
export function createBeatStoreStripeClient(env: StripeEnv): Stripe {
  const key = beatStoreSecretKey(env) || directSecretKey(env);
  if (!key)
    throw new Error(`${beatStoreSecretKeyNames(env).join(" or ")} is not configured`);
  return new Stripe(key, {
    apiVersion: API_VERSION,
    httpClient: Stripe.createFetchHttpClient(),
  });
}

export function getStripeErrorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const stripeError = error as {
      message?: string;
      type?: string;
      code?: string;
      decline_code?: string;
      param?: string;
      requestId?: string;
      raw?: {
        message?: string;
        type?: string;
        code?: string;
        decline_code?: string;
        param?: string;
        requestId?: string;
      };
    };

    const message = stripeError.raw?.message ?? stripeError.message;
    if (message) {
      const details = [
        stripeError.raw?.type ?? stripeError.type,
        stripeError.raw?.code ?? stripeError.code,
        stripeError.raw?.decline_code ?? stripeError.decline_code,
        stripeError.raw?.param ?? stripeError.param,
        stripeError.raw?.requestId ?? stripeError.requestId,
      ].filter(Boolean);
      return details.length ? `${message} (${details.join(", ")})` : message;
    }
  }

  return "Stripe request failed";
}

/** The variable each endpoint signs with. Named in one place so the fault log and the test agree on it. */
export function webhookSecretName(env: StripeEnv): string {
  return env === "sandbox" ? "PAYMENTS_SANDBOX_WEBHOOK_SECRET" : "PAYMENTS_LIVE_WEBHOOK_SECRET";
}

/**
 * The secrets one endpoint accepts. Both live Stripe accounts deliver to the same endpoint, so live reads the main
 * account's secret and the Beat Store account's (`BEAT_STORE_LIVE_WEBHOOK_SECRET`). The Beat Store takes beat sales in
 * both modes, so its sandbox account signs a sandbox event with `BEAT_STORE_SANDBOX_WEBHOOK_SECRET` (founder,
 * 2026-12-09). A live secret is never accepted on sandbox, so a replayed live event cannot be counted as a test one.
 */
function webhookSecretNames(env: StripeEnv): string[] {
  // The Beat Store's own webhook secret is read for its own mode, like its secret key: the sandbox account signs with
  // `BEAT_STORE_SANDBOX_WEBHOOK_SECRET` and the live one with `BEAT_STORE_LIVE_WEBHOOK_SECRET` (founder, 2026-12-11).
  return env === "live"
    ? [webhookSecretName(env), "BEAT_STORE_LIVE_WEBHOOK_SECRET"]
    : [webhookSecretName(env), "BEAT_STORE_SANDBOX_WEBHOOK_SECRET"];
}

/**
 * A webhook arrived for an environment whose signing secret was never set (founder, 2026-12-03): a deployment fault, not
 * a caller's mistake. It is its own error so the route can answer 500 and say what is wrong, instead of the 400 a bad
 * signature gets — a 400 reads as a rejected event and hides a webhook that can never accept anything.
 */
export class MissingWebhookSecretError extends Error {
  constructor(readonly env: StripeEnv) {
    super(`${webhookSecretNames(env).join(" or ")} is not set, so no ${env} webhook can be verified`);
    this.name = "MissingWebhookSecretError";
  }
}

export async function verifyWebhook(
  req: Request,
  env: StripeEnv,
): Promise<{ type: string; data: { object: unknown } }> {
  // Before the signature is judged: without a secret nothing can verify, and answering "invalid signature" would blame
  // the sender for our own missing configuration. The body is not read first, so an unsigned probe reports the fault too.
  const secrets = webhookSecretNames(env)
    .map((name) => process.env[name])
    .filter((secret): secret is string => Boolean(secret));
  if (secrets.length === 0) throw new MissingWebhookSecretError(env);

  const signature = req.headers.get("stripe-signature");
  const body = await req.text();

  if (!signature || !body) {
    throw new Error("Missing signature or body");
  }

  // Parse signature header — collect all v1 values (multiple during secret rotation)
  let timestamp: string | undefined;
  const v1Signatures: string[] = [];
  for (const part of signature.split(",")) {
    const [key, value] = part.split("=", 2);
    if (key === "t") timestamp = value;
    if (key === "v1" && value) v1Signatures.push(value);
  }

  if (!timestamp || v1Signatures.length === 0) {
    throw new Error("Invalid signature format");
  }

  // Check timestamp freshness (5 minute tolerance)
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) {
    throw new Error("Webhook timestamp too old");
  }

  // Web Crypto verifies HMAC without a timing-sensitive string comparison or Node-only helpers.
  const payload = new TextEncoder().encode(`${timestamp}.${body}`);
  for (const secret of secrets) {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    for (const candidate of v1Signatures) {
      if (!/^[a-f0-9]{64}$/i.test(candidate)) continue;
      const bytes = Uint8Array.from(candidate.match(/.{2}/g) ?? [], (hex) => parseInt(hex, 16));
      if (await crypto.subtle.verify("HMAC", key, bytes, payload)) return JSON.parse(body);
    }
  }
  throw new Error("Invalid webhook signature");
}
