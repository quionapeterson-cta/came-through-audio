import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Route as CatalogLapses } from "./catalog-lapses";
import { Route as RegistrationReminders } from "./registration-reminders";
import { Route as TaskReminders } from "./task-reminders";
import { Route as TrialReminders } from "./trial-reminders";

/**
 * Every cron endpoint shares one guard (`cronRefusal`), and this file proves each route is actually wired to it: a
 * deployment with no `CRON_SECRET` must answer `503 Cron not configured`, so the fault is visible in cron-job.org's
 * history instead of looking like a bad token for ever, and a wrong bearer keeps its `401`. Only the refusals are
 * exercised — the happy path would run the real jobs.
 */
type Handler = (input: { request: Request }) => Promise<Response>;

const ROUTES: [string, unknown][] = [
  ["trial-reminders", TrialReminders],
  ["catalog-lapses", CatalogLapses],
  ["registration-reminders", RegistrationReminders],
  ["task-reminders", TaskReminders],
];

function postHandler(route: unknown): Handler {
  const shaped = route as { options: { server: { handlers: Record<string, Handler> } } };
  return shaped.options.server.handlers["POST"]!;
}

function post(name: string, authorization?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (authorization) headers["authorization"] = authorization;
  return postHandler(ROUTES.find(([key]) => key === name)![1])({
    request: new Request(`https://cta.test/api/public/cron/${name}`, {
      method: "POST",
      body: "{}",
      headers,
    }),
  });
}

beforeAll(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterAll(() => {
  delete process.env["CRON_SECRET"];
  vi.restoreAllMocks();
});

describe("every cron endpoint's guard", () => {
  it("answers 503 with no CRON_SECRET, not the 401 a wrong token gets", async () => {
    delete process.env["CRON_SECRET"];
    for (const [name] of ROUTES) {
      for (const header of [undefined, "Bearer undefined", "Bearer "]) {
        const res = await post(name, header);
        expect(res.status, `${name} ${header}`).toBe(503);
        expect(await res.text(), name).toBe("Cron not configured");
      }
    }
  });

  it("answers 401 for a wrong bearer once the secret is set", async () => {
    process.env["CRON_SECRET"] = "cron-secret-value";
    for (const [name] of ROUTES) {
      const res = await post(name, "Bearer not-the-secret");
      expect(res.status, name).toBe(401);
      expect(await res.text(), name).toBe("Unauthorized");
    }
  });
});
