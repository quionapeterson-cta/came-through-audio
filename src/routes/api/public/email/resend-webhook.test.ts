import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { Route } from "./resend-webhook";

/**
 * The route is imported for real, so the gate below is the one production runs. A missing `RESEND_WEBHOOK_SECRET` must
 * read as a configuration fault (503), never as a rejected event (401) — the distinction the payments webhook only
 * gained on 2026-12-03. This file pins it, so a later refactor cannot flatten the two answers back into one.
 */
type Handler = (input: { request: Request }) => Promise<Response>;

function postHandler(): Handler {
  const route = Route as unknown as { options: { server: { handlers: Record<string, Handler> } } };
  return route.options.server.handlers["POST"]!;
}

function post(headers: Record<string, string> = {}, body = "{}") {
  return postHandler()({
    request: new Request("https://cta.test/api/public/email/resend-webhook", {
      method: "POST",
      body,
      headers,
    }),
  });
}

/** Well-formed, but signed with another key: what a wrong secret looks like from the route's side. */
const WRONG_SIGNATURE = "v1,bm90LXRoZS1yaWdodC1rZXk=";

beforeAll(() => {
  // jsdom's crypto has no subtle: the gate's HMAC needs the real one.
  if (!globalThis.crypto?.subtle)
    Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterAll(() => {
  delete process.env["RESEND_WEBHOOK_SECRET"];
  vi.restoreAllMocks();
});

describe("the Resend webhook's signing secret", () => {
  it("answers 503 when the secret is missing, not the 401 a bad signature gets", async () => {
    delete process.env["RESEND_WEBHOOK_SECRET"];
    const res = await post();
    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Webhook not configured");
  });

  it("answers 401 once a secret is set and the signature is wrong", async () => {
    process.env["RESEND_WEBHOOK_SECRET"] = "whsec_c2FtZS1rZXk=";
    const res = await post({
      "svix-id": "msg_1",
      "svix-timestamp": String(Math.floor(Date.now() / 1000)),
      "svix-signature": WRONG_SIGNATURE,
    });
    expect(res.status).toBe(401);
    expect(await res.text()).toBe("Invalid webhook signature");
  });
});
