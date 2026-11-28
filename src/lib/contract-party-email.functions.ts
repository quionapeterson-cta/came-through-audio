import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Correcting a signer's email on a company agreement that is already out for signature (founder, 2026-11-28). A typo'd
 * address blocks the whole release — the signer never gets their link, and the launch gift the release promises can
 * never be matched to an account — so a super admin needs a way back in without touching the database.
 *
 * The agreement's parties are frozen once it is sent, so the write goes through fix_contract_party_email (migration
 * 20261128190000), which only a super admin may call and which refuses anyone who has already signed: a signature's
 * hash is built from the email that signed.
 */

export type SignerEmailRow = {
  partyId: string;
  contractId: string;
  contractTitle: string;
  contractStatus: string;
  name: string;
  role: string;
  email: string;
  signedAt: string | null;
};

async function superAdmin(context: {
  supabase: {
    rpc: (
      fn: "has_role",
      args: { _user_id: string; _role: "super_admin" },
    ) => PromiseLike<{ data: unknown }>;
  };
  userId: string;
}) {
  const { data: isSuper } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (!isSuper) throw new Error("Only super admins can correct a signer's email.");
}

type PartyRow = {
  id: string;
  legal_name: string;
  role: string;
  email: string;
  signed_at: string | null;
  contracts: { id: string; title: string; status: string };
};

/** Everyone invited to a company agreement that is out for signature, with the address they are invited at. */
export const listSignerEmails = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SignerEmailRow[]> => {
    await superAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("contract_parties" as never)
      .select("id, legal_name, role, email, signed_at, contracts!inner(id, title, status)")
      .eq("is_owner", false)
      .eq("contracts.is_company", true)
      .in("contracts.status", ["sent", "signed"])
      .order("signed_at", { ascending: true, nullsFirst: true });
    if (error) throw new Error("Couldn't load the agreements out for signature.");
    return ((data ?? []) as unknown as PartyRow[]).map((p) => ({
      partyId: p.id,
      contractId: p.contracts.id,
      contractTitle: p.contracts.title,
      contractStatus: p.contracts.status,
      name: p.legal_name,
      role: p.role,
      email: p.email,
      signedAt: p.signed_at,
    }));
  });

/** Rewrites one invited address. Refused for anyone who has already signed, and never for the company's own party. */
export const fixSignerEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { partyId: string; email: string }) =>
    z
      .object({ partyId: z.string().uuid(), email: z.string().trim().toLowerCase().email() })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await superAdmin(context);
    // The user-scoped client, so auth.uid() inside the function is this super admin.
    const { data: result, error } = await context.supabase.rpc(
      "fix_contract_party_email" as never,
      { _party_id: data.partyId, _email: data.email } as never,
    );
    if (error) throw new Error(error.message);
    const row = result as { name?: string; email?: string; was?: string; changed?: boolean } | null;
    return {
      name: row?.name ?? "",
      email: row?.email ?? data.email,
      was: row?.was ?? "",
      changed: !!row?.changed,
    };
  });
