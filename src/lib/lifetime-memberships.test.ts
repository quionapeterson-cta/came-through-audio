import { describe, expect, it } from "vitest";
import {
  LIFETIME_NOTE_MAX,
  lifetimeEmail,
  lifetimeGrantProblem,
  lifetimeTierLabel,
} from "./lifetime-memberships";

describe("lifetime memberships", () => {
  it("normalizes an address the way the account lookup does", () => {
    expect(lifetimeEmail("  Drew@Example.COM ")).toBe("drew@example.com");
  });

  it("refuses a grant with no address, a malformed one, no tier or an over-long note", () => {
    expect(lifetimeGrantProblem({ email: "  ", tier: "plus" })).toMatch(/email/i);
    expect(lifetimeGrantProblem({ email: "drew", tier: "plus" })).toMatch(/email address/i);
    expect(lifetimeGrantProblem({ email: "drew@example.com", tier: "free" })).toMatch(/plan/i);
    expect(
      lifetimeGrantProblem({
        email: "drew@example.com",
        tier: "plus",
        note: "x".repeat(LIFETIME_NOTE_MAX + 1),
      }),
    ).toMatch(/note/i);
  });

  it("accepts the three paid plans and a note at the limit", () => {
    for (const tier of ["plus", "collaborate", "management"])
      expect(lifetimeGrantProblem({ email: "a@b.co", tier })).toBeNull();
    expect(
      lifetimeGrantProblem({
        email: "a@b.co",
        tier: "management",
        note: "x".repeat(LIFETIME_NOTE_MAX),
      }),
    ).toBeNull();
  });

  it("names a plan the list can show", () => {
    expect(lifetimeTierLabel("management")).toBe("Catalog Management");
    expect(lifetimeTierLabel("made-up")).toBe("made-up");
  });
});
