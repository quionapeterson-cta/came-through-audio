import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BLUEPRINTS } from "./contract-blueprints";
import { FAQS } from "./faq";
import { BLUEPRINT_GUIDES, CHEAT_SHEETS } from "./guides";
import { HELP_DESK_FAQS } from "./help-desk-faqs";
import { SYSTEM_PROMPT } from "./help-desk-worker";
import { LIBRARY_COUNTS } from "./library-counts";
import { PLAN_FEATURES } from "./plans";

const HEADROOM = 3;

describe("library counts", () => {
  it("sits under what ships, and not far under it", () => {
    const pairs: [number, number][] = [
      [LIBRARY_COUNTS.contracts, BLUEPRINTS.length],
      [LIBRARY_COUNTS.blueprints, BLUEPRINT_GUIDES.length],
      [LIBRARY_COUNTS.cheatSheets, CHEAT_SHEETS.length],
    ];
    for (const [claimed, shipped] of pairs) {
      expect(claimed).toBeGreaterThan(0);
      expect(claimed).toBeLessThanOrEqual(shipped);
      // A claim far below the library is stale copy, so the headroom stays small.
      expect(shipped - claimed).toBeLessThanOrEqual(HEADROOM);
    }
  });

  it("is the number the plans chart quotes", () => {
    const plans = JSON.stringify(PLAN_FEATURES);
    expect(plans).toContain(`${LIBRARY_COUNTS.contracts}+ ready-to-sign contracts`);
    expect(plans).toContain(`${LIBRARY_COUNTS.blueprints}+ business blueprints`);
    expect(plans).toContain(`${LIBRARY_COUNTS.cheatSheets}+ home recording cheat sheets`);
  });

  it("is the number the Help Center answer quotes", () => {
    const faqs = FAQS.map((entry) => entry.a).join("\n");
    expect(faqs).toContain(`${LIBRARY_COUNTS.contracts}+ ready-to-fill contracts`);
    expect(faqs).toContain(`${LIBRARY_COUNTS.blueprints}+ business blueprints`);
    expect(faqs).toContain(`${LIBRARY_COUNTS.cheatSheets}+ home recording cheat sheets`);
  });

  it("is the number the Help Desk answers quote", () => {
    const answers = HELP_DESK_FAQS.map((faq) => faq.a).join("\n");
    expect(answers).toContain(`${LIBRARY_COUNTS.contracts}+ contract templates`);
    expect(answers).toContain(`${LIBRARY_COUNTS.contracts}+ templates`);
    expect(answers).toContain(`${LIBRARY_COUNTS.blueprints}+ blueprints`);
    expect(answers).toContain(`${LIBRARY_COUNTS.cheatSheets}+ cheat sheets`);
  });

  it("is the number the system prompt and Stripe description quote", () => {
    expect(SYSTEM_PROMPT).toContain(`${LIBRARY_COUNTS.contracts}+ contract templates`);
    expect(SYSTEM_PROMPT).toContain(`All ${LIBRARY_COUNTS.contracts}+ templates`);
    expect(SYSTEM_PROMPT).toContain(`${LIBRARY_COUNTS.blueprints}+ blueprints`);
    expect(SYSTEM_PROMPT).toContain(`${LIBRARY_COUNTS.cheatSheets}+ cheat sheets`);
    const stripe = readFileSync("STRIPE-PRODUCTS.md", "utf8");
    expect(stripe).toContain(`${LIBRARY_COUNTS.contracts}+ contract templates`);
    expect(stripe).toContain(`${LIBRARY_COUNTS.blueprints}+ blueprints`);
    expect(stripe).toContain(`${LIBRARY_COUNTS.cheatSheets}+ cheat sheets`);
  });
});
