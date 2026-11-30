import { mayApproveBadgeArt } from "@/lib/badge-protocol";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type BadgeApprover = { claimed: boolean; me: boolean; canApprove: boolean };
export type BadgeApproverContext = { supabase: unknown; userId: string };

/**
 * The one server-side approval rule for badge art. The queue and the private-file endpoint both call this on every
 * request, so removing the founder or Branding-lead role takes effect before another file is returned.
 */
export async function badgeApproverState(
  context: BadgeApproverContext,
  db: typeof supabaseAdmin = supabaseAdmin,
): Promise<BadgeApprover> {
  const client = context.supabase as {
    rpc: (fn: string, args: Record<string, string>) => PromiseLike<{ data: unknown }>;
  };
  const [{ data: claimRows }, { data: mine }, { data: isSuper }] = await Promise.all([
    db.from("founder_access").select("user_id").limit(1),
    client.rpc("is_founder", { _user_id: context.userId }),
    client.rpc("has_role", { _user_id: context.userId, _role: "super_admin" }),
  ]);
  const claimant = ((claimRows ?? []) as { user_id: string }[])[0]?.user_id ?? null;
  const founder = !!mine || claimant === context.userId;
  // One named lead of one department: the Branding lead, never the whole department or another department's lead.
  const { data: roles } = await db
    .from("user_roles")
    .select("role, departments")
    .eq("user_id", context.userId);
  const brandingLead = ((roles ?? []) as { role: string; departments: string[] | null }[]).some(
    (r) => r.role === "department_lead" && (r.departments ?? []).includes("branding"),
  );
  return {
    claimed: !!claimant,
    me: founder,
    canApprove: mayApproveBadgeArt({
      founder,
      brandingLead,
      superAdmin: !!isSuper,
      seatClaimed: !!claimant,
    }),
  };
}
