import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { authLanding, authLink } from "./auth-links";
import { SITE_URL } from "./email-layout";

/** Every file in the app, so the rule is checked against the whole codebase rather than one module. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("links in member-facing mail", () => {
  it("puts an auth link on our own address, never the provider's", () => {
    const url = authLink("abc123", "recovery");
    expect(url).toBe(`${SITE_URL}/auth/verify?token_hash=abc123&type=recovery`);
    expect(url).not.toMatch(/supabase|redirect_to/i);
    expect(url).not.toContain(["action", "link"].join("_"));
  });

  it("lands a staff invite on the page that says what it is", () => {
    expect(authLanding("invite")).toBe("/reset-password?invite=1");
    expect(authLanding("recovery")).toBe("/reset-password");
  });

  it("confirms a new account on our own address and lands it on /verified", () => {
    const next = "/workspace?tab=health&plan=price_1";
    const url = authLink("abc123", "signup", next);
    expect(url).toBe(
      `${SITE_URL}/auth/verify?token_hash=abc123&type=signup&next=${encodeURIComponent(next)}`,
    );
    expect(url).not.toMatch(/supabase|redirect_to/i);
    expect(authLanding("signup", "/workspace?tab=health")).toBe(
      `/verified?next=${encodeURIComponent("/workspace?tab=health")}`,
    );
    // A path that came from the form can never leave the site.
    expect(authLanding("signup", "https://elsewhere.example/x")).toBe(
      `/verified?next=${encodeURIComponent("/workspace")}`,
    );
  });

  it("confirms a changed address on our own address and lands it on Profile", () => {
    const url = authLink("abc123", "email_change");
    expect(url).toBe(`${SITE_URL}/auth/verify?token_hash=abc123&type=email_change`);
    expect(url).not.toMatch(/supabase|redirect_to/i);
    expect(authLanding("email_change")).toBe("/profile");
  });

  it("sends no account email from the provider's own client", () => {
    // The three calls that make the provider's hosted templates send mail. The words are split so this guard does not
    // match itself.
    const needles = [
      ["supabase.auth", "signUp"].join("."),
      ["supabase.auth", "resend"].join("."),
      ["resetPassword", "ForEmail"].join(""),
    ];
    const offenders = sourceFiles(join(process.cwd(), "src")).flatMap((path) => {
      const text = readFileSync(path, "utf8");
      return needles
        .filter((needle) => text.includes(needle))
        .map((needle) => `${path.replace(`${process.cwd()}/`, "")} → ${needle}`);
    });
    expect(offenders).toEqual([]);
  });

  it("has no provider action link left anywhere in the app", () => {
    // The auth provider's own action link is the URL on its domain that used to be printed in a reset email. The word
    // is spelled here in two pieces so this guard does not match itself.
    const needle = ["action", "link"].join("_");
    const offenders = sourceFiles(join(process.cwd(), "src")).filter((path) =>
      readFileSync(path, "utf8").includes(needle),
    );
    expect(offenders.map((p) => p.replace(`${process.cwd()}/`, ""))).toEqual([]);
  });
});
