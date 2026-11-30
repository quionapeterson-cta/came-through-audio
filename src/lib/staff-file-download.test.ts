import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleStaffFileDownload, serveStaffFile } from "./staff-file-download.server";

const userId = "11111111-1111-4111-8111-111111111111";
const fileId = "22222222-2222-4222-8222-222222222222";

type Row = Record<string, unknown>;
type Result = { data: unknown; error: unknown };

function query(result: Result) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    maybeSingle: vi.fn(async () => ({
      data: Array.isArray(result.data) ? (result.data[0] ?? null) : result.data,
      error: result.error,
    })),
    then: (resolve: (value: Result) => unknown) => Promise.resolve(result).then(resolve),
  };
  return builder;
}

function makeCaller(roles: Row[], rpc: Record<string, unknown> = {}) {
  const from = vi.fn((table: string) =>
    query({ data: table === "user_roles" ? roles : [], error: null }),
  );
  const download = vi.fn(async () => ({ data: new Blob(["pdf"]), error: null }));
  const caller = {
    userId,
    supabase: {
      from,
      rpc: vi.fn(async (name: string) => ({ data: rpc[name] ?? false, error: null })),
      storage: { from: () => ({ download }) },
    },
  };
  return {
    caller: caller as unknown as Parameters<typeof serveStaffFile>[1],
    raw: caller,
    from,
    download,
  };
}

function makeAdmin(rows: Record<string, unknown>) {
  const from = vi.fn((table: string) => query({ data: rows[table] ?? [], error: null }));
  const download = vi.fn(async () => ({ data: new Blob(["art"]), error: null }));
  const admin = {
    from,
    storage: { from: () => ({ download }) },
  };
  return { admin: admin as never, from, download };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("permission-checked private staff files", () => {
  it("refuses a removed staff member before reading a Saved PDF", async () => {
    const { caller, download } = makeCaller([]);
    const { admin, download: adminDownload } = makeAdmin({});
    const response = await serveStaffFile({ kind: "saved-pdf", id: fileId }, caller, admin);
    expect(response.status).toBe(403);
    expect(download).not.toHaveBeenCalled();
    expect(adminDownload).not.toHaveBeenCalled();
  });

  it("lets current staff download a Saved PDF through their own database session", async () => {
    const { caller, raw, download } = makeCaller([{ role: "super_admin", departments: [] }]);
    raw.supabase.from.mockImplementation((table: string) =>
      query({
        data:
          table === "user_roles"
            ? [{ role: "super_admin", departments: [] }]
            : { name: "Agreement.pdf", storage_path: "folder/agreement.pdf" },
        error: null,
      }),
    );
    const { admin } = makeAdmin({});
    const response = await serveStaffFile({ kind: "saved-pdf", id: fileId }, caller, admin);
    expect(response.status).toBe(200);
    expect(download).toHaveBeenCalledWith("folder/agreement.pdf");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("refuses inbox bytes after the caller loses mailbox rights", async () => {
    const { caller } = makeCaller([{ role: "employee", departments: ["support"] }]);
    const { admin, from, download } = makeAdmin({});
    const response = await serveStaffFile(
      { kind: "inbox-attachment", id: fileId, storagePath: "inbound/admin/mail/file.pdf" },
      caller,
      admin,
    );
    expect(response.status).toBe(403);
    expect(from).not.toHaveBeenCalledWith("admin_inbox_messages");
    expect(download).not.toHaveBeenCalled();
  });

  it("serves only the attachment key stored on a message in an allowed mailbox", async () => {
    const { caller } = makeCaller([{ role: "super_admin", departments: [] }]);
    const { admin, download } = makeAdmin({
      admin_inbox_messages: {
        thread_id: "thread",
        attachments: [
          { filename: "Agreement.pdf", mimeType: "application/pdf", storagePath: "mail/allowed.pdf" },
        ],
      },
      admin_inbox_threads: { mailbox: "admin" },
    });
    const allowed = await serveStaffFile(
      { kind: "inbox-attachment", id: fileId, storagePath: "mail/allowed.pdf" },
      caller,
      admin,
    );
    expect(allowed.status).toBe(200);
    expect(download).toHaveBeenCalledWith("mail/allowed.pdf");

    download.mockClear();
    const wrongKey = await serveStaffFile(
      { kind: "inbox-attachment", id: fileId, storagePath: "mail/private-other.pdf" },
      caller,
      admin,
    );
    expect(wrongKey.status).toBe(404);
    expect(download).not.toHaveBeenCalled();
  });

  it("refuses badge art after approval access is removed", async () => {
    const { caller } = makeCaller([], { can_manage_badges: true, is_founder: false, has_role: false });
    const { admin, from, download } = makeAdmin({
      founder_access: [{ user_id: "another-founder" }],
      user_roles: [{ role: "employee", departments: ["branding"] }],
    });
    const response = await serveStaffFile(
      { kind: "badge-art", id: fileId, variant: "web" },
      caller,
      admin,
    );
    expect(response.status).toBe(403);
    expect(from).not.toHaveBeenCalledWith("badge_submissions");
    expect(download).not.toHaveBeenCalled();
  });

  it.each([
    { variant: "web" as const, path: "submissions/one/art.webp", name: "art.webp" },
    { variant: "master" as const, path: "submissions/one/art-4k.png", name: "art-4k.png" },
  ])("lets a current approver fetch the $variant artwork by its record", async ({ variant, path, name }) => {
    const { caller } = makeCaller([], { can_manage_badges: true, is_founder: true, has_role: true });
    const { admin, download } = makeAdmin({
      founder_access: [{ user_id: userId }],
      user_roles: [{ role: "super_admin", departments: [] }],
      badge_submissions: {
        art_path: "submissions/one/art.webp",
        art_name: "art.webp",
        art_mime: "image/webp",
        master_path: "submissions/one/art-4k.png",
        master_name: "art-4k.png",
        master_mime: "image/png",
      },
    });
    const response = await serveStaffFile({ kind: "badge-art", id: fileId, variant }, caller, admin);
    expect(response.status).toBe(200);
    expect(download).toHaveBeenCalledWith(path);
    expect(response.headers.get("content-disposition")).toContain(name);
  });

  it("requires a bearer session before reading a request or any private record", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "publishable-test-key");
    const request = new Request("https://app.example/api/staff/file", {
      method: "POST",
      body: JSON.stringify({ kind: "saved-pdf", id: fileId }),
    });
    const response = await handleStaffFileDownload(request);
    expect(response.status).toBe(401);
    vi.unstubAllEnvs();
  });
});
