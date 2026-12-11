import { supabase } from "@/integrations/supabase/client";
import { SITE_URL } from "@/lib/email-layout";
import { trustedOrigin } from "@/lib/invite-limits";
import { requestBadgeCheck } from "@/lib/badge-events";
import { trackFeatureAction } from "@/lib/platform-activity";
import type { BlockValues, TemplateBlock } from "@/lib/pdf-templates";

/**
 * Every state a contract can be in. A company agreement written by a lead travels draft → pending_approval → sent, or
 * comes back as changes_requested; a super admin's own agreement goes straight from draft to sent.
 */
export type ContractStatus = "draft" | "pending_approval" | "changes_requested" | "sent" | "signed";

export type ContractParty = {
  id?: string;
  role: string;
  legalName: string;
  email: string;
  isOwner: boolean;
  invitedAt: string | null;
  signatureName: string;
  signatureHash: string;
  signedAt: string | null;
};

export type Contract = {
  id?: string;
  blueprint: string;
  title: string;
  catalogId: string | null;
  fields: Record<string, string>;
  body: string;
  status: ContractStatus;
  bodyHash: string;
  sentAt: string | null;
  completedAt: string | null;
  updatedAt: string;
  parties: ContractParty[];
  /** Came Through Audio, LLC's own agreement (Admin → Company Contracts), kept out of the founder's personal vault. */
  isCompany?: boolean;
  /**
   * Company agreements only: true = the founder's own line is signed too; false = recipients only, and that line is
   * never required (founder, 2026-12-11). Absent on old agreements, which stay as they were.
   */
  needsOwnerSignature?: boolean | null;
  /** A $3.99 generated contract: editable and sendable on any plan (set only by the payment webhook). */
  paid?: boolean;
  /** Which Branding Kit the contract uses; blank = the first kit. */
  brandKitId?: string | null;
  /** When a lead handed it to the approver, and who did. */
  submittedAt?: string | null;
  submittedBy?: string | null;
  /** The approval itself: who signed off, and when. */
  approvedAt?: string | null;
  approvedBy?: string | null;
  /** The approver's internal note — why it came back, or a line for the record. Never printed on the PDF. */
  reviewerNote?: string | null;
  /**
   * A company agreement built from a block template carries the blocks it was made from (founder, 2026-11-16), copied at
   * creation so a later edit to the template never rewrites an agreement that was already sent.
   */
  blocks?: TemplateBlock[] | null;
  /** Which library template it came from, for the record only. */
  templateId?: string | null;
  /** What the signer answered in the template's fields and checkbox groups, written at signing. */
  blockValues?: BlockValues;
};

/**
 * A file a super admin sends with an agreement (founder, 2026-12-10): approved artwork, a press kit, a finished video for a
 * testimonial. It lives in the private `contract-files` bucket; each reader gets a signed link that lasts an hour.
 */
export type ContractFile = {
  id: string;
  name: string;
  path: string;
  bytes: number;
  type: string;
  /** A signed link, filled when the list is read. */
  url?: string | undefined;
};

export const CONTRACT_FILES_BUCKET = "contract-files";
/** One file's cap, and a message's own cap: a press kit is a few images and a PDF, not a film reel. */
export const MAX_CONTRACT_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_CONTRACT_FILES_BYTES = 40 * 1024 * 1024;
/** Files this service cannot carry: the types the inbox already refuses, plus anything a browser would run. */
export const CONTRACT_FILE_TYPES = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|rtf|odt|png|jpe?g|gif|webp|heic|tiff?|mp3|wav|aiff?|m4a|mp4|mov|zip)$/i;

/** Why these files cannot go with the agreement, or null when they can. */
export function contractFilesProblem(
  extra: { name: string; size: number }[],
  already = 0,
): string | null {
  if (!extra.length) return null;
  if (already + extra.length > 10) return "Send up to 10 files with one agreement.";
  for (const f of extra) {
    if (!CONTRACT_FILE_TYPES.test(f.name))
      return `${f.name} can't be sent. Use a PDF, Word or Excel file, an image, an audio or video file, or a ZIP.`;
    if (f.size <= 0) return `${f.name} looks empty.`;
    if (f.size > MAX_CONTRACT_FILE_BYTES)
      return `${f.name} is over 25 MB. Send it as a link instead.`;
  }
  return null;
}

