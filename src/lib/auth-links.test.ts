import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { authLanding, authLink, emailNeedsConfirmation, verifyVerdict } from "./auth-links";
import { SITE_URL } from "./email-layout";

/** Every file in the app, so the rule is checked against the whole codebase rather than one module. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("signing in before the address is confirmed", () => {
  it("hears the provider's answer as a step, not a bad password", () => {
    expect(emailNeedsConfirmation("Email not confirmed")).toBe(true);
    expect(emailNeedsConfirmation("email not confirmed ")).toBe(true);
    expect(emailNeedsConfirmation("Invalid login credentials")).toBe(false);
    expect(emailNeedsConfirmation("Email rate limit exceeded")).toBe(false);
    expect(emailNeedsConfirmation(undefined)).toBe(false);
  });
});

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

  it("treats an email change confirmed from one side as a step, never an expired link", () => {
    // The provider answers a single secure-email-change confirmation with 200 and no session, so this reply has to
    // keep the change alive instead of offering a fresh link.
    expect(verifyVerdict("email_change", { failed: false, hasSession: false })).toBe("half");
    expect(verifyVerdict("email_change", { failed: false, hasSession: true })).toBe("open");
    // A token that was refused or has expired is still a dead link.
    expect(verifyVerdict("email_change", { failed: true, hasSession: false })).toBe("expired");
    expect(verifyVerdict("email_change", { failed: true, hasSession: true })).toBe("expired");
  });

  it("never calls another link without a session a one-side change", () => {
    // Only a change of address has a half-finished state. A reset, invite or confirmation that hands back no session
    // did not finish its job, and tells the member to ask for a fresh link.
    for (const kind of ["recovery", "invite", "signup"] as const) {
      expect(verifyVerdict(kind, { failed: false, hasSession: false })).toBe("expired");
      expect(verifyVerdict(kind, { failed: false, hasSession: true })).toBe("open");
    }
  });

  it("never changes a sign-in address through the provider's own client", () => {
    // The provider sends its hosted change mail when the address goes through its client — the template we replaced
    // with requestEmailChange. A password change on the same call is ours and stays, so the rule looks for the address
    // in the call rather than the call alone. The word is split so this guard does not match itself.
    const call = ["update", "User"].join("");
    const addressChange = new RegExp(`${call}\\s*\\(\\s*\\{[^}]*\\bemail\\b`, "s");
    const offenders = sourceFiles(join(process.cwd(), "src")).filter((path) =>
      addressChange.test(readFileSync(path, "utf8")),
    );
    expect(offenders.map((p) => p.replace(`${process.cwd()}/`, ""))).toEqual([]);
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
