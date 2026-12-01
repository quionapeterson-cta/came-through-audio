import { describe, expect, it } from "vitest";
import {
  daysUntilEndInEasternTime,
  fiveDayReminderDays,
  hashEmail,
  lastDayState,
  normalizeEmail,
  trialAlreadyReminded,
} from "@/lib/collab-trial.server";

describe("one trial per email", () => {
  it("treats Gmail dots, +tags and case as the same inbox", () => {
    expect(normalizeEmail("Karma.Came+trial@GMail.com")).toBe("karmacame@gmail.com");
    expect(normalizeEmail("karma.came@googlemail.com")).toBe("karmacame@gmail.com");
    expect(hashEmail("K.a.r.m.a.came@gmail.com")).toBe(hashEmail("karmacame+2@gmail.com"));
  });
  it("keeps dots outside Gmail, where they can be different inboxes", () => {
    expect(normalizeEmail("ann.lee+x@label.com")).toBe("ann.lee@label.com");
    expect(hashEmail("ann.lee@label.com")).not.toBe(hashEmail("annlee@label.com"));
  });
  it("never stores the address itself", () => {
    expect(hashEmail("ann@label.com")).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("the last-day trial notice", () => {
  // The daily cron fires at 9:00 Eastern, which is 14:00 UTC in December.
  const morning = new Date("2026-12-01T14:00:00Z");

  it("counts the Eastern day, so a trial ending tonight is today's", () => {
    // 22:30 Eastern on December 1, already December 2 in UTC.
    expect(daysUntilEndInEasternTime("2026-12-02T03:30:00Z", morning)).toBe(0);
  });

  it("leaves tomorrow and the five-day mark to the other notice", () => {
    expect(daysUntilEndInEasternTime("2026-12-02T14:00:00Z", morning)).toBe(1);
    expect(daysUntilEndInEasternTime("2026-12-06T14:00:00Z", morning)).toBe(5);
  });

  it("catches up the morning after, and no further", () => {
    // Ended 22:30 Eastern yesterday: one missed run is recovered with the "has ended" wording.
    expect(lastDayState("2026-12-01T03:30:00Z", morning)).toBe("ended");
    // Ended two days ago: an email this late is not a last-day notice.
    expect(lastDayState("2026-11-30T03:30:00Z", morning)).toBeNull();
    // Tomorrow still belongs to the five-day notice.
    expect(lastDayState("2026-12-02T14:00:00Z", morning)).toBeNull();
  });

  it("leaves the last day to its own notice, and stops at five days out", () => {
    // One morning, one email: the five-day pass counts Eastern days too, so it never says "ends in 0 days".
    expect(fiveDayReminderDays("2026-12-02T03:30:00Z", morning)).toBeNull();
    expect(fiveDayReminderDays("2026-12-01T03:30:00Z", morning)).toBeNull();
    expect(fiveDayReminderDays("2026-12-02T14:00:00Z", morning)).toBe(1);
    expect(fiveDayReminderDays("2026-12-06T14:00:00Z", morning)).toBe(5);
    expect(fiveDayReminderDays("2026-12-07T14:00:00Z", morning)).toBeNull();
  });

  it("does not repeat once either notice is marked", () => {
    expect(trialAlreadyReminded("collab_trial_reminded")).toBe(true);
    expect(trialAlreadyReminded("collab_trial_last_day_reminded")).toBe(true);
    expect(trialAlreadyReminded("collab_trial")).toBe(false);
    expect(trialAlreadyReminded(null)).toBe(false);
  });
});
