import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contractSignLinkProblems } from "./contract-sign-email-source";

/**
 * The contract signing email's link must be built by `contractSigningPath` and nowhere else (founder, 2026-12-14). An
 * email that spells `/contract/…` or `?t=` by hand can point at a page that does not open, and a click from the inbox
 * is the only way a signer ever reaches the page.
 */
const emailFile = join(process.cwd(), "src/lib/contracts-email.functions.ts");
const emailSource = readFileSync(emailFile, "utf8");

describe("the contract signing email's link", () => {
  it("builds the signing page only through the shared helper", () => {
    expect(contractSignLinkProblems(emailSource)).toEqual([]);
  });

  it("fails when a link is built by hand instead of the helper", () => {
    const noHelper = "the email never calls contractSigningPath, so its link does not follow the signing page";
    expect(contractSignLinkProblems("const link = `${origin}/contract/${p.id}`;")).toEqual([
      "line 1: builds the signing page path by hand",
      noHelper,
    ]);
    expect(contractSignLinkProblems("const link = origin + '/contract/' + p.id;")).toEqual([
      "line 1: builds the signing page path by hand",
      noHelper,
    ]);
    expect(contractSignLinkProblems("const link = `${origin}/sign/${p.id}?t=${token}`;")).toEqual([
      "line 1: builds the signing page path by hand",
      noHelper,
    ]);
  });

  it("fails when the token parameter is written by hand", () => {
    expect(
      contractSignLinkProblems("const link = `${origin}${contractSigningPath(p.id)}?t=${token}`;"),
    ).toEqual(["line 1: writes the token parameter by hand"]);
  });

  it("fails when the email never calls the helper at all", () => {
    expect(contractSignLinkProblems("const link = someOtherLink(p.id);")).toEqual([
      "the email never calls contractSigningPath, so its link does not follow the signing page",
    ]);
  });

  it("lets a comment name the page without counting as a link", () => {
    expect(
      contractSignLinkProblems("// the page is /contract/<partyId>?t=<token>\nconst link = contractSigningPath(p.id);"),
    ).toEqual([]);
  });
});
