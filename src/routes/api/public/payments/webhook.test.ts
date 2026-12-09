import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHmac, webcrypto } from "node:crypto";
import { Route } from "./webhook";

/**
 * The route is imported for real, so the signature gate below runs on real HMAC — no stub stands in for
 * `verifyWebhook`. Nothing is mocked at all: the test environment has no Supabase URL, so a handler that tried to
 * write a row would throw and answer `500`. A `200` is therefore proof the event was read and deliberately recorded
 * nothing.
 */
const SANDBOX = "whsec_test_sandbox";
const LIVE = "whsec_test_live";
const BEAT_STORE = "whsec_test_beat_store";

type Handler = (input: { request: Request }) => Promise<Response>;

function postHandler(): Handler {
  const route = Route as unknown as { options: { server: { handlers: Record<string, Handler> } } };
  const handler = route.options.server.handlers["POST"];
  if (!handler) throw new Error("Webhook POST handler is missing");
  return handler;
}

function sign(body: string, secret: string, at = Math.floor(Date.now() / 1000)): string {
  const v1 = createHmac("sha256", secret).update(`${at}.${body}`).digest("hex");
  return `t=${at},v1=${v1}`;
}

/** A POST to one endpoint. `?env=` decides which signing secret the route must use. */
function post(body: string, signature?: string, env: "sandbox" | "live" = "sandbox") {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signature) headers["stripe-signature"] = signature;
  return postHandler()({
    request: new Request(`https://cta.test/api/public/payments/webhook?env=${env}`, {
      method: "POST",
      body,
      headers,
    }),
  });
}

/** A one-time checkout whose bank debit hasn't cleared yet, in the shape Stripe delivers it. */
const delayedPayment = (type: string, paymentStatus = "unpaid") =>
  JSON.stringify({
    id: "evt_1",
    type,
    data: {
      object: {
        id: "cs_1",
        mode: "payment",
        payment_status: paymentStatus,
        metadata: { userId: "u1", kind: "ai", priceIds: "ai_protection_single" },
      },
    },
  });

beforeAll(() => {
  process.env["PAYMENTS_SANDBOX_WEBHOOK_SECRET"] = SANDBOX;
  process.env["PAYMENTS_LIVE_WEBHOOK_SECRET"] = LIVE;
  vi.stubEnv("BEAT_STORE_LIVE_WEBHOOK_SECRET", BEAT_STORE);
  vi.stubEnv("BEAT_STORE_SANDBOX_WEBHOOK_SECRET", `${BEAT_STORE}_sandbox`);
  // jsdom's crypto has no subtle: the gate's HMAC needs the real one.
  if (!globalThis.crypto?.subtle)
    Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterAll(() => {
  delete process.env["PAYMENTS_SANDBOX_WEBHOOK_SECRET"];
  delete process.env["PAYMENTS_LIVE_WEBHOOK_SECRET"];
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the webhook's signature gate", () => {
  it("accepts a sample event from the Beat Store account without changing main-account verification", async () => {
    const body = delayedPayment("checkout.session.completed");
    for (const secret of [BEAT_STORE, LIVE]) {
      const response = await post(body, sign(body, secret), "live");
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ received: true });
    }
  });

  it("accepts Beat Store events when only its live secret is configured", async () => {
    delete process.env["PAYMENTS_LIVE_WEBHOOK_SECRET"];
    try {
      const body = delayedPayment("checkout.session.completed");
      expect((await post(body, sign(body, BEAT_STORE), "live")).status).toBe(200);
    } finally {
      process.env["PAYMENTS_LIVE_WEBHOOK_SECRET"] = LIVE;
    }
  });

  it("accepts the Beat Store's sandbox account on sandbox, so a test beat sale is recorded", async () => {
    const body = delayedPayment("checkout.session.completed");
    expect((await post(body, sign(body, `${BEAT_STORE}_sandbox`))).status).toBe(200);
  });

  it("never accepts a Beat Store live signature on sandbox", async () => {
    const body = delayedPayment("checkout.session.completed");
    expect((await post(body, sign(body, BEAT_STORE))).status).toBe(400);
  });

  it("refuses a forged or altered Beat Store event", async () => {
    const body = delayedPayment("checkout.session.completed");
    expect((await post(body, sign(body, "whsec_unknown"), "live")).status).toBe(400);
    expect((await post(body.replace('"ai"', '"ep"'), sign(body, BEAT_STORE), "live")).status).toBe(400);
  });

  it("accepts a valid rotated signature after an invalid v1 value", async () => {
    const body = delayedPayment("checkout.session.completed");
    expect((await post(body, `${sign(body, BEAT_STORE)},v1=invalid`, "live")).status).toBe(200);
  });

  it("refuses stale or nonnumeric timestamps for Beat Store events", async () => {
    const body = delayedPayment("checkout.session.completed");
    expect((await post(body, sign(body, BEAT_STORE, Math.floor(Date.now() / 1000) - 600), "live")).status).toBe(400);
    const v1 = createHmac("sha256", BEAT_STORE).update(`NaN.${body}`).digest("hex");
    expect((await post(body, `t=NaN,v1=${v1}`, "live")).status).toBe(400);
  });

  it("refuses an event that carries no signature", async () => {
    expect((await post(delayedPayment("checkout.session.completed"))).status).toBe(400);
  });

  it("refuses a body that changed after it was signed", async () => {
    const body = delayedPayment("checkout.session.completed");
    const signature = sign(body, SANDBOX);
    expect((await post(body.replace('"ai"', '"ep"'), signature)).status).toBe(400);
  });

  it("refuses a signature older than the five-minute tolerance", async () => {
    const body = delayedPayment("checkout.session.completed");
    const stale = Math.floor(Date.now() / 1000) - 600;
    expect((await post(body, sign(body, SANDBOX, stale))).status).toBe(400);
  });

  it("refuses a sandbox signature on the live endpoint", async () => {
    const body = delayedPayment("checkout.session.completed");
    // Each endpoint reads its own secret, so a signed event can't be replayed on the other environment.
    expect((await post(body, sign(body, SANDBOX), "live")).status).toBe(400);
    expect((await post(body, sign(body, LIVE), "live")).status).toBe(200);
  });
});

