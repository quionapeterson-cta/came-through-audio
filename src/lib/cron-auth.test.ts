import { afterEach, describe, expect, it, vi } from "vitest";
import { cronRefusal } from "./cron-auth";

/**
 * The two refusals are the point: a Worker with no `CRON_SECRET` answers `503` so the dashboard shows a configuration
 * fault, and a caller with the wrong token keeps its `401`. Merging them back into one 401 is the bug this replaced
 * (founder, 2026-12-03), so each assertion here names the status it must keep.
 */
afterEach(() => {
  vi.restoreAllMocks();
});

describe("cronRefusal", () => {
  it("answers 503 when the deployment has no secret at all", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Nothing a caller sends can be right when there is nothing to compare against — including a bearer of the literal
    // word "undefined", which is what an unset variable used to compare as.
    for (const header of [null, "", "Bearer undefined", "Bearer "]) {
      expect(cronRefusal(undefined, header), String(header)).toEqual({
        status: 503,
        body: "Cron not configured",
      });
    }
  });

  it("keeps 401 for a wrong or missing token when a secret is set", () => {
    const secret = "cron-secret-value";
    for (const header of [null, "", "Bearer wrong", `Basic ${secret}`, `Bearer ${secret} `, secret]) {
      expect(cronRefusal(secret, header), String(header)).toEqual({
        status: 401,
        body: "Unauthorized",
      });
    }
  });

  it("lets the right token through", () => {
    expect(cronRefusal("cron-secret-value", "Bearer cron-secret-value")).toBeNull();
  });
});
