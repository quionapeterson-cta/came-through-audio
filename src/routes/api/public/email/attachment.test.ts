import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Route } from "./attachment";

/**
 * The attachment receiver (the Email Worker's other door) already told its two refusals apart — `503 Inbound email not
 * configured` when the deployment has no `INBOUND_EMAIL_SECRET`, `401 Unauthorized` when the worker's header is wrong —
 * so nothing here changed. This pins it the way the inbound receiver and the payments webhook are pinned, so a later
 * refactor cannot flatten the pair into one answer.
 */
type Handler = (input: { request: Request }) => Promise<Response>;

function postHandler(): Handler {
  const route = Route as unknown as { options: { server: { handlers: Record<string, Handler> } } };
  return route.options.server.handlers["POST"]!;
}

function post(headers: Record<string, string> = {}, body = "bytes") {
  return postHandler()({
    request: new Request("https://cta.test/api/public/email/attachment", {
      method: "POST",
      body,
      headers,
    }),
  });
}

beforeAll(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterAll(() => {
  delete process.env["INBOUND_EMAIL_SECRET"];
  vi.restoreAllMocks();
});

describe("the attachment receiver's shared secret", () => {
  it("answers 503 when the secret is missing, not the 401 a wrong secret gets", async () => {
    delete process.env["INBOUND_EMAIL_SECRET"];
    const res = await post();
    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Inbound email not configured");
  });

  it("answers 401 once a secret is set and the worker's header is wrong", async () => {
    process.env["INBOUND_EMAIL_SECRET"] = "worker-secret";
    const res = await post({ "x-worker-secret": "not-the-secret" });
    expect(res.status).toBe(401);
    expect(await res.text()).toBe("Unauthorized");
  });
});
