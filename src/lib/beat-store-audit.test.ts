import { describe, expect, it } from "vitest";
import { accountProblem, beatStoreSoldPrices } from "./beat-store-audit";
import { auditLivePrices, type StripePriceLike } from "./price-audit";
import { PUBLISHED_AMOUNTS } from "./price-check";
import { soldPrices } from "./price-list";

/** What Stripe returns when all three passes are exactly right. */
function healthy(): StripePriceLike[] {
  return beatStoreSoldPrices().map((row) => ({
    lookup_key: row.lookupKey,
    unit_amount: PUBLISHED_AMOUNTS[row.lookupKey],
    currency: "usd",
    active: true,
    type: row.billing === "one-time" ? "one_time" : "recurring",
    recurring:
      row.billing === "one-time"
        ? null
        : { interval: row.billing === "recurring-monthly" ? "month" : "year" },
  }));
}

const byKey = (rows: StripePriceLike[], key: string) => rows.find((r) => r.lookup_key === key)!;

describe("the Beat Store price check", () => {
  it("reads the three passes as the billing types they are sold as", () => {
    expect(beatStoreSoldPrices().map((r) => [r.lookupKey, r.billing])).toEqual([
      ["beat_store_monthly", "recurring-monthly"],
      ["beat_store_yearly", "recurring-yearly"],
      ["beat_store_lifetime", "one-time"],
    ]);
    expect(beatStoreSoldPrices().map((r) => r.price)).toEqual([
      "$4.99 / month",
      "$39.99 / year",
      "$99.99 one time",
    ]);
  });

  it("passes when every pass exists at the published amount and type", () => {
    const audit = auditLivePrices(healthy(), beatStoreSoldPrices());
    expect(audit.problems).toEqual([]);
    expect(audit.ok).toBe(true);
    expect(audit.rows).toHaveLength(3);
  });

  it("catches a pass that was never created, naming the key and the amount to create", () => {
    const audit = auditLivePrices(
      healthy().filter((p) => p.lookup_key !== "beat_store_lifetime"),
      beatStoreSoldPrices(),
    );
    expect(audit.ok).toBe(false);
    expect(audit.problems[0]).toContain("beat_store_lifetime");
    expect(audit.problems[0]).toContain("$99.99");
  });

  it("catches the monthly pass held as a one-time charge, which would sell one month once", () => {
    const rows = healthy();
    byKey(rows, "beat_store_monthly").type = "one_time";
    byKey(rows, "beat_store_monthly").recurring = null;
    const problem = auditLivePrices(rows, beatStoreSoldPrices()).problems.join(" ");
    expect(problem).toContain("must be a monthly subscription");
  });

  it("catches the lifetime pass held as a subscription, which would bill it again", () => {
    const rows = healthy();
    byKey(rows, "beat_store_lifetime").type = "recurring";
    byKey(rows, "beat_store_lifetime").recurring = { interval: "year" };
    const problem = auditLivePrices(rows, beatStoreSoldPrices()).problems.join(" ");
    expect(problem).toContain("must be a one-time price");
  });

  it("keeps the passes out of the membership price list, because they are read with another key", () => {
    expect(soldPrices().some((row) => row.lookupKey.startsWith("beat_store_"))).toBe(false);
  });
});

describe("the Beat Store account check", () => {
  it("passes when both keys read the same Stripe account", () => {
    expect(
      accountProblem({ beatStoreAccount: "acct_123", membershipAccount: "acct_123" }),
    ).toBeNull();
  });

  it("catches two different accounts, because the webhook could not record the pass", () => {
    const problem = accountProblem({
      beatStoreAccount: "acct_store",
      membershipAccount: "acct_live",
    });
    expect(problem).toContain("acct_store");
    expect(problem).toContain("acct_live");
    expect(problem).toContain("one Stripe account");
  });

  it("says nothing when an account read was refused, rather than claiming a mismatch", () => {
    expect(accountProblem({ beatStoreAccount: null, membershipAccount: "acct_live" })).toBeNull();
    expect(accountProblem({ beatStoreAccount: "acct_store", membershipAccount: null })).toBeNull();
  });
});
