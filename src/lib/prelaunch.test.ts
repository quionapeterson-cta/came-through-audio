import { describe, expect, it } from "vitest";
import { LOCKED_BY_TESTER, testerUnlocked } from "@/lib/prelaunch";

describe("pre-launch unlock", () => {
  it("never accepts a forged browser-storage value as tester approval", () => {
    expect(testerUnlocked("unlocked", false)).toBe(false);
    expect(testerUnlocked("unlocked", false, false)).toBe(false);
  });

  it("accepts only server approval or a verified account session", () => {
    expect(testerUnlocked(null, false, true)).toBe(true);
    expect(testerUnlocked(null, true)).toBe(true);
    expect(testerUnlocked(null, false)).toBe(false);
  });

  it("lets the public view win over a session, so Lock does something", () => {
    expect(testerUnlocked(LOCKED_BY_TESTER, true)).toBe(false);
    expect(testerUnlocked(LOCKED_BY_TESTER, false, true)).toBe(false);
  });
});
