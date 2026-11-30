import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Every access grant lands in public.user_tier. Staff roles and staff-plan grants are the member's own access, not the
 * paused plan's, so they must keep working while a plan is paused; a paid plan, founding upgrade or seat must not.
 * This reads the migration chain in order and keeps the last definition, so a later migration that drops a grant branch
 * or reorders the pause ahead of staff fails here.
 */
const MIGRATION_DIR = "supabase/migrations";
const migrations = readdirSync(MIGRATION_DIR)
  .filter((file) => /^\d{14}_.*\.sql$/.test(file))
  .sort()
  .map((file) => readFileSync(join(MIGRATION_DIR, file), "utf8").replace(/--.*$/gm, ""));

const oneLine = (sql: string) => sql.replace(/\s+/g, " ").trim();

/** The newest function body for public.<name>, wherever a later migration replaced it. */
function latestFunction(name: string): string | null {
  let current: string | null = null;
  const create = new RegExp(`CREATE (?:OR REPLACE )?FUNCTION public\\.${name}\\b`, "i");
  for (const sql of migrations) {
    const start = sql.search(create);
    if (start !== -1) {
      const tail = sql.slice(start);
      const opener = /\bAS\s+(\$[A-Za-z_]*\$)/i.exec(tail);
      const delimiter = opener?.[1];
      const close =
        opener && delimiter ? tail.indexOf(delimiter, opener.index + opener[0].length) : -1;
      current =
        close === -1 || !delimiter ? null : oneLine(tail.slice(0, close + delimiter.length + 1));
    }
    if (new RegExp(`DROP FUNCTION (?:IF EXISTS )?public\\.${name}\\b`, "i").test(sql))
      current = null;
  }
  return current;
}

/**
 * The newest full definition of a public name, skipping the guard wrapper installed on 2026-11-30: that migration
 * rebuilds the function inside a DO block, so the branch it hands to the private `_raw` helper is unreadable here and
 * the rules under test are the last body written out in a migration. The wrapper's own guard is pinned in its own test.
 */
function latestUnguarded(name: string, rawName: string): string | null {
  let current: string | null = null;
  const create = new RegExp(`CREATE (?:OR REPLACE )?FUNCTION public\\.${name}\\b`, "i");
  for (const sql of migrations) {
    const start = sql.search(create);
    if (start !== -1) {
      const tail = sql.slice(start);
      const opener = /\bAS\s+(\$[A-Za-z_]*\$)/i.exec(tail);
      const delimiter = opener?.[1];
      const close =
        opener && delimiter ? tail.indexOf(delimiter, opener.index + opener[0].length) : -1;
      const definition =
        close === -1 || !delimiter ? null : oneLine(tail.slice(0, close + delimiter.length + 1));
      const guarded =
        !!definition &&
        definition.includes("public._may_probe") &&
        definition.includes(`public.${rawName}`);
      if (!guarded) current = definition;
    }
    if (new RegExp(`DROP FUNCTION (?:IF EXISTS )?public\\.${name}\\b`, "i").test(sql))
      current = null;
  }
  return current;
}

/** Index order matters: a grant that is evaluated after the pause branch never gets its tier. */
const order = (sql: string, ...needles: string[]) => needles.map((needle) => sql.indexOf(needle));

