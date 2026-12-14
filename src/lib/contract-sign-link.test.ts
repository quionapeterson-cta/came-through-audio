import { describe, expect, it } from "vitest";
import {
  contractSigningPath,
  isSignTokenShape,
  signLinkProblem,
  signLinkRedirect,
  signLinkToken,
  signStepDetail,
  tokenFromInput,
  withinSignWait,
  SIGN_PAGE_SLOW,
  SIGN_PAGE_WAIT_MS,
} from "./contract-sign-link";

/**
 * A signing link in an email must always open the page that serves it (founder, 2026-12-14): the page is
 * `/contract/<partyId>?t=<token>`, and every shape older or hand-made links use still resolves to it.
 */
const PARTY = "3f1c2b9a-7d4e-4c11-9a02-5b6c7d8e9f10";
const TOKEN = "a".repeat(40);

describe("a signing link resolves to the signing page", () => {
  it("keeps the page's own link as it is", () => {
    expect(signLinkRedirect(`/contract/${PARTY}?t=${TOKEN}`)).toBeNull();
    expect(signLinkRedirect(`/contract/${PARTY}`)).toBeNull();
    expect(contractSigningPath(PARTY, TOKEN)).toBe(`/contract/${PARTY}?t=${TOKEN}`);
  });

  it("moves a link that names the token as token, signerId or id", () => {
    for (const key of ["token", "signerId"])
      expect(signLinkRedirect(`/contract/${PARTY}?${key}=${TOKEN}`)).toBe(
        `/contract/${PARTY}?t=${TOKEN}`,
      );
    // `id` is a party slot, not the token: a 40-character value under it is read as the token only when it is not a
    // party id, so `/contract/<party>?id=<token>` opens the party's page without a token there.
    expect(signLinkRedirect(`/contract/${PARTY}?id=${TOKEN}`)).toBe(`/contract/${PARTY}`);
  });

  it("leaves a split-sheet link on its own page, with or without a token", () => {
    // Live, 2026-12-14: a collaborator who opened a split-sheet invite was sent to a contract page for the row id and
    // read "We couldn't open this contract", so no split sheet could ever be signed from its email.
    expect(signLinkRedirect(`/sign/${PARTY}?t=${TOKEN}`)).toBeNull();
    expect(signLinkRedirect(`/sign/${PARTY}`)).toBeNull();
    expect(signLinkRedirect(`https://camethroughaudio.com/sign/${PARTY}`)).toBeNull();
    expect(signLinkRedirect("/sign/packet/packet-1")).toBeNull();
  });

  it("moves a link that names the party only in the query", () => {
    expect(signLinkRedirect(`/contract/none?id=${PARTY}&t=${TOKEN}`)).toBe(
      `/contract/${PARTY}?t=${TOKEN}`,
    );
  });

  it("never moves its own address again, so a link can't redirect in a loop", () => {
    // Live, 2026-12-14: `/contract/<id>?id=<id>&t=…` redirected to itself until the browser gave up.
    expect(signLinkRedirect(`/contract/${PARTY}?id=${PARTY}&t=${TOKEN}`)).toBe(
      `/contract/${PARTY}?t=${TOKEN}`,
    );
    expect(signLinkRedirect(`/contract/${PARTY}?id=${PARTY}`)).toBe(`/contract/${PARTY}`);
    expect(signLinkRedirect(`/contract/${PARTY}?id=${PARTY}`)).not.toBe(
      `/contract/${PARTY}?id=${PARTY}`,
    );
    // A redirect lands somewhere it leaves alone: what it returns, asked again, answers null.
    for (const href of [
      `/contract/${PARTY}?token=${TOKEN}`,
      `/contract/none?id=${PARTY}&t=${TOKEN}`,
    ]) {
      const moved = signLinkRedirect(href);
      expect(moved).not.toBeNull();
      expect(signLinkRedirect(moved!)).toBeNull();
    }
  });

  it("leaves any other page alone", () => {
    expect(signLinkRedirect("/store")).toBeNull();
    expect(signLinkRedirect("/")).toBeNull();
    expect(signLinkRedirect("/sign")).toBeNull();
  });

  it("reads the token from every name the links use", () => {
    expect(signLinkToken({ t: TOKEN })).toBe(TOKEN);
    expect(signLinkToken({ token: TOKEN })).toBe(TOKEN);
    expect(signLinkToken({ signerId: TOKEN })).toBe(TOKEN);
    expect(signLinkToken({ id: TOKEN })).toBe(TOKEN);
    expect(signLinkToken({})).toBe("");
    expect(signLinkToken(undefined)).toBe("");
  });

  it("takes the token out of a whole link typed into the box", () => {
    expect(tokenFromInput(`https://camethroughaudio.com/contract/${PARTY}?t=${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromInput(` ${TOKEN} `)).toBe(TOKEN);
  });
});

describe("a broken link says so, in words the signer can act on", () => {
  it("names a bad link instead of a validation message", () => {
    expect(signLinkProblem(new Error("too_small"))).toContain("couldn't open this signing link");
    expect(signLinkProblem(new Error(""))).toContain("couldn't open this signing link");
    expect(signLinkProblem(new TypeError("Failed to fetch"))).toContain("couldn't open");
  });

  it("keeps the server's own reason when it has one", () => {
    expect(signLinkProblem(new Error("This agreement is still being reviewed."))).toBe(
      "This agreement is still being reviewed.",
    );
  });

  it("never leaves the page waiting more than ten seconds", async () => {
    // A request that never answers ends on its own, so the spinner always stops (founder, 2026-12-14).
    await expect(withinSignWait(new Promise(() => {}), 20)).rejects.toThrow(SIGN_PAGE_SLOW);
    expect(SIGN_PAGE_WAIT_MS).toBe(10_000);
    // An answer, or a refusal, still arrives as it is, and the wait is cleared.
    await expect(withinSignWait(Promise.resolve("ok"), 20)).resolves.toBe("ok");
    await expect(withinSignWait(Promise.reject(new Error("nope")), 20)).rejects.toThrow("nope");
    // The wait's own words reach the signer: they name the connection, not a bad link.
    expect(signLinkProblem(new Error(SIGN_PAGE_SLOW))).toBe(SIGN_PAGE_SLOW);
  });

  it("names the step that failed in the small line under Try again", () => {
    // The signer never guesses again: the line says the wait ran out, the HTTP status, or a network error (2026-12-14).
    expect(signStepDetail(new Error(SIGN_PAGE_SLOW))).toBe("no answer yet");
    expect(signStepDetail(new Error("HTTP 500: something broke"))).toBe("HTTP 500");
    expect(signStepDetail(new TypeError("Failed to fetch"))).toBe("net error");
    expect(signStepDetail(new Error(""))).toBe("no message");
  });

  it("only lets a 40-character hex token reach the server", () => {
    expect(isSignTokenShape(TOKEN)).toBe(true);
    expect(isSignTokenShape("abc")).toBe(false);
    expect(isSignTokenShape("z".repeat(40))).toBe(false);
  });
});