export const emptyParty = (role: string, isOwner = false): ContractParty => ({
  role,
  legalName: "",
  email: "",
  isOwner,
  invitedAt: null,
  signatureName: "",
  signatureHash: "",
  signedAt: null,
});

type PartyRow = {
  id: string;
  role: string;
  legal_name: string;
  email: string;
  is_owner: boolean;
  position: number;
  invited_at: string | null;
  signature_name: string | null;
  signature_hash: string | null;
  signed_at: string | null;
};
type ContractRow = {
  id: string;
  blueprint: string;
  title: string;
  catalog_id: string | null;
  fields: Record<string, string> | null;
  body: string;
  status: ContractStatus;
  body_hash: string | null;
  sent_at: string | null;
  completed_at: string | null;
  updated_at: string;
  is_company?: boolean;
  needs_owner_signature?: boolean | null;
  paid_purchase_id?: string | null;
  brand_kit_id?: string | null;
  submitted_at?: string | null;
  submitted_by?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  reviewer_note?: string | null;
  blocks?: TemplateBlock[] | null;
  template_id?: string | null;
  block_values?: BlockValues | null;
  contract_parties: PartyRow[] | null;
};

function fromRow(r: ContractRow): Contract {
  return {
    id: r.id,
    blueprint: r.blueprint,
    title: r.title,
    catalogId: r.catalog_id,
    fields: r.fields ?? {},
    body: r.body,
    status: r.status,
    bodyHash: r.body_hash ?? "",
    sentAt: r.sent_at,
    completedAt: r.completed_at,
    updatedAt: r.updated_at,
    isCompany: !!r.is_company,
    needsOwnerSignature: r.needs_owner_signature ?? null,
    paid: !!r.paid_purchase_id,
    brandKitId: r.brand_kit_id ?? null,
    submittedAt: r.submitted_at ?? null,
    submittedBy: r.submitted_by ?? null,
    approvedAt: r.approved_at ?? null,
    approvedBy: r.approved_by ?? null,
    reviewerNote: r.reviewer_note ?? null,
    blocks: Array.isArray(r.blocks) && r.blocks.length ? r.blocks : null,
    templateId: r.template_id ?? null,
    blockValues: r.block_values ?? {},
    parties: [...(r.contract_parties ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((p) => ({
        id: p.id,
        role: p.role,
        legalName: p.legal_name,
        email: p.email,
        isOwner: p.is_owner,
        invitedAt: p.invited_at,
        signatureName: p.signature_name ?? "",
        signatureHash: p.signature_hash ?? "",
        signedAt: p.signed_at,
      })),
  };
}

/** Your own contracts, or with company: true, the company's (Admin). Filtered here so it works before the is_company column exists. */
export async function listContracts({ company = false } = {}): Promise<Contract[]> {
  const { data, error } = await supabase
    .from("contracts" as never)
    .select("*, contract_parties(*)")
    .order("updated_at", { ascending: false });
  if (error) throw callError(error);
  return ((data ?? []) as unknown as ContractRow[])
    .map(fromRow)
    .filter((c) => !!c.isCompany === company);
}

/** One contract by id, personal or company, for refreshing the open editor. */
export async function getContract(id: string): Promise<Contract | null> {
  const { data, error } = await supabase
    .from("contracts" as never)
    .select("*, contract_parties(*)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw callError(error);
  return data ? fromRow(data as unknown as ContractRow) : null;
}

/** Saves a draft and its parties. Sent and signed contracts are frozen by the database, so only drafts come here. */
export async function saveContract(c: Contract): Promise<Contract> {
  // brand_kit_id only when a kit was picked, so saving works before migration 20261027210000 runs.
  const row = {
    blueprint: c.blueprint,
    title: c.title.trim() || "Untitled contract",
    catalog_id: c.catalogId,
    fields: c.fields,
    body: c.body,
    ...(c.brandKitId ? { brand_kit_id: c.brandKitId } : {}),
    ...(c.blocks?.length
      ? { blocks: c.blocks, template_id: c.templateId ?? null, block_values: c.blockValues ?? {} }
      : {}),
  };
  let id = c.id;
  // The founder's choice on a company agreement goes with the draft. A database without the column still saves.
  const choice = c.isCompany ? { needs_owner_signature: !!c.needsOwnerSignature } : {};
  if (id) {
    const { error } = await supabase
      .from("contracts" as never)
      .update({ ...row, ...choice, updated_at: new Date().toISOString() } as never)
      .eq("id", id);
    if (error) throw callError(error);
  } else {
    const { data, error } = await supabase
      .from("contracts" as never)
      .insert((c.isCompany ? { ...row, ...choice, is_company: true } : row) as never)
      .select("id")
      .single();
    if (error)
      throw new Error(
        c.isCompany && /is_company/.test(error.message)
          ? "Company contracts need the latest database update. Ask an engineer to run migration 20261022170000."
          : error.message,
      );
    id = (data as { id: string }).id;
  }
  const keep = new Set(c.parties.map((p) => p.id).filter(Boolean));
  const { data: current, error: curErr } = await supabase
    .from("contract_parties" as never)
    .select("id")
    .eq("contract_id", id);
  if (curErr) throw curErr;
  const remove = ((current ?? []) as { id: string }[])
    .map((r) => r.id)
    .filter((pid) => !keep.has(pid));
  if (remove.length) {
    const { error } = await supabase
      .from("contract_parties" as never)
      .delete()
      .in("id", remove);
    if (error) throw callError(error);
  }
  for (const [position, p] of c.parties.entries()) {
    const fields = {
      role: p.role.trim(),
      legal_name: p.legalName.trim(),
      email: p.email.trim(),
      position,
    };
    const { error } = p.id
      ? await supabase
          .from("contract_parties" as never)
          .update(fields as never)
          .eq("id", p.id)
      : await supabase
          .from("contract_parties" as never)
          .insert({ ...fields, contract_id: id, is_owner: p.isOwner } as never);
    if (error) throw callError(error);
  }
  const { data, error } = await supabase
    .from("contracts" as never)
    .select("*, contract_parties(*)")
    .eq("id", id)
    .single();
  if (error) throw callError(error);
  requestBadgeCheck();
  return fromRow(data as unknown as ContractRow);
}

/** Locks the text (the database stores its SHA-256) and opens signing. */
export async function sendContract(id: string) {
  const { error } = await supabase.rpc("send_contract" as never, { _contract_id: id } as never);
  if (error) throw callError(error);
  // Counted for Admin → Platform Insights; a failed log never fails the send.
  trackFeatureAction("Contracts & Blueprints", "contract_sent");
  requestBadgeCheck();
}

/**
 * A lead's company agreement goes to the approver instead of to the signers (founder, 2026-11-16). Nothing is hashed
 * yet, so no signing link can open until a super admin approves it.
 */
export async function submitForApproval(id: string) {
  const { error } = await supabase.rpc(
    "submit_contract_for_approval" as never,
    { _contract_id: id } as never,
  );
  if (error) throw callError(error);
}

/** The database's own words for a refused call. A plain `PostgrestError` has no `message` on its prototype, and
 *  `throw error` then reached the screen as "Could not sign the contract." with no reason (founder, 2026-12-11). */
export function callError(e: unknown): Error {
  if (e instanceof Error) return e;
  const m = (e as { message?: string } | null)?.message;
  return new Error(m && m.trim() ? m : "Could not sign the contract.");
}

/**
 * The approver signs off: the text is locked and signing opens. The note stays internal. The owner's typed name, when
 * given, signs the company's line at the same moment, so "Approve & send" never records the founder's signature for
 * them while the box they typed in is thrown away (founder, 2026-12-10). A Super Admin's own company draft comes here
 * too, so Sign sends it in one click instead of being refused for approval by them (founder, 2026-12-11).
 */

export async function approveContract(id: string, note?: string, ownerSignature?: string) {
  // `needs_owner_signature` is read in the database (Sign refuses a needed signature that was not typed).
  const { error } = await supabase.rpc(
    "approve_contract" as never,
    {
      _contract_id: id,
      _note: note ?? null,
      _owner_signature: ownerSignature?.trim() || null,
    } as never,
  );
  if (error) throw callError(error);
  requestBadgeCheck();
}

/** Sent back with a reason the lead reads on their own screen. */
export async function requestContractChanges(id: string, note: string) {
  const { error } = await supabase.rpc(
    "request_contract_changes" as never,
    { _contract_id: id, _note: note } as never,
  );
  if (error) throw callError(error);
}

/** The lead picks the returned draft back up; it becomes editable again. */
export async function resumeChangedContract(id: string) {
  const { error } = await supabase.rpc(
    "resume_changed_contract" as never,
    { _contract_id: id } as never,
  );
  if (error) throw callError(error);
}

export async function reopenContract(id: string) {
  const { error } = await supabase.rpc("reopen_contract" as never, { _contract_id: id } as never);
  if (error) throw callError(error);
}

/**
 * Deletes an agreement, draft or out for signature (founder, 2026-12-10). The database function removes the parties and
 * the files with it, which a plain row delete cannot do once an agreement is sent, and keeps a note of what was deleted.
 */
export async function deleteContract(id: string) {
  const { error } = await supabase.rpc("delete_contract" as never, { _contract_id: id } as never);
  if (error) throw new Error(error.message);
}

export async function markInvited(partyId: string) {
  await supabase
    .from("contract_parties" as never)
    .update({ invited_at: new Date().toISOString() } as never)
    .eq("id", partyId);
}

export type ContractInvite = {
  party_id: string;
  contract_id: string;
  title: string;
  blueprint: string;
  body: string;
  body_hash: string;
  status: ContractStatus;
  sent_at: string | null;
  completed_at: string | null;
  legal_name: string;
  role: string;
  signed_at: string | null;
  can_sign: boolean;
  /** Company agreements opened by private link: the signer's title for the Company signature block. */
  company_title?: string;
  /** The files the sender included with the agreement (name, link), added for a testimonial or a press kit. */
  attachments?: ContractFile[] | undefined;
  /** The company's representative on this agreement: who may countersign from the admin screen. */
  company_signer?: { id: string; name: string } | undefined;
  parties: {
    name: string;
    role: string;
    signed_at: string | null;
    signature_name: string | null;
    signature_hash: string | null;
    /**
     * The contract's own company party (founder, 2026-12-01). The role is free text, so this flag — not a role named
     * "Company" — is what tells the company apart on a signing page. Absent until the migration lands.
     */
    is_owner?: boolean;
  }[];
  /** A block-built agreement: the page is rendered from these, not from `body`, which stays the hashed plain text. */
  blocks?: TemplateBlock[] | null;
  /** What has been answered in the template's fields and checkbox groups so far. */
  block_values?: BlockValues | null;
};

export async function getContractInvite(partyId: string): Promise<ContractInvite | null> {
  const { data, error } = await supabase.rpc(
    "get_contract_invite" as never,
    { _party_id: partyId } as never,
  );
  if (error) throw callError(error);
  return data as unknown as ContractInvite | null;
}

/**
 * Whether the founder's line on a company agreement must be signed for the agreement to be finished (founder,
 * 2026-12-11). "Recipients only" is the default, and an old agreement (no choice stored) keeps today's rule.
 */
export function ownerSignatureNeeded(c: { isCompany?: boolean; needsOwnerSignature?: boolean | null }): boolean {
  return !!c.isCompany && !!c.needsOwnerSignature;
}

/**
 * Whether this party is the company's own line, which is signed when the agreement is approved, never from the sign
 * button (founder, 2026-12-11). This is the database's own test, written once here so the button never calls a signature
 * the database will refuse.
 */
export function isCompanyOwnerLine(
  contract: { isCompany?: boolean },
  party: Pick<ContractParty, "isOwner" | "role"> & { position?: number },
): boolean {
  if (!party.isOwner) return false;
  return (
    !!contract.isCompany ||
    /company|came through audio|representative/i.test(party.role ?? "") ||
    party.position === 0
  );
}

/** Typed e-signature. The database writes the time stamp and SHA-256 hash, so neither can be forged from the browser. */
export async function signContract(partyId: string, typedName: string) {
  const { error } = await supabase.rpc(
    "sign_contract" as never,
    { _party_id: partyId, _signature_name: typedName } as never,
  );
  if (error) throw callError(error);
  // Counted for Admin → Platform Insights; a failed log never turns a signed agreement into an error.
  trackFeatureAction("Contracts & Blueprints", "contract_signed");
  requestBadgeCheck();
}

export type ReceivedContract = {
  party_id: string;
  title: string;
  role: string;
  status: ContractStatus;
  signed_at: string | null;
  sent_at: string | null;
  completed_at: string | null;
};

/** Contracts other people sent to this user, for their vault. */
export async function listReceivedContracts(): Promise<ReceivedContract[]> {
  const { data, error } = await supabase.rpc("my_contract_invites" as never);
  if (error) throw callError(error);
  return (data ?? []) as unknown as ReceivedContract[];
}

/**
 * The files sent with an agreement, with a link that works for an hour. The database decides who may read them: the
 * sender, a staff account, and the agreement's own parties (founder, 2026-12-10).
 */
export async function listContractFiles(contractId: string): Promise<ContractFile[]> {
  const { data, error } = await supabase
    .from("contract_files" as never)
    .select("id, name, path, bytes, type")
    .eq("contract_id", contractId)
    .order("created_at");
  if (error) throw callError(error);
  const rows = (data ?? []) as unknown as ContractFile[];
  return Promise.all(
    rows.map(async (f) => {
      const { data: link } = await supabase.storage
        .from(CONTRACT_FILES_BUCKET)
        .createSignedUrl(f.path, 3600);
      return { ...f, url: link?.signedUrl } as ContractFile;
    }),
  );
}

/** Puts one file with an agreement. Only the agreement's sender can (the database checks it, not this screen). */
export async function uploadContractFile(contractId: string, file: File): Promise<ContractFile> {
  const problem = contractFilesProblem([file]);
  if (problem) throw new Error(problem);
  const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-80) || "file";
  const path = `${contractId}/${crypto.randomUUID()}-${safe}`;
  const { error: upErr } = await supabase.storage
    .from(CONTRACT_FILES_BUCKET)
    .upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
  if (upErr) throw new Error(upErr.message);
  const { data, error } = await supabase
    .from("contract_files" as never)
    .insert({ contract_id: contractId, name: file.name, path, bytes: file.size, type: file.type } as never)
    .select("id, name, path, bytes, type")
    .single();
  if (error) {
    await supabase.storage.from(CONTRACT_FILES_BUCKET).remove([path]);
    throw new Error(error.message);
  }
  return data as unknown as ContractFile;
}

export async function removeContractFile(file: ContractFile) {
  const { error } = await supabase
    .from("contract_files" as never)
    .delete()
    .eq("id", file.id);
  if (error) throw callError(error);
  await supabase.storage.from(CONTRACT_FILES_BUCKET).remove([file.path]);
}

/** Shared links always open the live site, never a Lovable editor preview (which needs a Lovable login). */
export const contractLink = (partyId: string) =>
  `${trustedOrigin(window.location.origin, SITE_URL)}/contract/${partyId}`;

export const isValidEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim());

const templateKey = (blueprintId: string) => `company_template_${blueprintId}`;

/** Super admins' own wording for company templates, by blueprint id (site_settings; staff-readable, super-admin-writable). */
export async function loadCompanyTemplates(): Promise<Record<string, string>> {
  const { data } = await supabase
    .from("site_settings")
    .select("id, content")
    .like("id", "company_template_%");
  const out: Record<string, string> = {};
  for (const r of data ?? []) {
    const body = (r.content as { body?: unknown } | null)?.body;
    if (typeof body === "string" && body.trim()) out[r.id.replace("company_template_", "")] = body;
  }
  return out;
}

/** Saves a company template's wording for every future contract from it. An empty body goes back to the original. */
export async function saveCompanyTemplate(blueprintId: string, body: string) {
  const { error } = body.trim()
    ? await supabase.from("site_settings").upsert({
        id: templateKey(blueprintId),
        content: { body } as never,
        updated_at: new Date().toISOString(),
      })
    : await supabase.from("site_settings").delete().eq("id", templateKey(blueprintId));
  if (error) throw new Error("Couldn't save the template.");
}
