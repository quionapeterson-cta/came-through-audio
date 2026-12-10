/**
 * Template Studio (founder, 2026-11-15): the model behind Admin → PDF Tools → Template Studio.
 *
 * A template is a list of blocks in reading order — a brand header, a metadata grid, clauses, signature lines and an
 * optional certification seal — plus typed tokens like {{ARTIST_NAME}}. Everything that decides how a document looks or reads lives
 * here as pure functions, so the canvas, the live preview, the preflight bar and the exported HTML all agree, and the
 * rules can be tested without a browser.
 */

/** The brand palette, exactly as the design system names it. */
export const BRAND = {
  cobalt: "#004AAD",
  black: "#0b0b0b",
  white: "#FFFFFF",
  electric: "#4D8CFF",
  gold: "#FFD700",
  platinum: "#E5E4E2",
} as const;

export const TAGLINE = "YOUR FIRST STOP BEFORE DISTRIBUTION";

export const TEMPLATE_TIERS = ["standard", "gold", "platinum"] as const;
export type TemplateTier = (typeof TEMPLATE_TIERS)[number];

/**
 * Who keeps the template library (founder, 2026-11-17, narrowing 2026-11-15): a super admin alone builds, copies and
 * deletes templates, and the studio is theirs alone. HR reads the library because a send picks from it (founder,
 * 2026-11-22), but nothing they type can change a document the team sends out. The server checks this too, and
 * the database policies in 20261117160000_pdf-templates-super-admin.sql repeat it; a screen that hides the studio is not
 * the rule.
 */
export const PDF_TEMPLATE_EDITOR_ROLES = ["super_admin"] as const;

export function canManagePdfTemplates(access: { role: string } | null | undefined): boolean {
  return !!access && (PDF_TEMPLATE_EDITOR_ROLES as readonly string[]).includes(access.role);
}

export const TIER_LABELS: Record<TemplateTier, string> = {
  standard: "Standard",
  gold: "Gold",
  platinum: "Platinum",
};

/** Gold and platinum are the only metals; a standard template carries none. */
export const TIER_METAL: Record<TemplateTier, string | null> = {
  standard: null,
  gold: BRAND.gold,
  platinum: BRAND.platinum,
};

export type HeaderBackground = "light" | "dark";

/** Who fills a field: the person signing, or the admin preparing the packet. */
export type FieldRole = "recipient" | "admin";

export type FillableField = {
  id: string;
  label: string;
  type: "text" | "textarea" | "date";
  role: FieldRole;
  required?: boolean;
};

export type CheckOption = { id: string; label: string };

/**
 * Badge artwork a seal can print instead of the drawn gold ring (founder, 2026-11-15). The bucket mirrors these paths; the
 * repo keeps the founder's .webp originals and the .png the PDF embeds, because pdf-lib cannot decode webp.
 */
export const SEAL_ART = {
  flagship: "/icons/serious/flagship/cta_flagship_512.png",
  appIcon: "/icons/serious/flagship/cta_app_icon_512.png",
  cleanAppIcon: "/icons/serious/flagship/cta_clean_app_icon_512.png",
} as const;
export type SealArtName = keyof typeof SEAL_ART;
export const SEAL_ART_LABELS: Record<SealArtName, string> = {
  flagship: "Flagship badge",
  appIcon: "App icon",
  cleanAppIcon: "Clean app icon",
};

export type TemplateBlock =
  | { id: string; kind: "header"; background: HeaderBackground; showTagline: boolean }
  | {
      id: string;
      kind: "meta";
      heading: string;
      rows: { id: string; label: string; value: string }[];
    }
  | { id: string; kind: "clause"; heading: string; body: string; help: string }
  | {
      id: string;
      kind: "signatures";
      heading: string;
      parties: { id: string; label: string }[];
      /** Off prints nothing at all (founder, 2026-11-21): a template can use its own signature and print-name blocks instead. */
      enabled?: boolean;
    }
  | {
      id: string;
      kind: "seal";
      tier: "gold" | "platinum";
      label: string;
      /** One of the founder's badge pictures instead of the drawn ring; absent keeps the ring every document printed before. */
      art?: SealArtName | undefined;
    }
  /** A packet form (Form 1, Form 2…) with its own page break, listed in the Quick Index and toggled per recipient. */
  | {
      id: string;
      kind: "section";
      title: string;
      subtitle: string;
      /** Matching `formKey` on a section makes the form switchable; the cover has none and always prints. */
      formKey?: string;
      optional?: boolean;
    }
  /** Text lines the recipient (or the admin) fills on the signing page and in the final PDF. */
  | { id: string; kind: "fields"; heading: string; role: FieldRole; fields: FillableField[] }
  /** Clickable boxes, one choice or several, ticked by whoever fills the form. */
  | {
      id: string;
      kind: "checkboxes";
      heading: string;
      role: FieldRole;
      mode: "single" | "multi";
      required?: boolean;
      options: CheckOption[];
    }
  /**
   * The name printed under a signature (founder, 2026-11-21): a fillable line whose label is the template's own (for a
   * participant, a parent or guardian) and whose value is the `{{PRINT_LEGAL_NAME}}` the Company Contracts step asks for.
   */
  | { id: string; kind: "printName"; label: string }
  /** A drawn or typed signature with its date, from the recipient or the company representative. */
  | {
      id: string;
      kind: "signature";
      heading: string;
      role: FieldRole;
      showDate: boolean;
      /** A line someone signs in person, so the intern's signature is never stamped on it. */
      noStamp?: boolean;
    }
  /**
   * A dated line for an agreement's opening page (founder, 2026-11-16). The day is stored on the block, never read from
   * the clock when the page prints: a copy downloaded a month later must show the same date the signer saw.
   */
  /**
   * A photo or a picture in the document (founder, 2026-12-10): a logo, a headshot, a product shot or artwork. `url` is
   * empty until the picture is picked in the studio, and a block with no picture prints its caption and nothing else.
   */
  | {
      id: string;
      kind: "photo";
      /** Public web address of the picture (jpeg or png). */
      url: string;
      /** Words under the picture; blank prints none. */
      caption: string;
      /** Width across the page: half, full, or a small stamp. */
      size: "small" | "half" | "full";
    }
  | {
      id: string;
      kind: "date";
      /** Caption above the date, e.g. "Effective date". Blank prints the date on its own. */
      label: string;
      /** yyyy-mm-dd, stamped when the block is added or with the Today button. */
      value: string;
      format: "long" | "short";
    };

export type TemplateBlockKind = TemplateBlock["kind"];

/**
 * One person who has signed a block-built agreement, and which side of it they are on (founder, 2026-12-01).
 *
 * A company agreement is stored with the Company party first and the person signing second, while a template's
 * signature lines are written in whatever order its author typed. Pairing the two by array position therefore put the
 * company's signature on the participant's line, and left the company with no line at all when the template only had
 * one. A line now finds its signer by name, and a signer the template forgot is given a line of their own.
 */
export type SignatureLine = {
  name: string;
  /**
   * The party's legal name (founder, 2026-12-01): the name printed under the line, because the legal name is what they
   * sign in. The artist name is only a reference for who is who, so it never stands where the signed name goes.
   */
  legalName?: string;
  signedAt: string;
  /** The party's role on the contract, e.g. "Company", "artist", "Participant". */
  role?: string;
  /** The company's own representative. Never drawn on a line that names somebody else. */
  company?: boolean;
  /** What to print under a line added for this signer, when the template had none. */
  label?: string;
};

/** A line of a signature block, and who (if anyone) signs on it. */
export type SignatureRow = { label: string; signer: SignatureLine | null };

/** Words a signature line uses for the company's side. */
const COMPANY_LINE = /\bcompany\b|came through audio|representative|authori[sz]ed signat/i;

/** A line that names nobody in particular, e.g. the converter's "Name · signature". */
const GENERIC_LINE = /^(signature|signatures|name|print name|sign here|signature line|date)$/i;

