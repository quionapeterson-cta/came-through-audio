import { describe, expect, it } from "vitest";

import { isDeadKeyFailure, staleAuthKeys } from "./client";

/** The `sb-` keys a browser holds, without a browser: same shape as `Storage`, no storage engine needed. */
function fakeStorage(keys: string[]): Pick<Storage, "length" | "key"> {
  return {
    get length() {
      return keys.length;
    },
    key: (index: number) => keys[index] ?? null,
  };
}

describe("stale session recovery", () => {
  it("lists only Supabase's own sb- keys, so a member's cta.* choices are never cleared", () => {
    const storage = fakeStorage([
      "sb-wkdzqbkzcspkkkttwrpf-auth-token",
      "cta.loginEmail",
      "cta.stickerBar",
      "sb-wkdzqbkzcspkkkttwrpf-auth-token-code-verifier",
      "vite-ui-theme",
    ]);
    expect(staleAuthKeys(storage)).toEqual([
      "sb-wkdzqbkzcspkkkttwrpf-auth-token",
      "sb-wkdzqbkzcspkkkttwrpf-auth-token-code-verifier",
    ]);
  });

  it("finds nothing in a blocked or empty storage", () => {
    expect(staleAuthKeys(undefined)).toEqual([]);
    expect(staleAuthKeys(fakeStorage([]))).toEqual([]);
  });

  it("treats a retired key or a dead session as stale", () => {
    expect(isDeadKeyFailure(401, '{"message":"Invalid API key"}')).toBe(true);
    expect(isDeadKeyFailure(401, '{"code":"401","msg":"Unregistered API key"}')).toBe(true);
    expect(isDeadKeyFailure(401, '{"message":"Invalid JWT"}')).toBe(true);
    // The live answer for a stale token: 400, not 401. A real one only stops the reset when this is not matched.
    expect(isDeadKeyFailure(400, '{"code":400,"error_code":"refresh_token_not_found","msg":"Invalid Refresh Token: Refresh Token Not Found"}')).toBe(true);
    expect(isDeadKeyFailure(400, '{"error":"invalid_grant","error_description":"Invalid Refresh Token"}')).toBe(true);
  });

  it("never treats a wrong password as a dead key, or a sign-in typo would reset the session", () => {
    expect(isDeadKeyFailure(400, '{"code":400,"error_code":"invalid_credentials","msg":"Invalid login credentials"}')).toBe(false);
    expect(isDeadKeyFailure(400, "Email not confirmed")).toBe(false);
    expect(isDeadKeyFailure(500, '{"message":"Something broke"}')).toBe(false);
  });
});
