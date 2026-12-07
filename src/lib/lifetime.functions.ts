import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { emailLayout, escapeHtml, SITE_URL } from "./email-layout";
import { mailKey, sendMail } from "./mailer";
import {
  LIFETIME_NOTE_MAX,
  LIFETIME_TIERS,
  lifetimeEmail,
  lifetimeGrantProblem,
  lifetimeTierLabel,
} from "./lifetime-memberships";

/**
 * Lifetime memberships (founder, 2026-12-07): a super admin gives someone a plan with no price, no renewal and no end
 * date. The grant is its own row in `lifetime_memberships`, which `public.paid_tier` reads as access, so nothing in
 * billing ever renews, refunds or cancels it. Revoking keeps the row and stamps `revoked_at`, so the record of who gave
 * what, when and why stays readable.
 *
 * Never a browser decision: the server checks `has_role(…, 'super_admin')` on every call, and the table has no policy
 * for a signed-in member.
 */
type Ctx = {
  supabase: {
    rpc: (
      fn: "has_role",
      args: { _user_id: string; _role: "super_admin" },
    ) => PromiseLike<{ data: unknown }>;
  };
  userId: string;
  claims?: { email?: string };
};

async function superAdminDb(context: Ctx) {
  const { data: isSuper } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (!isSuper) throw new Error("Only a super admin can give a lifetime membership.");
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

export type LifetimeMembershipRow = {
  id: string;
  email: string;
  tier: string;
  note: string | null;
  grantedAt: string;
  grantedByEmail: string | null;
  revokedAt: string | null;
};

type GrantRecord = {
  id: string;
  email: string;
  tier: string;
  note: string | null;
  granted_at: string;
  granted_by_email: string | null;
  revoked_at: string | null;
};

export const listLifetimeMemberships = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LifetimeMembershipRow[]> => {
    const db = await superAdminDb(context as Ctx);
    const { data, error } = await db
      .from("lifetime_memberships" as never)
      .select("id, email, tier, note, granted_at, granted_by_email, revoked_at")
      .order("granted_at", { ascending: false })
      .limit(200);
    if (error)
      throw new Error("Couldn't load lifetime memberships. Run migration 20261207220000 first.");
    return ((data ?? []) as unknown as GrantRecord[]).map((r) => ({
      id: r.id,
      email: r.email,
      tier: r.tier,
      note: r.note,
      grantedAt: r.granted_at,
      grantedByEmail: r.granted_by_email,
      revokedAt: r.revoked_at,
    }));
  });

export const grantLifetimeMembership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        email: z.string().max(320),
        tier: z.enum(LIFETIME_TIERS),
        note: z.string().max(LIFETIME_NOTE_MAX).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ tier: string; emailed: boolean }> => {
    const problem = lifetimeGrantProblem({ ...data, note: data.note ?? null });
    if (problem) throw new Error(problem);
    const db = await superAdminDb(context as Ctx);
    const email = lifetimeEmail(data.email);
    const { data: userId } = await db.rpc(
      "user_id_by_email" as never,
      {
        _email: email,
      } as never,
    );
    if (!userId)
      throw new Error(
        `No account uses ${email} yet. Ask them to sign up free with that email, then grant the membership.`,
      );
    const note = data.note?.trim() || null;
    const { data: row, error } = await db
      .from("lifetime_memberships" as never)
      .insert({
        user_id: userId as unknown as string,
        email,
        tier: data.tier,
        note,
        granted_by: context.userId,
        granted_by_email: context.claims?.email ?? null,
      } as never)
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505")
        throw new Error(
          `${email} already has a live lifetime membership. Revoke it first to change the plan.`,
        );
      throw new Error("Couldn't give that lifetime membership. Try again.");
    }
    const tier = lifetimeTierLabel(data.tier);
    const html = emailLayout(
      `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">A gift from Came Through Audio</p>
<h1 style="font-size:24px;margin:8px 0 16px">Your lifetime ${escapeHtml(tier)} is active</h1>
<p style="font-size:15px;line-height:1.6">Your account now has lifetime access to the ${escapeHtml(tier)} plan, at no charge and with nothing to renew. It is yours for as long as Came Through Audio offers that plan or a plan that replaces it.</p>
<a href="${SITE_URL}/workspace" style="display:inline-block;background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:8px">Open your workspace</a>`,
      {
        preheader: `Your lifetime ${tier} access is active.`,
        reason: `You're receiving this because Came Through Audio gave your account lifetime ${tier} access.`,
      },
    );
    let emailed = true;
    try {
      await sendMail({
        from: "collaborate",
        to: [email],
        subject: `Your lifetime ${tier} is active`,
        html,
        key: mailKey("lifetime-membership", (row as { id: string }).id),
      });
    } catch (e) {
      // The membership is already given; a mail failure is reported, never rolled back.
      emailed = false;
      console.error("Lifetime membership email failed:", e);
    }
    return { tier, emailed };
  });

export const revokeLifetimeMembership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<{ revoked: boolean }> => {
    const db = await superAdminDb(context as Ctx);
    const { data: row, error } = await db
      .from("lifetime_memberships" as never)
      .update({ revoked_at: new Date().toISOString(), revoked_by: context.userId } as never)
      .eq("id", data.id)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();
    if (error) throw new Error("Couldn't revoke that membership. Try again.");
    if (!row) throw new Error("That membership is already revoked.");
    return { revoked: true };
  });