describe("tier grants", () => {
  const userTier = latestUnguarded("user_tier", "_user_tier_raw");
  const staffPlanActive = latestUnguarded("staff_plan_active", "_staff_plan_active_raw");
  const isPaused = latestFunction("is_paused");

  it("keeps the staff role and the staff-plan grant as management", () => {
    expect(userTier, "user_tier is missing").not.toBeNull();
    expect(userTier).toContain("WHEN public.has_role(_uid, 'super_admin') THEN 'management'");
    // An HR Admin holds a staff role too, so user_tier must never show that seat as Free (founder, 2026-11-23).
    expect(userTier).toContain(
      "WHEN public.is_staff(_uid) OR public.in_department(_uid, 'hr') THEN 'management'",
    );
    expect(userTier).toContain("WHEN public.staff_plan_active(_uid) THEN 'management'");
  });

  it("checks every staff grant before the pause can return Free", () => {
    const [superAdmin = -1, staff = -1, staffPlan = -1, paused = -1] = order(
      userTier!,
      "public.has_role(_uid, 'super_admin')",
      "public.is_staff(_uid)",
      "public.staff_plan_active(_uid)",
      "public.is_paused(_uid)",
    );
    expect(superAdmin).toBeGreaterThan(-1);
    expect(staff).toBeGreaterThan(superAdmin);
    expect(staffPlan).toBeGreaterThan(staff);
    expect(paused, "the pause branch runs before a staff grant").toBeGreaterThan(staffPlan);
  });

  it("still makes a paused account Free, seat and paid plan included", () => {
    expect(userTier).toContain("WHEN public.is_paused(_uid) THEN 'free'");
    // The paid and seat ranks are only used after the pause branch.
    const trees = userTier!.indexOf("SELECT CASE");
    const paused = userTier!.indexOf("WHEN public.is_paused(_uid) THEN 'free'");
    const combined = userTier!.indexOf(
      "greatest((SELECT paid_rank FROM tiers), (SELECT seat_rank FROM tiers))",
    );
    expect(trees).toBeGreaterThan(-1);
    expect(combined).toBeGreaterThan(paused);
  });

  it("keeps the founding upgrade tied to the paid tier in the active environment", () => {
    expect(userTier).toContain("SELECT f.granted_tier FROM founding_upgrades f");
    expect(userTier).toContain("f.ended_at IS NULL");
    expect(userTier).toContain("f.paid_tier = public.paid_tier(_uid)");
    expect(userTier).toContain(
      "(NOT EXISTS (SELECT 1 FROM env) OR f.environment = (SELECT e FROM env))",
    );
  });

  it("counts a live staff-plan grant only inside its approved window", () => {
    expect(staffPlanActive, "staff_plan_active is missing").not.toBeNull();
    for (const rule of [
      "g.status = 'active'",
      "g.ended_at is null",
      "g.starts_at is not null",
      "g.ends_at is not null",
      "g.starts_at <= now()",
      "g.ends_at > now()",
    ]) {
      expect(staffPlanActive).toContain(rule);
    }
  });

  it("keeps the public names guarded and the raw helpers private", () => {
    // 20261130131916 renamed the rules into `_raw` helpers and wrapped the public names in `_may_probe`, so a
    // signed-in person can no longer ask about somebody else's account. Both halves matter: the guard is what the
    // database calls, and the raw helpers must stay unreadable to a session.
    expect(latestFunction("user_tier")).toContain(
      "WHEN public._may_probe(_uid) THEN public._user_tier_raw(_uid)",
    );
    expect(latestFunction("staff_plan_active")).toContain(
      "public._may_probe(_uid) AND public._staff_plan_active_raw(_uid)",
    );
    expect(latestFunction("seat_is_live")).toContain(
      "public._may_probe(_owner) OR public._may_probe(_member)",
    );
    const guards = migrations.join("\n");
    expect(guards).toContain(
      "REVOKE EXECUTE ON FUNCTION public._user_tier_raw(uuid), public._staff_plan_active_raw(uuid), public._seat_is_live_raw(uuid,uuid) FROM PUBLIC, anon, authenticated",
    );
    expect(guards).toContain(
      "GRANT EXECUTE ON FUNCTION public._user_tier_raw(uuid), public._staff_plan_active_raw(uuid), public._seat_is_live_raw(uuid,uuid) TO service_role",
    );
  });

  it("treats an open-ended, unended pause as live", () => {
    // The rule itself lives in the private helper: `is_paused` is the guarded public name (20261128120100), so a
    // signed-in person cannot ask whether somebody else's account is paused.
    const pausedRaw = latestFunction("_paused_raw");
    expect(pausedRaw, "_paused_raw is missing").not.toBeNull();
    expect(pausedRaw).toContain("p.kind = 'pause'");
    expect(pausedRaw).toContain("p.ended_at IS NULL");
    expect(pausedRaw).toContain("now() >= p.starts_at");
    expect(pausedRaw).toContain("(p.ends_at IS NULL OR now() < p.ends_at)");
    expect(isPaused, "is_paused is missing").not.toBeNull();
    expect(isPaused).toContain("public._may_probe(_uid) AND public._paused_raw(_uid)");
  });
});
