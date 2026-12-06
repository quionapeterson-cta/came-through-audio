import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate: (input: unknown) => unknown = (input) => input;
    const builder = {
      middleware: () => builder,
      inputValidator: (fn: typeof validate) => { validate = fn; return builder; },
      handler: (fn: (args: { data: unknown; context: unknown }) => unknown) =>
        (args: { data?: unknown; context?: unknown } = {}) =>
          fn({ data: validate(args.data), context: args.context }),
    };
    return builder;
  },
}));
const mocks = vi.hoisted(() => ({ adminFrom: vi.fn(), session: vi.fn(), signLink: vi.fn() }));
vi.mock("@tanstack/react-start/server", () => ({ useSession: mocks.session }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.adminFrom } }));
vi.mock("./contract-sign.server", () => ({ signLink: mocks.signLink }));

import { companySignLink } from "./contract-sign.functions";
import { teamPulse, listWins } from "./queue.functions";
import { getTesterAccess, unlockTesterAccess } from "./prelaunch.functions";

type Row = Record<string, unknown>;
function query(rows: Row[] = []) {
  const result = { data: rows, error: null };
  const q = {
    select: vi.fn(() => q), eq: vi.fn(() => q), neq: vi.fn(() => q),
    order: vi.fn(() => q), limit: vi.fn(() => q), in: vi.fn(() => q),
    maybeSingle: vi.fn(async () => ({ data: rows[0] ?? null, error: null })),
    then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  return q;
}
type Context = { userId: string; supabase: { from: ReturnType<typeof vi.fn>; rpc: ReturnType<typeof vi.fn> } };
const userId = "11111111-1111-4111-8111-111111111111";
const partyId = "22222222-2222-4222-8222-222222222222";
const invoke = (fn: unknown, context?: Context, data?: unknown) =>
  (fn as (args: { context?: Context; data?: unknown }) => Promise<unknown>)({
    ...(context ? { context } : {}), ...(data !== undefined ? { data } : {}),
  });
const context = (): Context => ({ userId, supabase: { from: vi.fn(), rpc: vi.fn() } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("company signing-link role", () => {
  it.each([false, null])("refuses a former super admin before looking up the party", async (role) => {
    const ctx = context();
    ctx.supabase.rpc.mockResolvedValue({ data: role, error: null });
    await expect(invoke(companySignLink, ctx, { partyId, origin: "https://camethroughaudio.com" })).rejects.toThrow("super admin");
    expect(ctx.supabase.from).not.toHaveBeenCalled();
    expect(mocks.signLink).not.toHaveBeenCalled();
  });
  it("keeps a current super admin's authorized company link", async () => {
    const ctx = context();
    ctx.supabase.rpc.mockResolvedValue({ data: true, error: null });
    ctx.supabase.from.mockReturnValueOnce(query([{ id: partyId, contract_id: partyId }]))
      .mockReturnValueOnce(query([{ is_company: true }]));
    mocks.signLink.mockReturnValue("approved-link");
    expect(await invoke(companySignLink, ctx, { partyId, origin: "https://camethroughaudio.com" })).toEqual({ link: "approved-link" });
    expect(ctx.supabase.rpc).toHaveBeenCalledWith("has_role", { _user_id: userId, _role: "super_admin" });
  });
});

describe("tester approval", () => {
  it("does not approve a passkey when the server secret is absent", async () => {
    vi.stubEnv("PRELAUNCH_TESTER_PASSKEY", "");
    expect(await invoke(unlockTesterAccess, undefined, { passkey: "fixture" })).toEqual({ ok: false });
    expect(mocks.session).not.toHaveBeenCalled();
  });
  it("uses the secure server session for successful approval", async () => {
    vi.stubEnv("PRELAUNCH_TESTER_PASSKEY", "test-fixture-only");
    vi.stubEnv("SESSION_SECRET", "test-session-fixture-only");
    const update = vi.fn();
    mocks.session.mockResolvedValue({ data: { unlocked: true }, update });
    expect(await invoke(unlockTesterAccess, undefined, { passkey: "wrong" })).toEqual({ ok: false });
    expect(update).not.toHaveBeenCalled();
    expect(await invoke(unlockTesterAccess, undefined, { passkey: "test-fixture-only" })).toEqual({ ok: true });
    expect(update).toHaveBeenCalledWith({ unlocked: true });
    expect(await invoke(getTesterAccess)).toEqual({ unlocked: true });
    expect(mocks.session).toHaveBeenCalledWith(expect.objectContaining({ cookie: { httpOnly: true, secure: true, sameSite: "lax", path: "/" } }));
  });
});

describe("team-wide counts with private details", () => {
  it("shares cross-department counts without reading other teams' private task details", async () => {
    const ctx = context();
    const details = query([{ id: "own", title: "Own department task", department: "support", status: "in_progress", owner_id: userId, due_at: null, completed_at: null }]);
    ctx.supabase.from.mockImplementation((table: string) => table === "user_roles" ? query([{ role: "employee", departments: ["support"] }]) : details);
    const counts = query([
      { department: "marketing", status: "in_progress", owner_id: "teammate", completed_at: null },
      { department: "support", status: "in_progress", owner_id: "founder", completed_at: null },
    ]);
    mocks.adminFrom.mockImplementation((table: string) => table === "department_tasks" ? counts : table === "user_roles" ? query([{ user_id: "founder" }]) : query());
    const result = await invoke(teamPulse, ctx) as { departments: { department: string; inProgress: number }[]; inProgress: { id: string }[] };
    expect(result.departments).toEqual([{ department: "marketing", inProgress: 1, planned: 0, doneThisWeek: 0 }]);
    expect(result.inProgress.map((row) => row.id)).toEqual(["own"]);
    expect(counts.select).toHaveBeenCalledWith("department, status, completed_at, owner_id");
    expect(counts.neq).toHaveBeenCalledWith("department", "launch");
    expect(details.select).toHaveBeenCalledWith("id, title, department, status, owner_id, due_at, completed_at");
  });
  it("reads completion notifications as the signed-in staff member so RLS hides super-admin wins", async () => {
    const ctx = context();
    const wins = query([{ id: "win", user_id: "teammate", actor_name: "Teammate", kind: "task", title: "Finished", created_at: "2026-12-06" }]);
    ctx.supabase.from.mockImplementation((table: string) => table === "user_roles" ? query([{ role: "hr_admin", departments: [] }]) : wins);
    const result = await invoke(listWins, ctx) as { userId: string }[];
    expect(result.map((win) => win.userId)).toEqual(["teammate"]);
    expect(mocks.adminFrom).not.toHaveBeenCalled();
  });
});