/**
 * Who may receive an emailed copy of a fully signed packet: the person who signed it, the staff member sending it,
 * or one of the company's own mailboxes. A signed agreement is never forwarded to an address nobody on it chose.
 */
export function packetCopyAllowed(
  to: string,
  opts: { signerEmail: string | null | undefined; senderEmail: string | null | undefined; mailboxes: readonly string[] },
): boolean {
  const norm = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();
  const target = norm(to);
  if (!target) return false;
  return [opts.signerEmail, opts.senderEmail, ...opts.mailboxes].some((a) => norm(a) === target);
}
