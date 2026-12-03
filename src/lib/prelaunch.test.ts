import { describe, expect, it } from "vitest";
import {
  LOCKED_BY_TESTER,
  TESTER_PASSKEY,
  UNLOCKED_BY_TESTER,
  passkeyAccepted,
  previewInLink,
  testerUnlocked,
} from "@/lib/prelaunch";

describe("pre-launch unlock", () => {
  it("accepts only the passkey, trimmed", () => {
    // The code itself, not a copy of it: changing the passkey must not leave this test asserting the old one.
    expect(passkeyAccepted(` ${TESTER_PASSKEY} `)).toBe(true);
    expect(passkeyAccepted(TESTER_PASSKEY.toLowerCase())).toBe(false);
    expect(passkeyAccepted("")).toBe(false);
  });

  it("unlocks a tester link and a signed-in member", () => {
    expect(testerUnlocked(UNLOCKED_BY_TESTER, false)).toBe(true);
    expect(testerUnlocked(null, true)).toBe(true);
    expect(testerUnlocked(null, false)).toBe(false);
  });

  it("lets the public view win over a session, so Lock does something", () => {
    expect(testerUnlocked(LOCKED_BY_TESTER, true)).toBe(false);
  });

  it("reads the tester link, and ignores anything else", () => {
    expect(previewInLink("?preview=true")).toBe(true);
    expect(previewInLink("?next=/workspace&preview=true")).toBe(true);
    expect(previewInLink("?preview=false")).toBe(false);
    expect(previewInLink("?preview=yes")).toBe(false);
    expect(previewInLink("")).toBe(false);
  });
});