describe("an endpoint with no signing secret", () => {
  it("answers 500, not the 400 a bad signature gets", async () => {
    const body = delayedPayment("checkout.session.completed");
    const saved = LIVE;
    delete process.env["PAYMENTS_LIVE_WEBHOOK_SECRET"];
    delete process.env["BEAT_STORE_LIVE_WEBHOOK_SECRET"];
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      // With or without a signature: the fault is ours, so the answer can't depend on what the caller sent. This is the
      // difference the 2026-12-03 change buys — previously both of these were the same 400 as a forged event.
      const unsigned = await post(body, undefined, "live");
      expect(unsigned.status).toBe(500);
      expect(await unsigned.text()).toBe("Webhook signing secret is not configured");
      expect((await post(body, sign(body, saved), "live")).status).toBe(500);

      // The log names the variable a deployment has to set; the response deliberately does not.
      expect(logged.mock.calls.flat().join(" ")).toContain("PAYMENTS_LIVE_WEBHOOK_SECRET");

      // The other endpoint is untouched: its own secret still judges signatures exactly as before.
      expect((await post(body, sign(body, SANDBOX))).status).toBe(200);
      expect((await post(body, undefined)).status).toBe(400);
    } finally {
      process.env["PAYMENTS_LIVE_WEBHOOK_SECRET"] = saved;
      process.env["BEAT_STORE_LIVE_WEBHOOK_SECRET"] = BEAT_STORE;
      logged.mockRestore();
    }
  });
});

describe("a delayed payment method", () => {
  it("accepts both events the endpoint is subscribed to for it", async () => {
    for (const type of ["checkout.session.completed", "checkout.session.async_payment_succeeded"]) {
      const body = delayedPayment(type);
      const res = await post(body, sign(body, SANDBOX));
      expect(res.status, type).toBe(200);
      expect(await res.json()).toEqual({ received: true });
    }
  });

  it("records nothing while the money hasn't cleared", async () => {
    // Both events arrive unpaid first. A row written here would unlock a purchase nobody has paid for, so a 200 with
    // no database reachable is the assertion: any write would have thrown and answered 500.
    for (const type of ["checkout.session.completed", "checkout.session.async_payment_succeeded"]) {
      const body = delayedPayment(type, "unpaid");
      expect((await post(body, sign(body, SANDBOX))).status, type).toBe(200);
    }
  });

  it("ignores an event the endpoint isn't subscribed to", async () => {
    const body = JSON.stringify({
      id: "evt_2",
      type: "payment_intent.created",
      data: { object: {} },
    });
    const res = await post(body, sign(body, SANDBOX));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
  });
});
