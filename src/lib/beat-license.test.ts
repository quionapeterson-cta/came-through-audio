import { describe, expect, it } from "vitest";
import { beatLicensePath, beatLicenseToken, beatLicenseTokenValid } from "./beat-license";
import { buildBeatLicensePdf } from "./beat-license-pdf";

const facts = {
  orderId: "11111111-1111-1111-1111-111111111111",
  beatTitle: "Night Drive",
  producerName: "Karma Came",
  buyerLegalName: "Qui Ona Peterson",
  buyerPro: "BMI",
  buyerIpi: "00123456789",
  tier: "non_exclusive",
  amountCents: 1499,
  paidAt: "2026-12-08T12:00:00.000Z",
};

describe("a paid beat order's license", () => {
  it("draws a real PDF from the order and the lease terms", async () => {
    const bytes = await buildBeatLicensePdf(facts);
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("mints a download token and refuses a wrong one", async () => {
    const token = await beatLicenseToken(facts.orderId, "secret");
    expect(token).toHaveLength(64);
    expect(await beatLicenseTokenValid(facts.orderId, token, "secret")).toBe(true);
    expect(await beatLicenseTokenValid(facts.orderId, token, "other")).toBe(false);
    expect(await beatLicenseTokenValid("another-order", token, "secret")).toBe(false);
    expect(await beatLicenseTokenValid(facts.orderId, null, "secret")).toBe(false);
    expect(beatLicensePath("o1", "t")).toBe("/api/beat/license/o1?t=t");
  });
});
