import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ALL_BADGES,
  BADGES,
  FOUNDER_BADGES,
  badgeById,
  badgeTab,
  founderBadgeForReport,
  isBadgeImage,
} from "@/lib/badges";
import { evaluateBadges } from "@/lib/badge-rules";

// The founder's own badges (founder, 2026-11-28): super admin only, claimed by reporting what the art says. They are in
// ALL_BADGES so an earned row still draws, but never in BADGES, so no metric, Support grant or switchboard reaches them.
describe("founder badges", () => {
  it("is the four founder-only badges, outside the earnable list", () => {
    expect(FOUNDER_BADGES.map((b) => b.id)).toEqual([
      "karma_came_songwriter",
      "karma_came_lyricist",
      "karma_came_hitmaker",
      "karma_came_founder",
    ]);
    for (const badge of FOUNDER_BADGES) {
      expect(badge.founderOnly).toBe(true);
      expect(BADGES.some((b) => b.id === badge.id)).toBe(false);
      expect(badgeById(badge.id)).toBe(badge);
    }
    // Their ids are part of the whole list, but only once each.
    expect(new Set(ALL_BADGES.map((b) => b.id)).size).toBe(ALL_BADGES.length);
  });

  it("claims one by what the badge actually says", () => {
    expect(founderBadgeForReport("Karma Came Hit!")?.id).toBe("karma_came_hitmaker");
    expect(founderBadgeForReport("PEN GAME CERTIFIED")?.id).toBe("karma_came_songwriter");
    expect(founderBadgeForReport("Wordsmith · Bars That Heal")?.id).toBe("karma_came_lyricist");
    expect(founderBadgeForReport("Built the Blueprint")?.id).toBe("karma_came_founder");
    expect(founderBadgeForReport("Crown Keeper")?.id).toBe("karma_came_founder");
    expect(founderBadgeForReport("Karma Came Songwriter")?.id).toBe("karma_came_songwriter");
    expect(founderBadgeForReport("hooks that stick")).toMatchObject({
      id: "karma_came_hitmaker",
    });
  });

  it("refuses words that don't name one of them", () => {
    expect(founderBadgeForReport("")).toBeUndefined();
    expect(founderBadgeForReport("   ")).toBeUndefined();
    expect(founderBadgeForReport("Karma Came")).toBeUndefined();
    expect(founderBadgeForReport("a gold star")).toBeUndefined();
  });

  it("is never awarded by a metric", () => {
    const earned = evaluateBadges({ founderReports: 99, songs: 99, lyrics: 99 });
    expect(earned.some((s) => s.badge.founderOnly)).toBe(false);
  });

  it("every founder badge has art in the repo at the bucket's own key", () => {
    for (const badge of FOUNDER_BADGES) {
      expect(existsSync(`public${badge.src}`), badge.src).toBe(true);
      expect(badge.src).toContain("CTA FOUNDERS BADGES/Founders Badges Webp/");
    }
  });

  it("files the founder badges on the account shelf without adding a member tab", () => {
    for (const badge of FOUNDER_BADGES) expect(badgeTab(badge)).toBe("account");
  });

  it("recognizes a founder badge saved from the live bucket as badge art, not a photo", () => {
    // With VITE_ART_BASE set the picture is saved as the bucket's absolute address, and must still draw whole.
    expect(isBadgeImage("/icons/serious/founders/karma-came-founder.webp")).toBe(true);
    expect(
      isBadgeImage(
        "https://art.camethroughaudio.com/icons/serious/CTA%20FOUNDERS%20BADGES/Founders%20Badges%20Webp/fix_founder_the_blueprint__karma_came_512x512.webp",
      ),
    ).toBe(true);
    expect(
      isBadgeImage("https://x.supabase.co/storage/v1/object/public/avatars/e82a0a17/profile.jpg"),
    ).toBe(false);
    expect(isBadgeImage("data:image/jpeg;base64,AAAA")).toBe(false);
    expect(isBadgeImage("")).toBe(false);
    expect(isBadgeImage()).toBe(false);
  });
});