const isGenericLine = (label: string) => {
  const parts = label.split("·");
  const tail = (parts.length > 1 ? parts[parts.length - 1]! : label).trim();
  return GENERIC_LINE.test(tail);
};

/**
 * What a signed line prints under its rule (founder, 2026-12-01): the signer's legal name, with the line's own word for
 * who they are kept from the template (an artist line still says "artist"), and the company line printed as the company.
 * A template that names no role prints the signer's own label, or just their legal name.
 */
function printedLabel(templateLabel: string, signer: SignatureLine) {
  const name = signer.legalName?.trim() || signer.name;
  if (signer.company) return signer.label?.trim() || `${name} · ${signer.role ?? "Company"}`;
  const parts = templateLabel.split("·");
  const word = parts.length > 1 ? parts[parts.length - 1]!.trim() : "";
  if (!word) return signer.label?.trim() || name;
  return `${name} · ${word}`;
}

/** The company signs as the company, whatever its role is called on this particular contract. */
const isCompanySigner = (s: SignatureLine) =>
  s.company === true || /^\s*company\s*$/i.test(s.role ?? "");

/**
 * The company's own party on a contract, whatever its role is worded as (founder, 2026-12-01). The database's
 * `is_owner` flag is the fact; the role is free text, so "Company" is only the fallback for a party that carries no
 * flag — a company party renamed "Founder & CEO" is still the company.
 */
export const isCompanyParty = (p: { is_owner?: boolean; isOwner?: boolean; role: string }) =>
  p.is_owner === true || p.isOwner === true || /^\s*company\s*$/i.test(p.role);

/**
 * Who signs on which line (founder, 2026-12-01).
 *
 * The Company is the one signer the app always knows — it is the party that owns a company agreement — so it is the
 * one that must never land on somebody else's line:
 *
 * 1. A line that says "Company" takes the company, and only the company.
 * 2. Every other line takes the people who are not the company, in party order.
 * 3. A line that names nobody at all takes whoever is left, the company included.
 * 4. A signer the template gave no line still gets one, printed underneath with their own label, so a signature can
 *    never be left without a place to go — once, even when the same person is passed twice.
 */
export function signatureRows(
  parties: { id: string; label: string }[],
  signers: (SignatureLine | null | undefined)[],
  data: Record<string, string> = SAMPLE_DATA,
): SignatureRow[] {
  const present = signers.filter((s): s is SignatureLine => !!s);
  const used = new Set<number>();
  const labels = parties.map((p) => fillTokens(p.label, data));
  const rows: SignatureRow[] = labels.map((label) => ({ label, signer: null }));

  // A person signs once. The second copy of the same signer (a page that passes them for two sets of lines) stays used
  // from the start, so they fill one line and never a second one (founder, 2026-12-10).
  const samePerson = (a: SignatureLine, b: SignatureLine) =>
    a.signedAt === b.signedAt && (a.legalName?.trim() || a.name) === (b.legalName?.trim() || b.name);
  present.forEach((signer, index) => {
    if (present.findIndex((other) => samePerson(other, signer)) !== index) used.add(index);
  });

  const take = (line: number, match: (s: SignatureLine) => boolean) => {
    const found = present.findIndex((s, index) => !used.has(index) && match(s));
    if (found === -1) return;
    used.add(found);
    rows[line] = { label: printedLabel(labels[line]!, present[found]!), signer: present[found]! };
  };

  labels.forEach((label, index) => {
    if (COMPANY_LINE.test(label)) take(index, isCompanySigner);
  });

  labels.forEach((label, index) => {
    if (rows[index]!.signer || COMPANY_LINE.test(label)) return;
    take(index, (s) => !isCompanySigner(s));
  });

  labels.forEach((label, index) => {
    if (rows[index]!.signer || COMPANY_LINE.test(label) || !isGenericLine(label)) return;
    take(index, () => true);
  });

  present.forEach((signer, index) => {
    if (used.has(index)) return;
    rows.push({
      label: signer.label?.trim() || `${signer.name} · ${signer.role ?? "signature"}`,
      signer,
    });
  });
  return rows;
}

/**
 * One signed party, as the line the PDF draws for them (founder, 2026-12-01). The company is recognised however the
 * surface records it — `isOwner` on the admin's contract list, or the role "Company" on a signer's page, which is sent
 * no owner flag — so the signer's copy and the vault's copy can never describe the same signer differently.
 */
export function signatureLine(
  party: {
    /** The party's printed name on a signer's page; the admin's contract list keeps it in `legalName` instead. */
    name?: string;
    legalName?: string | null;
    role: string;
    isOwner?: boolean;
    /** Null on a party who has not signed; a caller only builds a line for one who has. */
    signedAt: string | null;
    signatureName: string;
  },
  companyLabel: string,
): SignatureLine {
  const company = isCompanyParty(party);
  // The name they typed is the last resort: it is their own legal name, where the role is only a description.
  const legalName = party.legalName?.trim() || party.name?.trim() || party.signatureName.trim();
  return {
    name: party.signatureName,
    legalName,
    signedAt: party.signedAt ?? "",
    role: party.role,
    company,
    label: company ? companyLabel : `${legalName} · ${party.role}`,
  };
}

/**
 * A company agreement always carries a place for the company to sign (founder, 2026-12-01). The line is added to the
 * template's own signature block, so the signer's page shows it as well as the PDF, and an existing company line is
 * left exactly as it is.
 */
export function withCompanySignatureLine(blocks: TemplateBlock[], label: string): TemplateBlock[] {
  const named = blocks.some(
    (block) =>
      block.kind === "signatures" &&
      block.enabled !== false &&
      block.parties.some((party) => COMPANY_LINE.test(party.label)),
  );
  if (named) return blocks;
  const line = { id: newId(), label };
  let added = false;
  const out = blocks.map((block) => {
    if (added || block.kind !== "signatures" || block.enabled === false) return block;
    added = true;
    return { ...block, parties: [...block.parties, line] };
  });
  if (added) return out;
  return [
    ...blocks,
    { id: newId(), kind: "signatures" as const, heading: "Signatures", parties: [line] },
  ];
}

/**
 * The date a Date block prints, in the document's own English. Blank or malformed values print an em dash rather than
 * today, so a missing date is visible instead of quietly invented.
 */
