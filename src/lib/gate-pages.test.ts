import { describe, expect, it, vi } from "vitest";

/**
 * A signed-in member was sent to the passcode page every time (2026-12-11): the passcode was the only way into
 * `/workspace`, so the login page, the CTA Studio and the beat store could not be used by the account the studio belongs
 * to. These two paths stay open to a verified account without the passcode; nothing else moves.
 */
vi.mock("@tanstack/react-start/server", () => ({ useSession: vi.fn() }));

import { isAccountPage } from "./gate-pages";

describe("the staging gate lets a signed-in account in", () => {
  it("opens the workspace, a tab, the profile, the studio and the stores", () => {
    for (const path of [
      "/workspace",
      "/profile",
      "/store",
      "/store/cta",
      "/store/karma-came",
      "/beat/august-daze-c226d1",
      "/journal/invite/token",
      "/journal/deal/token",
      "/seat/some-id",
      "/sync",
    ])
      expect(isAccountPage(path)).toBe(true);
  });

  it("leaves the pages only a member walks to behind the passcode", () => {
    for (const path of ["/admin", "/admin/staff", "/sign/row", "/contract/party", "/launch-gift"])
      expect(isAccountPage(path)).toBe(false);
  });

  it("does not mistake a longer name for an open page", () => {
    expect(isAccountPage("/workspace-admin")).toBe(false);
    expect(isAccountPage("/stores")).toBe(false);
  });
});