export function formatBlockDate(block: { value: string; format: "long" | "short" }): string {
  const iso = block.value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const day = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return "";
  return day.toLocaleDateString("en-GB", {
    day: "numeric",
    month: block.format === "short" ? "short" : "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * The plain words a block document is made of (founder, 2026-11-16). A contract's fingerprint and its signing page are
 * text, so a block-built agreement still needs one stable reading order to hash and to show. Headers and seals are
 * decoration, so they're left out; a date prints its stored day, never today.
 */
export function blocksToText(blocks: TemplateBlock[], title = ""): string {
  const lines: string[] = [];
  if (title.trim()) lines.push(title.trim().toUpperCase());
  for (const block of blocks) {
    if (block.kind === "header" || block.kind === "seal") continue;
    if (block.kind === "signatures" && block.enabled === false) continue;
    if (block.kind === "section") {
      if (block.title.trim()) lines.push("", block.title.trim().toUpperCase());
      if (block.subtitle.trim()) lines.push(block.subtitle.trim());
      continue;
    }
    if (block.kind === "meta") {
      if (block.heading.trim()) lines.push("", block.heading.trim().toUpperCase());
      for (const row of block.rows) lines.push(`${row.label.trim()}: ${row.value.trim()}`);
      continue;
    }
    if (block.kind === "clause") {
      lines.push("", block.heading.trim());
      if (block.body.trim()) lines.push(block.body.trim());
      continue;
    }
    if (block.kind === "fields") {
      if (block.heading.trim()) lines.push("", block.heading.trim().toUpperCase());
      for (const field of block.fields) lines.push(`${field.label.trim()}: ____________________`);
      continue;
    }
    if (block.kind === "checkboxes") {
      if (block.heading.trim()) lines.push("", block.heading.trim().toUpperCase());
      for (const option of block.options) lines.push(`[   ] ${option.label.trim()}`);
      continue;
    }
    if (block.kind === "date") {
      const printed = formatBlockDate(block);
      lines.push(`${block.label.trim() ? `${block.label.trim()}: ` : ""}${printed || "—"}`);
      continue;
    }
    if (block.kind === "printName") {
      lines.push("", `${block.label.trim() || "Print legal name"}: ____________________`);
      continue;
    }
    // A photo is a picture, not words: only the caption it prints belongs in the text.
    if (block.kind === "photo") {
      if (block.caption.trim()) lines.push("", block.caption.trim());
      continue;
    }
    if (block.kind === "signature") {
      lines.push("", block.heading.trim(), "____________________");
      continue;
    }
    lines.push("", block.heading.trim());
    for (const party of block.parties) lines.push(`____________________  ${party.label.trim()}`);
  }
  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Today as yyyy-mm-dd in the browser's own day, for the block's Today button. */
export function todayIso(): string {
  const now = new Date();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export type PdfTemplate = {
  id?: string;
  name: string;
  tier: TemplateTier;
  blocks: TemplateBlock[];
  source?: "built" | "converted";
  updatedAt?: string;
  createdBy?: string;
};

/** The token library, in the order the pills are offered. */
export const TOKENS = [
  { key: "ARTIST_NAME", label: "Artist name", sample: "Karma Came" },
  { key: "LEGAL_NAME", label: "Legal name", sample: "Qui-Ona Peterson" },
  { key: "PRINT_LEGAL_NAME", label: "Print Legal Name", sample: "Qui-Ona Peterson" },
  { key: "SELECTED_SERVICE", label: "Selected Service", sample: "Mixing" },
  { key: "DATE", label: "Date", sample: "15 November 2026" },
  { key: "TRACK_TITLE", label: "Track title", sample: "Roll Out" },
  { key: "ISRC_CODE", label: "ISRC code", sample: "US-CTA-26-00001" },
  { key: "UPC_CODE", label: "UPC code", sample: "195589000001" },
  { key: "ROYALTY_SPLIT_PCT", label: "Royalty split", sample: "50%" },
  { key: "RELEASE_DATE", label: "Release date", sample: "15 November 2026" },
  { key: "CERTIFICATION_TIER", label: "Certification tier", sample: "Gold" },
  { key: "PRO_NAME", label: "PRO", sample: "BMI" },
  { key: "IPI_NUMBER", label: "IPI number", sample: "00512345678" },
  { key: "PUBLISHER", label: "Publisher", sample: "Came Through Music" },
  { key: "LABEL_NAME", label: "Label", sample: "Came Through Audio" },
  { key: "PRODUCER", label: "Producer", sample: "Karma Came" },
] as const;

export type TokenKey = (typeof TOKENS)[number]["key"];

export const SAMPLE_DATA = Object.fromEntries(TOKENS.map((t) => [t.key, t.sample])) as Record<
  TokenKey,
  string
>;

/** True for a token this studio knows; anything else in a template is reported by the preflight bar. */
export const isTokenKey = (value: string): value is TokenKey => TOKENS.some((t) => t.key === value);

/** Every `{{TOKEN}}` in a piece of text, in the order they appear. */
export function tokensIn(text: string): string[] {
  return [...text.matchAll(/\{\{\s*([A-Z0-9_]+)\s*\}\}/g)].map((m) => m[1]!);
}

/** Replaces tokens with real values; a token with no value is left visible, so a gap is never mistaken for content. */
export function fillTokens(text: string, data: Record<string, string> = SAMPLE_DATA): string {
  return text.replace(/\{\{\s*([A-Z0-9_]+)\s*\}\}/g, (whole, name: string) => data[name] ?? whole);
}

/** The words a block can hold a token in, for the scanner; decoration (header, seal art) is left out. */
function blockTokenText(block: TemplateBlock): string {
  if (block.kind === "meta")
    return [block.heading, ...block.rows.flatMap((r) => [r.label, r.value])].join(" ");
  if (block.kind === "clause") return [block.heading, block.body, block.help].join(" ");
  if (block.kind === "signatures")
    return [block.heading, ...block.parties.map((p) => p.label)].join(" ");
  if (block.kind === "seal") return block.label;
  if (block.kind === "section") return [block.title, block.subtitle].join(" ");
  if (block.kind === "fields")
    return [block.heading, ...block.fields.map((f) => f.label)].join(" ");
  if (block.kind === "checkboxes")
    return [block.heading, ...block.options.map((o) => o.label)].join(" ");
  if (block.kind === "signature") return block.heading;
  if (block.kind === "date") return block.label;
  if (block.kind === "printName") return block.label;
  return "";
}

/**
 * Every unique token a template asks for, in reading order (founder, 2026-11-21). Company Contracts uses this to build
 * Step 2 from the document itself, so a custom block or an inline `{{TOKEN}}` gets a field without a hardcoded list. A
 * Print Legal Name block always asks for `{{PRINT_LEGAL_NAME}}`, whether or not its label spells the token out.
 */
export function templateTokens(template: PdfTemplate): string[] {
  const found: string[] = [];
  const add = (token: string) => {
    if (!found.includes(token)) found.push(token);
  };
  for (const block of template.blocks) {
    if (block.kind === "signatures" && block.enabled === false) continue;
    if (block.kind === "printName") add("PRINT_LEGAL_NAME");
    for (const token of tokensIn(blockTokenText(block))) add(token);
  }
  return found;
}

/** A readable form label from the token itself: `SELECTED_SERVICE` → "Selected Service". */
export function tokenLabel(key: string): string {
  const known = TOKENS.find((t) => t.key === key);
  if (known) return known.label;
  return key
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");
}

/** Token values only, trimmed and never blank, so an unfilled token stays visible instead of erasing itself. */
export function tokenValues(values: BlockValues | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(values ?? {})) {
    if (typeof value === "string" && value.trim()) out[key] = value.trim();
  }
  return out;
}

/** The tokens a document still needs a value for, in reading order. */
export function missingTokens(template: PdfTemplate, values: BlockValues | undefined): string[] {
  const filled = tokenValues(values);
  return templateTokens(template).filter((token) => !filled[token]);
}

/**
 * Inserts a token where the caret is, not at the end of the block (founder, 2026-11-21). A space is added only where one
 * is needed, so `artist{{ARTIST_NAME}}` never becomes one broken field. Returns the new text and where the caret belongs.
 */
export function insertTokenAt(
  text: string,
  key: string,
  start: number,
  end = start,
): { text: string; caret: number } {
  const from = Math.max(0, Math.min(start, text.length));
  const to = Math.max(from, Math.min(end, text.length));
  const token = `{{${key}}}`;
  const before = text.slice(0, from);
  const after = text.slice(to);
  const lead = before && !/\s$/.test(before) ? " " : "";
  const trail = after && !/^\s/.test(after) ? " " : "";
  return {
    text: `${before}${lead}${token}${trail}${after}`,
    caret: from + lead.length + token.length,
  };
}

const sameWords = (a: string, b: string) =>
  a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * A preview that already prints the contract title above the page hides a leading heading block that repeats it, so the
 * title never appears twice (founder, 2026-11-21). The block itself is kept: only its repeated heading is blanked in the
 * preview, and the PDF (which has no outer title) still prints it.
 */
export function withoutRepeatedLeadingTitle(
  blocks: TemplateBlock[],
  title: string,
): TemplateBlock[] {
  if (!title.trim()) return blocks;
  const index = blocks.findIndex(
    (b) => b.kind !== "header" && !(b.kind === "signatures" && b.enabled === false),
  );
  const first = blocks[index];
  if (!first) return blocks;
  const heading =
    first.kind === "clause" ? first.heading : first.kind === "section" ? first.title : "";
  if (!heading.trim() || !sameWords(heading, title)) return blocks;
  return blocks.map((block, i) =>
    i !== index
      ? block
      : block.kind === "clause"
        ? { ...block, heading: "" }
        : block.kind === "section"
          ? { ...block, title: "" }
          : block,
  );
}

/** An unknown token anywhere in the template, named once. */
export function unknownTokens(template: PdfTemplate): string[] {
  return templateTokens(template).filter((token) => !isTokenKey(token));
}

/**
 * The line a Company Contracts card prints under its title. A saved description wins; otherwise the card says what the
 * document is made of, so a template toggled on is never a blank card with no explanation.
 */
export function contractCardSummary(
  description: string | null | undefined,
  blockCount: number,
): string {
  const written = (description ?? "").trim();
  if (written) return written;
  return `Custom template · ${blockCount} block${blockCount === 1 ? "" : "s"}`;
}

/**
 * A block or row id, never shared by two things in one template (founder, 2026-12-10). Eight random letters collide by
 * chance about once in 340,000 pairs, so a new photo block could land with the same id as the one before it — React then
 * treated the two as one box, and removing "one" removed both. Last used ids are remembered, so a repeat is redrawn.
 */
const usedIds = new Set<string>();
export const newId = () => {
  let id = "";
  do {
    id = Math.random().toString(36).slice(2, 10);
  } while (id.length < 8 || usedIds.has(id));
  usedIds.add(id);
  return id;
};

/**
 * Whether a saved copy and a freshly built copy hold the same document (founder, 2026-11-16). Two things made a plain
 * JSON compare call identical documents different: every id is generated fresh each time a built template is made, and
 * jsonb hands its keys back in its own order. Both are ignored here, so comparing only says whether the wording, the
 * fields and the blocks themselves changed.
 */
export function sameTemplateBlocks(saved: unknown, built: unknown): boolean {
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      return Object.fromEntries(
        Object.keys(record)
          .filter((key) => key !== "id")
          .sort()
          .map((key) => [key, canonical(record[key])]),
      );
    }
    return value;
  };
  return JSON.stringify(canonical(saved)) === JSON.stringify(canonical(built));
}

/** WCAG relative luminance, so the contrast check is the real formula rather than a guess. */
function luminance(hex: string): number {
  const value = hex.replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((c) => c + c)
          .join("")
      : value;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(full.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The AA formula: (lighter + 0.05) / (darker + 0.05). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The two colours of the wordmark on a header, following the logo contrast rule. */
export function headerInk(background: HeaderBackground) {
  return background === "light"
    ? { name: BRAND.black, audio: BRAND.cobalt, surface: BRAND.white }
    : { name: BRAND.white, audio: BRAND.electric, surface: BRAND.black };
}

export type PreflightCheck = { id: string; label: string; ok: boolean; detail: string };

/**
 * The bottom bar's checks. A check never blocks typing; it says what a printed page still needs, and the Save button
 * only refuses a template that failed the two things a document can't do without: a name and a header.
 */
export function preflight(template: PdfTemplate): PreflightCheck[] {
  const header = template.blocks.find((b) => b.kind === "header");
  const ink = headerInk(header && header.kind === "header" ? header.background : "light");
  const ratio = Math.min(
    contrastRatio(ink.name, ink.surface),
    contrastRatio(ink.audio, ink.surface),
  );
  const blocksOk = template.blocks.every((block) => {
    if (block.kind === "signatures" && block.enabled === false) return true;
    if (block.kind === "clause") return block.body.trim().length > 0;
    if (block.kind === "meta")
      return block.rows.length > 0 && block.rows.every((r) => r.label.trim() && r.value.trim());
    if (block.kind === "signatures")
      return block.parties.length > 0 && block.parties.every((p) => p.label.trim());
    if (block.kind === "seal") return block.label.trim().length > 0;
    if (block.kind === "fields") return block.fields.every((f) => f.label.trim());
    if (block.kind === "checkboxes") return block.options.every((o) => o.label.trim());
    if (block.kind === "section") return block.title.trim().length > 0;
    if (block.kind === "date") return formatBlockDate(block).length > 0;
    if (block.kind === "printName") return block.label.trim().length > 0;
    return true;
  });
  const unknown = unknownTokens(template);
  // A template may use the standalone Signature block instead of the SIGNATURES lines, so either one satisfies the check.
  const signed = template.blocks.some(
    (b) => b.kind === "signature" || (b.kind === "signatures" && b.enabled !== false),
  );

  return [
    {
      id: "name",
      label: "Template name",
      ok: template.name.trim().length > 0,
      detail: template.name.trim() ? template.name.trim() : "Name it before saving.",
    },
    {
      id: "header",
      label: "Brand header",
      ok: !!header,
      detail: header ? `${ink.name} on ${ink.surface}` : "A document needs the CTA header.",
    },
    { id: "contrast", label: "Logo contrast", ok: ratio >= 4.5, detail: `${ratio.toFixed(1)}:1` },
    {
      id: "blocks",
      label: "Blocks filled",
      ok: blocksOk,
      detail: blocksOk
        ? `${template.blocks.length} block${template.blocks.length === 1 ? "" : "s"}`
        : "A block still has an empty line.",
    },
    {
      id: "tokens",
      label: "Mapped variables",
      ok: unknown.length === 0,
      detail: unknown.length
        ? `Unknown: ${unknown.map((t) => `{{${t}}}`).join(", ")}`
        : "Every token is known.",
    },
    {
      id: "signature",
      label: "Signature lines",
      ok: signed,
      detail: signed ? "Ready to sign" : "No signature block yet.",
    },
  ];
}

/**
 * Save needs what a document can't do without — a name, a header — and no unknown token, because a saved template
 * with `{{NOPE}}` in it would export raw braces to a client.
 */
export function canSaveTemplate(template: PdfTemplate): boolean {
  const checks = preflight(template);
  return (["name", "header", "tokens"] as const).every((id) => checks.find((c) => c.id === id)!.ok);
}

const esc = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** What a signer (or an admin) typed into a form: text for a field, the ticked option ids for a group. */
export type BlockValues = Record<string, string | string[]>;

const answerFor = (values: BlockValues | undefined, id: string) =>
  typeof values?.[id] === "string" ? (values[id] as string) : "";
const tickedIn = (values: BlockValues | undefined, id: string) => {
  const ticked = values?.[id];
  return new Set(Array.isArray(ticked) ? ticked : []);
};

/**
 * A signing frame's fields are drawn at 16px and scaled back to the 12px this document sets, because iOS Safari zooms the
 * whole page when a focused field is under 16px and this frame is a phone's entire signing screen (founder, 2026-12-04).
 * The drawing is sized and shifted in 16px space — width, padding and height divided by the scale, the box pulled left by
 * the same margin — so the line still spans its block, at the same size, and adds no sideways scroll to a phone.
 *
 * The height is set to the old box divided by the scale and the leftover is pulled back out of the bottom margin, because
 * a scaled box keeps its unscaled height in the flow: without it every field left 7-12px of empty space under its line.
 * `box-sizing` is set because this frame has no reset of its own.
 *
 * All of that lives here, in the frame's own stylesheet (founder, 2026-12-04), so a field carries only the height for its
 * one or two lines instead of repeating this long style on every line.
 */
const FIELD_ZOOM = 0.75;
const FIELD_PAD = 4 / FIELD_ZOOM;
/** The old box for a one- or two-line field, measured in 16px space. */
const fieldBox = (lines: number) => (12 * 1.15 * lines + 8 + 1) / FIELD_ZOOM;
/** The height a field is drawn and laid out at, before the scale. */
const fieldHeight = (lines: number) => `${fieldBox(lines).toFixed(2)}px`;
/** What the scaled box leaves in the flow, pulled back out of its bottom margin. */
const fieldPull = (lines: number) => `${(-(fieldBox(lines) * (1 - FIELD_ZOOM))).toFixed(2)}px`;

/** The frame's own field styles: the drawing, the scale and the spacing, once. Only the height differs per field. */
const FIELD_STYLE = `<style>
input[data-bv],textarea[data-bv]{box-sizing:border-box;border:0;border-bottom:1px solid ${BRAND.platinum};background:transparent;width:calc(100% / ${FIELD_ZOOM});margin-left:${(-(1 / FIELD_ZOOM - 1) * 100).toFixed(2)}%;font-family:inherit;font-size:16px;color:${BRAND.black};padding:${FIELD_PAD.toFixed(2)}px 0;transform:scale(${FIELD_ZOOM});transform-origin:right top}
input[data-bv]{margin-bottom:${fieldPull(1)};vertical-align:top}
textarea[data-bv]{margin-bottom:${fieldPull(2)};resize:vertical}
</style>`;

function blockHtml(
  block: TemplateBlock,
  data: Record<string, string> = SAMPLE_DATA,
  values?: BlockValues,
  /** A signing page fills its fields in place, inside the document, instead of printing the answers only. */
  editable = false,
): string {
  if (block.kind === "signatures" && block.enabled === false) return "";
  if (block.kind === "header") {
    const ink = headerInk(block.background);
    return `<header style="background:${ink.surface};padding:40px 48px;border-bottom:3px solid ${BRAND.cobalt}">
  <div style="font-size:26px;font-weight:800;letter-spacing:-0.5px;color:${ink.name}">Came Through <span style="color:${ink.audio}">Audio</span></div>
  ${block.showTagline ? `<div style="margin-top:8px;font-size:10px;letter-spacing:3px;color:${ink.audio}">${TAGLINE}</div>` : ""}
</header>`;
  }
  if (block.kind === "meta") {
    return `<section style="padding:28px 48px 0">
  <h2 style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.cobalt};margin:0 0 12px">${esc(fillTokens(block.heading, data))}</h2>
  <table style="width:100%;border-collapse:collapse;font-size:13px">
    ${block.rows.map((r) => `<tr><th style="text-align:left;width:38%;padding:8px 0;border-bottom:1px solid ${BRAND.platinum};font-weight:600;color:${BRAND.black}">${esc(fillTokens(r.label, data))}</th><td style="padding:8px 0;border-bottom:1px solid ${BRAND.platinum};color:${BRAND.black}">${esc(fillTokens(r.value, data))}</td></tr>`).join("\n    ")}
  </table>
</section>`;
  }
  if (block.kind === "clause") {
    return `<section style="padding:24px 48px 0">
  ${block.heading.trim() ? `<h2 style="font-size:15px;color:${BRAND.black};margin:0 0 8px">${esc(fillTokens(block.heading, data))}</h2>` : ""}
  <p style="font-size:13px;line-height:1.7;color:${BRAND.black};margin:0">${esc(fillTokens(block.body, data)).replace(/\n/g, "<br>")}</p>
  ${block.help ? `<p style="font-size:11px;line-height:1.6;color:${BRAND.black};opacity:0.7;margin:8px 0 0;border-left:2px solid ${BRAND.platinum};padding-left:10px">${esc(fillTokens(block.help, data))}</p>` : ""}
</section>`;
  }
  if (block.kind === "signatures") {
    return `<section style="padding:32px 48px 0">
  <h2 style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.cobalt};margin:0 0 18px">${esc(fillTokens(block.heading, data))}</h2>
  ${block.parties.map((p) => `<div style="margin-bottom:22px"><div style="border-bottom:1px solid ${BRAND.black};height:28px"></div><div style="font-size:11px;color:${BRAND.black};opacity:0.7;margin-top:6px">${esc(fillTokens(p.label, data))}</div></div>`).join("\n  ")}
</section>`;
  }
  if (block.kind === "section") {
    return `<section style="page-break-before:always;padding:34px 48px 0">
  ${block.title.trim() ? `<h2 style="font-size:18px;color:${BRAND.black};margin:0;padding-bottom:10px;border-bottom:2px solid ${BRAND.platinum}">${esc(fillTokens(block.title, data))}</h2>` : ""}
  ${block.subtitle ? `<p style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${BRAND.cobalt};margin:8px 0 0">${esc(fillTokens(block.subtitle, data))}</p>` : ""}
</section>`;
  }
  if (block.kind === "fields") {
    return `<section style="padding:24px 48px 0">
  <h2 style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.cobalt};margin:0 0 12px">${esc(fillTokens(block.heading, data))}</h2>
  ${block.fields
    .map((f) => {
      const answer = answerFor(values, f.id);
      // The frame's stylesheet draws, scales and spaces the field; the field itself sets only the height for its lines.
      const field = editable
        ? f.type === "textarea"
          ? `<textarea data-bv="${esc(f.id)}" rows="2" style="height:${fieldHeight(2)}">${esc(answer)}</textarea>`
          : `<input data-bv="${esc(f.id)}" value="${esc(answer)}" aria-label="${esc(f.label)}" style="height:${fieldHeight(1)}" />`
        : `<div style="border-bottom:1px solid ${BRAND.platinum};min-height:${f.type === "textarea" ? 44 : 24}px;font-size:12px;color:${BRAND.black};padding-top:4px">${esc(answer)}</div>`;
      return `<div style="margin-bottom:14px"><div style="font-size:11px;font-weight:600;color:${BRAND.black}">${esc(fillTokens(f.label, data))}${f.required ? " *" : ""}</div>${field}</div>`;
    })
    .join("\n  ")}
</section>`;
  }
  if (block.kind === "checkboxes") {
    return `<section style="padding:24px 48px 0">
  <h2 style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.cobalt};margin:0 0 10px">${esc(fillTokens(block.heading, data))}</h2>
  ${block.options
    .map((o) =>
      editable
        ? `<label style="display:flex;gap:8px;align-items:center;font-size:12px;color:${BRAND.black};margin:6px 0"><input type="${block.mode === "single" ? "radio" : "checkbox"}" name="g-${esc(block.id)}" data-bg="${esc(block.id)}" value="${esc(o.id)}"${tickedIn(values, block.id).has(o.id) ? " checked" : ""} />${esc(fillTokens(o.label, data))}</label>`
        : `<div style="font-size:12px;color:${BRAND.black};margin:6px 0">${tickedIn(values, block.id).has(o.id) ? "☑" : "☐"}&nbsp;&nbsp;${esc(fillTokens(o.label, data))}</div>`,
    )
    .join("\n  ")}
</section>`;
  }
  if (block.kind === "date") {
    return `<section style="padding:26px 48px 0">
  ${block.label.trim() ? `<div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.cobalt};margin-bottom:6px">${esc(fillTokens(block.label, data))}</div>` : ""}
  <div style="font-size:19px;font-weight:700;color:${BRAND.black}">${esc(formatBlockDate(block) || "—")}</div>
</section>`;
  }
  if (block.kind === "printName") {
    const printed = fillTokens("{{PRINT_LEGAL_NAME}}", data);
    const value = printed === "{{PRINT_LEGAL_NAME}}" ? "" : printed;
    return `<section style="padding:26px 48px 0">
  <div style="font-size:11px;font-weight:600;color:${BRAND.black};margin-bottom:6px">${esc(fillTokens(block.label, data))}</div>
  <div style="border-bottom:1px solid ${BRAND.black};min-height:26px;padding:4px 0 5px;font-size:13px;color:${BRAND.black}">${esc(value)}</div>
</section>`;
  }
  // The picture in an HTML copy of the document (founder, 2026-12-10): shown at the width the studio picked.
  if (block.kind === "photo") {
    if (!block.url.trim() && !block.caption.trim()) return "";
    const width = block.size === "small" ? "30%" : block.size === "half" ? "50%" : "100%";
    return `<section style="padding:26px 48px 0">
  ${block.url.trim() ? `<img src="${esc(block.url.trim())}" alt="${esc(fillTokens(block.caption, data))}" style="display:block;width:${width};max-height:320px;object-fit:contain" />` : ""}
  ${block.caption.trim() ? `<div style="margin-top:6px;font-size:11px;color:${BRAND.black};opacity:0.7">${esc(fillTokens(block.caption, data))}</div>` : ""}
</section>`;
  }
  if (block.kind === "signature") {
    const who = block.role === "recipient" ? "Recipient" : "Company representative";
    return `<section style="padding:30px 48px 0">
  <h2 style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.cobalt};margin:0 0 10px">${esc(fillTokens(block.heading, data))}</h2>
  <div style="display:flex;gap:24px">
    <div style="flex:2"><div style="border-bottom:1px solid ${BRAND.black};height:34px"></div><div style="font-size:10px;color:${BRAND.black};opacity:0.7;margin-top:5px">${who} signature</div></div>
    ${block.showDate ? `<div style="flex:1"><div style="border-bottom:1px solid ${BRAND.black};height:34px"></div><div style="font-size:10px;color:${BRAND.black};opacity:0.7;margin-top:5px">Date</div></div>` : ""}
  </div>
</section>`;
  }
  const metal = block.tier === "gold" ? BRAND.gold : BRAND.platinum;
  const mark = block.art
    ? `<img src="${SEAL_ART[block.art]}" alt="${esc(fillTokens(block.label, data))}" width="96" height="96" style="display:block;width:96px;height:96px;object-fit:contain" />`
    : `<div style="display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;border:2px solid ${metal};border-radius:50%;width:96px;height:96px;padding:12px;text-align:center;font-size:11px;font-weight:700;letter-spacing:1px;color:${BRAND.black}">${esc(fillTokens(block.label, data))}</div>`;
  return `<section style="padding:28px 48px 0">
  ${mark}
  <div style="font-size:10px;letter-spacing:2px;color:${BRAND.black};opacity:0.65;margin-top:8px">CTA CERTIFICATION · ${block.tier.toUpperCase()}</div>
</section>`;
}

/**
 * The starters (founder, 2026-11-15): a clean split sheet, an executive agreement and a certificate, followed by the
 * producer paperwork (founder, 2026-12-09). They are ordinary templates once added, so an admin edits a copy rather
 * than a special case.
 */
export function starterPresets(): PdfTemplate[] {
  const built: PdfTemplate[] = [
    {
      name: "Standard Track Split Sheet",
      tier: "standard",
      blocks: [
        { id: newId(), kind: "header", background: "light", showTagline: true },
        {
          id: newId(),
          kind: "meta",
          heading: "Release details",
          rows: [
            { id: newId(), label: "Track", value: "{{TRACK_TITLE}}" },
            { id: newId(), label: "Artist", value: "{{ARTIST_NAME}}" },
            { id: newId(), label: "ISRC", value: "{{ISRC_CODE}}" },
            { id: newId(), label: "Release date", value: "{{RELEASE_DATE}}" },
          ],
        },
        {
          id: newId(),
          kind: "clause",
          heading: "Writers and splits",
          body: "{{LEGAL_NAME}} ({{PRO_NAME}}, IPI {{IPI_NUMBER}}) receives {{ROYALTY_SPLIT_PCT}} of the writer share of {{TRACK_TITLE}}. Each writer confirms the share above is the whole agreement between them.",
          help: "A split sheet records who owns the song, not who recorded it. Every writer signs the same percentages.",
        },
        {
          id: newId(),
          kind: "signatures",
          heading: "Signatures",
          parties: [
            { id: newId(), label: "{{ARTIST_NAME}} · artist" },
            { id: newId(), label: "{{PRODUCER}} · producer" },
          ],
        },
      ],
    },
    {
      name: "Exclusive Distribution Agreement",
      tier: "platinum",
      blocks: [
        { id: newId(), kind: "header", background: "dark", showTagline: true },
        {
          id: newId(),
          kind: "meta",
          heading: "Agreement parties",
          rows: [
            { id: newId(), label: "Artist", value: "{{ARTIST_NAME}}" },
            { id: newId(), label: "Legal name", value: "{{LEGAL_NAME}}" },
            { id: newId(), label: "Label", value: "{{LABEL_NAME}}" },
            { id: newId(), label: "Track", value: "{{TRACK_TITLE}}" },
            { id: newId(), label: "Release date", value: "{{RELEASE_DATE}}" },
          ],
        },
        {
          id: newId(),
          kind: "clause",
          heading: "Exclusive term",
          body: "{{ARTIST_NAME}} grants {{LABEL_NAME}} the exclusive right to distribute {{TRACK_TITLE}} (ISRC {{ISRC_CODE}}, UPC {{UPC_CODE}}) for the term agreed below. Both parties keep a signed copy.",
          help: "Exclusive means no other distributor may release this recording during the term.",
        },
        {
          id: newId(),
          kind: "clause",
          heading: "Royalties",
          body: "Royalties are paid on net receipts at the split recorded on the attached split sheet: {{ROYALTY_SPLIT_PCT}} to {{ARTIST_NAME}}.",
          help: "Net receipts are what the stores pay after their own share, before any advance is recouped.",
        },
        {
          id: newId(),
          kind: "signatures",
          heading: "Signed by",
          parties: [
            { id: newId(), label: "{{ARTIST_NAME}} · artist" },
            { id: newId(), label: "{{LABEL_NAME}} · label" },
          ],
        },
        { id: newId(), kind: "seal", tier: "platinum", label: "CTA" },
      ],
    },
    {
      name: "Official Streaming Milestone Certificate",
      tier: "gold",
      blocks: [
        { id: newId(), kind: "header", background: "dark", showTagline: true },
        {
          id: newId(),
          kind: "meta",
          heading: "Awarded for",
          rows: [
            { id: newId(), label: "Track", value: "{{TRACK_TITLE}}" },
            { id: newId(), label: "Artist", value: "{{ARTIST_NAME}}" },
            { id: newId(), label: "Tier", value: "{{CERTIFICATION_TIER}}" },
            { id: newId(), label: "Date", value: "{{RELEASE_DATE}}" },
          ],
        },
        {
          id: newId(),
          kind: "clause",
          heading: "Certification",
          body: "This certifies that {{TRACK_TITLE}} by {{ARTIST_NAME}} reached the {{CERTIFICATION_TIER}} milestone. Issued by Came Through Audio, your first stop before distribution.",
          help: "Certificates name the milestone and the date it was reached; they are issued by the company, not by a store.",
        },
        { id: newId(), kind: "seal", tier: "gold", label: "{{CERTIFICATION_TIER}}" },
        {
          id: newId(),
          kind: "signatures",
          heading: "Issued by",
          parties: [{ id: newId(), label: "Came Through Audio · authorised signatory" }],
        },
      ],
    },
  ];
  return [...built, ...producerPaperPresets()];
}

/**
 * The producer paperwork (founder, 2026-12-09): the Exclusive Producer Agreement that signs a producer to CTA, and the
 * four beat licenses CTA issues under it. They are ordinary templates once added, so a copy is edited in the studio
 * rather than a special case. Every cap, term, split and placeholder below is the founder's own draft wording, and
 * each document carries the same note that an attorney should review it before it is signed.
 */
const REVIEW_NOTE =
  "Working template, not legal advice. Have a Georgia entertainment attorney review this before signing.";

/** One clause block with a fresh id, so a document reads as its own terms. */
function clauseBlock(heading: string, body: string, help = ""): TemplateBlock {
  return { id: newId(), kind: "clause", heading, body, help };
}

/**
 * The producer delivery deal, kept in one place (founder, 2026-12-09): the Exclusive Producer Agreement and all four
 * beat licenses quote these same sentences, so the contract a producer signs and the license an artist signs can never
 * state different numbers. Every value is the founder's own draft, not a settled entitlement.
 */
const PRODUCER_DELIVERY = {
  minimum: "2 Beats a month",
  pace: "1–2 Beats a week",
  renewalNotice: "30 days",
  quietPeriod: "6 months",
} as const;

/** What Producer owes CTA each month, word for word, on both sides of the deal. */
function deliveryBody(): string {
  return `Producer delivers at least ${PRODUCER_DELIVERY.minimum} to CTA. ${PRODUCER_DELIVERY.pace} is the expected pace, so the monthly minimum is a floor, not a cap. Each Beat comes with tracked-out stems (24-bit/44.1kHz WAV), a mixed 2-track WAV, and a sample/loop disclosure log.`;
}

/** What delivery earns Producer: renewal, a bigger split above the minimum, and a pause rather than a penalty. */
function renewalSplitBody(): string {
  return `Delivery is tied to what Producer gains, not to a penalty.\n• Renewal — meeting the monthly minimum keeps Producer in good standing, and CTA renews the arrangement unless it gives ${PRODUCER_DELIVERY.renewalNotice}’ notice.\n• Bigger split — a Beat delivered above the monthly minimum carries a license-fee split of [Split] in Producer’s favour, agreed in writing before the fee is quoted.\n• Shortfall — a month below the minimum does not end the agreement or a license already issued. It pauses new exclusive signings for Producer until delivery resumes.`;
}

/** When exclusivity on a Beat ends, so the producer's contract and the artist's license say the same thing. */
function quietPeriodBody(): string {
  return `Exclusivity on a Beat ends when the Beat stays quiet. If no vocal Derivative Master is released within ${PRODUCER_DELIVERY.quietPeriod} of the effective date (the Quiet Period), CTA may license the Beat to others again, and the artist keeps a non-exclusive license for that 1 song on the same terms. A written extension agreed before the Quiet Period ends keeps the exclusivity in place. Where a Beat license states its own Hold Window, that window applies and this Quiet Period does not shorten it. CTA’s permanent ownership of the Instrumental Master is unaffected.`;
}

/**
 * The terms every CTA beat license shares (founder, 2026-12-09). They are written into each license instead of kept on
 * one shared page, because a license sent to an artist on its own has to stand on its own.
 */
function beatSharedTerms(): TemplateBlock[] {
  return [
    clauseBlock(
      "Parties",
      "Came Through Audio, LLC (“CTA”), administering for its exclusive producer {{PRODUCER}} (“Producer”, IPI {{IPI_NUMBER}}), and {{LEGAL_NAME}} p/k/a {{ARTIST_NAME}} (“Artist”).",
      REVIEW_NOTE,
    ),
    clauseBlock(
      "Permanent CTA master and sync",
      "CTA permanently owns 100% of the standalone Instrumental Master (no reversion) and holds exclusive worldwide rights to license the bare Beat for commercials, apps, games, film, and TV without Artist’s approval or payment. Artist cannot license or release the bare Beat.",
    ),
    clauseBlock(
      "Internal producer settlement",
      "CTA accounts to Producer under their Exclusive Producer Agreement (50/50 on instrumental sync net); Artist owes nothing extra beyond the license fee and the registrations below.",
    ),
    clauseBlock("Producer delivery", deliveryBody()),
    clauseBlock("Delivery, renewal and split", renewalSplitBody()),
    clauseBlock("Quiet period: exclusivity ends", quietPeriodBody()),
    clauseBlock(
      "Songwriting and publishing",
      "The finished vocal song splits 50% lyrics (Artist) / 50% music (Producer Writer’s Share + CTA Publisher’s Share). Artist registers these shares with Artist’s PRO and The MLC before release.",
    ),
    clauseBlock(
      "Vocal sync",
      "Syncing the vocal song (Derivative Master) requires written sign-off from both Artist and CTA.",
    ),
    clauseBlock("Prohibited uses", "No resale, sub-licensing, or AI model training."),
    clauseBlock(
      "Credit and law",
      "Credit “Prod. by {{PRODUCER}} (Came Through Audio)”. Georgia law; venue in [County], Georgia.",
    ),
  ];
}

/** The beat, the fee and the files, as the grid a license opens with. */
function beatLicenseHead(files: string): TemplateBlock {
  return {
    id: newId(),
    kind: "meta",
    heading: "Beat and fee",
    rows: [
      { id: newId(), label: "Beat", value: "{{TRACK_TITLE}}" },
      { id: newId(), label: "Fee", value: "$[Amount]" },
      { id: newId(), label: "Files", value: files },
      { id: newId(), label: "Effective date", value: "[Date]" },
    ],
  };
}

/** A beat license: the brand header, its own terms, the shared terms, and the two lines it is signed on. */
function beatLicense(
  name: string,
  tier: TemplateTier,
  files: string,
  terms: TemplateBlock[],
): PdfTemplate {
  return {
    name,
    tier,
    blocks: [
      { id: newId(), kind: "header", background: "light", showTagline: true },
      beatLicenseHead(files),
      ...beatSharedTerms(),
      ...terms,
      {
        id: newId(),
        kind: "signatures",
        heading: "Signed by",
        parties: [
          { id: newId(), label: "Came Through Audio, LLC · company" },
          { id: newId(), label: "{{ARTIST_NAME}} · artist" },
        ],
      },
    ],
  };
}

export function producerPaperPresets(): PdfTemplate[] {
  return [
    {
      name: "Exclusive Producer Agreement",
      tier: "platinum",
      blocks: [
        { id: newId(), kind: "header", background: "dark", showTagline: true },
        {
          id: newId(),
          kind: "meta",
          heading: "Agreement parties",
          rows: [
            { id: newId(), label: "Effective date", value: "[Date]" },
            { id: newId(), label: "Company", value: "Came Through Audio, LLC · [Georgia Address]" },
            { id: newId(), label: "Producer", value: "{{LEGAL_NAME}} p/k/a {{PRODUCER}}" },
            { id: newId(), label: "Producer IPI", value: "{{IPI_NUMBER}}" },
            { id: newId(), label: "Producer PRO", value: "{{PRO_NAME}}" },
          ],
        },
        clauseBlock(
          "How a $10,000 one-stop instrumental sync splits",
          "Instrumental Master side · $5,000 gross — CTA keeps $2,500, Producer gets $2,500.\nComposition side (Publisher’s Share) · $5,000 gross — CTA keeps $2,500, Producer gets $2,500.\nTotal direct payout · $10,000 gross — CTA keeps $5,000, Producer gets $5,000.\n\nPRO backend performance royalties pay separately: Producer collects 100% of the Writer’s Share directly; CTA collects 100% of the Publisher’s Share.",
          REVIEW_NOTE,
        ),
        clauseBlock(
          "1. Exclusive engagement",
          "During the Term, Producer signs exclusively to CTA as a producer and may not sign a producer, production, or label agreement with another record label. Every Beat created during the Term is delivered to CTA with the files listed in Clause 8.",
        ),
        clauseBlock(
          "2. Permanent instrumental master ownership (no reversion)",
          "CTA owns 100% of the copyright in each Instrumental Master worldwide, in perpetuity, as a work made for hire (and, if not deemed one, by present assignment). Ownership never reverts to Producer—even if a Beat earns $0, goes unused, or the Term ends.",
        ),
        clauseBlock(
          "3. Composition and publishing split",
          "For each instrumental composition:\n• Writer’s Share: Producer keeps 100% of the Writer’s Share (50% of total composition royalties), paid directly by Producer’s PRO ({{PRO_NAME}}).\n• Publisher’s Share: Producer assigns 100% of the Publisher’s Share (50% of total composition royalties) to CTA in perpetuity.\n• When an artist adds vocals, the music side defaults to 50% of the finished song (lyrics take 50%), keeping the same Writer/Publisher split on the music side.",
        ),
        clauseBlock(
          "4. Administration and one-stop sync",
          "CTA holds exclusive worldwide rights to quote, clear, and issue One-Stop sync licenses for any Beat (commercials, apps, games, film, TV), including clearing Producer’s Writer’s Share for sync. CTA will not grant free syncs to CTA affiliates without Producer’s written consent.",
        ),
        clauseBlock(
          "5. Sync splits, beat fees and accounting",
          "• Default sync allocation: for One-Stop instrumental syncs, CTA allocates gross sync fees 50% Instrumental Master / 50% Composition unless the buyer’s license specifies another split.\n• Instrumental Master sync net: split 50% CTA / 50% Producer.\n• Composition sync net: split 50% CTA / 50% Producer.\n• Permitted deductions only: “Net” means gross received minus third-party payment fees, unaffiliated sub-publisher/sync-agent commissions, and pre-approved third-party sample clearances — no CTA staff, rent, software, or general overhead.\n• PRO backend separation: sync splits cover upfront sync fees only; backend broadcast/streaming performance royalties pay through PROs under Section 3.\n• Non-sync master income: streaming or other standalone Instrumental Master net splits [e.g., 50% CTA / 50% Producer].\n• Beat license fees: upfront artist license fees split [e.g., 50% CTA / 50% Producer] after payment-processing fees.\n• Statements: quarterly statements, copies of sync fee summaries, and payouts issue within 45 days after quarter-end; Producer may audit once per year on 30 days’ notice.",
        ),
        clauseBlock(
          "6. Samples, loops and AI",
          "Producer warrants every Beat is original and free of uncleared samples, restricted pack audio, or unauthorized AI-cloned vocals/masters. Co-producers and third-party loops require written clearance before delivery. Producer indemnifies CTA for third-party claims caused by a breach.",
        ),
        clauseBlock(
          "7. Credit",
          "CTA will require licensees to credit “Prod. by {{PRODUCER}} (Came Through Audio)” where credits appear. Third-party omission is not a breach if CTA uses reasonable efforts to fix it.",
        ),
        clauseBlock("8. Beat delivery and what it earns", `${deliveryBody()}\n\n${renewalSplitBody()}`),
        clauseBlock("9. Quiet period: exclusivity ends", quietPeriodBody()),
        clauseBlock(
          "10. Term and survival",
          `Initial term is [12 months], auto-renewing unless canceled on ${PRODUCER_DELIVERY.renewalNotice}’ notice. Exclusivity ends when the Term ends; CTA’s permanent master ownership, publisher share, sync rights, splits, and warranties survive forever.`,
        ),
        clauseBlock("11. Governing law", "Georgia law; venue in [County], Georgia."),
        {
          id: newId(),
          kind: "signatures",
          heading: "Signed by",
          parties: [
            { id: newId(), label: "Came Through Audio, LLC · company" },
            { id: newId(), label: "{{PRODUCER}} · producer" },
          ],
        },
      ],
    },
    beatLicense("Non-Exclusive Beat License", "standard", "MP3, 24-bit WAV, stems", [
      clauseBlock(
        "1. Grant",
        "Worldwide, non-exclusive license to record vocals over the Beat for 1 vocal song (“Derivative Master”). CTA may license the Beat to others.",
      ),
      clauseBlock(
        "2. Usage",
        "Unlimited audio streams, music videos, radio spins, and paid live shows during the Term.",
      ),
      clauseBlock("3. Term", "10 years; rights end at expiration unless renewed."),
      clauseBlock(
        "4. Master and Content ID",
        "Artist owns no rights in the Instrumental Master. Content ID, Meta Rights Manager, and audio fingerprinting are prohibited.",
      ),
    ]),
    beatLicense("Limited Non-Exclusive Beat License", "standard", "MP3 / WAV", [
      clauseBlock(
        "1. Grant",
        "Worldwide, non-exclusive license to record vocals over the Beat for 1 vocal song (“Derivative Master”). CTA may license the Beat to others.",
      ),
      clauseBlock(
        "2. Caps",
        "Up to 150,000 audio streams, 1 music video, and 25 paid live shows. No stems unless upgraded.",
      ),
      clauseBlock(
        "3. Cap enforcement",
        "Hitting any cap requires upgrading (paying the price difference while offered) or taking the release down within 10 business days.",
      ),
      clauseBlock("4. Term", "3 years, or until a cap is hit, whichever comes first."),
      clauseBlock(
        "5. Master and Content ID",
        "Artist owns no rights in the Instrumental Master. Content ID, Meta Rights Manager, and audio fingerprinting are prohibited.",
      ),
    ]),
    beatLicense("Exclusive Beat License", "gold", "MP3, 24-bit WAV, stems", [
      clauseBlock(
        "1. Grant and lockout",
        "Upon cleared payment, CTA stops issuing new beat licenses for the Beat. Prior non-exclusive licenses remain valid until expiration.",
      ),
      clauseBlock(
        "2. Derivative Master ownership",
        "Artist owns the vocal Derivative Master in perpetuity; CTA’s permanent ownership and sync rights in the standalone Instrumental Master never transfer or revert.",
      ),
      clauseBlock(
        "3. Usage",
        "Unlimited audio streams, music videos, radio spins, and paid live shows.",
      ),
      clauseBlock(
        "4. Content ID",
        "Artist may fingerprint only the vocal Derivative Master and must release claims against CTA’s instrumental syncs within 5 business days.",
      ),
      clauseBlock(
        "5. No bare-beat use",
        "Artist may not release, sell, or sync the instrumental by itself.",
      ),
    ]),
    beatLicense("Limited Exclusive Beat License", "gold", "MP3, 24-bit WAV, stems", [
      clauseBlock(
        "1. Hold window",
        "Upon cleared payment, CTA stops issuing new beat licenses for 3 years (“Hold Window”). Prior non-exclusive licenses remain valid until expiration.",
      ),
      clauseBlock(
        "2. Caps",
        "Up to 1,000,000 audio streams, 2 music videos, and 50 paid live shows during the Hold Window.",
      ),
      clauseBlock(
        "3. Derivative Master boundary",
        "Artist owns the vocal Derivative Master during the Hold Window for that 1 song within the caps. CTA’s permanent ownership and sync rights in the standalone Instrumental Master are unaffected.",
      ),
      clauseBlock(
        "4. End of the hold window",
        "Before the Hold Window ends (or a cap is hit), Artist may convert to Exclusive by paying $[Buyout Difference]. Otherwise, exclusivity ends, CTA may re-license the Beat, and Artist continues under Non-Exclusive rules.",
      ),
      clauseBlock("5. Content ID", "Prohibited during the Hold Window."),
    ]),
  ];
}

/**
 * A standalone branded document, with the sample release filled in — what the preview shows, as a file. A real agreement
 * passes the contract's own values (an empty map keeps its `{{TOKEN}}`s visible, so a placeholder is never filled with
 * somebody else's song).
 */
export function templateToHtml(
  template: PdfTemplate,
  data: Record<string, string> = SAMPLE_DATA,
  values?: BlockValues,
  editable = false,
): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(template.name)}</title>
<style>@page{size:Letter;margin:0}body{margin:0;background:${BRAND.platinum};font-family:Helvetica,Arial,sans-serif}main{background:${BRAND.white};max-width:816px;margin:24px auto;padding-bottom:48px}</style>${editable ? `\n${FIELD_STYLE}` : ""}
</head><body><main>
${template.blocks.map((block) => blockHtml(block, data, values, editable)).join("\n")}
<footer style="margin:40px 48px 0;border-top:1px solid ${BRAND.platinum};padding-top:12px;font-size:9px;letter-spacing:2px;color:${BRAND.black};opacity:0.65">CAME THROUGH AUDIO · ${TAGLINE}</footer>
  </main></body></html>`;
}

/**
 * The same document, filling in as it is read (founder, 2026-11-16): the fields and choice groups become real inputs, and a
 * small script inside the frame reports every change to the page around it. It runs in a sandbox with no access to the
 * app — it can only post a message — so a template's own markup can never reach the signed-in page.
 */
export function templateToSigningHtml(
  template: PdfTemplate,
  data: Record<string, string> = SAMPLE_DATA,
  values?: BlockValues,
): string {
  const html = templateToHtml(template, data, values, true);
  const script =
    '<script>(function(){function collect(){var out={};document.querySelectorAll("[data-bv]").forEach(function(el){out[el.getAttribute("data-bv")]=el.value;});document.querySelectorAll("[data-bg]").forEach(function(el){var k=el.getAttribute("data-bg");if(!out[k])out[k]=[];if(el.checked)out[k].push(el.value);});parent.postMessage({type:"cta-block-values",values:out},"*");}document.addEventListener("input",collect);document.addEventListener("change",collect);collect();})();</script>';
  return html.replace("</body>", `${script}</body>`);
}
