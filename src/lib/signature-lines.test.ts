import { describe, expect, it } from "vitest";
import {
  signatureLine,
  signatureRows,
  withCompanySignatureLine,
  type SignatureLine,
  type TemplateBlock,
} from "./pdf-templates";

/**
 * A company agreement stores the Company party first and the participant second, while a template's signature lines
 * are written in the author's own order. Pairing them by array position put the founder's signature on the
 * participant's line and left the company with none (founder, 2026-12-01), so these tests pin the pairing by name.
 */
const line = (id: string, label: string) => ({ id, label });
const signed = (name: string, role: string, company = false): SignatureLine => ({
  name,
  signedAt: "2026-12-01T20:00:00Z",
  role,
  company,
});
const QUI = signed("Qui-Ona Peterson", "Company", true);
const BILLY = signed("Hu$tlemann The O.G.", "Recipient");

describe("signature lines find their signer", () => {
  it("keeps the company off the participant's line when the template drew only one", () => {
    const rows = signatureRows([line("a", "{{ARTIST_NAME}} · artist")], [QUI, BILLY]);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.signer?.name).toBe(BILLY.name);
    expect(rows[1]!.signer?.name).toBe(QUI.name);
    expect(rows[1]!.label).toContain("Company");
  });

  it("puts each signer on their own line when the template names both", () => {
    const rows = signatureRows(
      [line("a", "{{ARTIST_NAME}} · artist"), line("b", "Came Through Audio, LLC · Company")],
      [QUI, BILLY],
    );
    expect(rows.map((row) => row.signer?.name)).toEqual([BILLY.name, QUI.name]);
    expect(rows).toHaveLength(2);
  });

  it("prints a signer once when the page passes them twice (founder, 2026-12-10)", () => {
    // A testimonial release showed every signature twice, because the same person was passed for two sets of lines.
    const rows = signatureRows(
      [line("a", "Recipient signature"), line("b", "Recipient")],
      [BILLY, BILLY],
    );
    expect(rows.filter((row) => row.signer?.name === BILLY.name)).toHaveLength(1);
    expect(rows).toHaveLength(2);
  });

  it("prints the signer's legal name under the line, keeping the line's own word", () => {
    const rows = signatureRows(
      [line("a", "{{ARTIST_NAME}} · artist")],
      [{ ...BILLY, legalName: "William T. Smith" }],
    );
    expect(rows[0]!.label).toBe("William T. Smith · artist");
    expect(rows[0]!.label).not.toContain("Hu$tlemann");
  });

  it("prints the legal name on a line that names no role", () => {
    const rows = signatureRows(
      [line("a", "Name · signature")],
      [{ ...BILLY, legalName: "William T. Smith" }],
    );
    expect(rows[0]!.label).toBe("William T. Smith · signature");
  });

  it("falls back to the name on record when no legal name is filled", () => {
    const rows = signatureRows([line("a", "{{ARTIST_NAME}} · artist")], [BILLY]);
    expect(rows[0]!.label).toBe("Hu$tlemann The O.G. · artist");
  });

  it("never hands the company a line labelled for somebody else", () => {
    const rows = signatureRows([line("a", "{{ARTIST_NAME}} · artist")], [QUI]);
    expect(rows[0]!.signer).toBeNull();
    expect(rows[1]!.signer?.name).toBe(QUI.name);
  });

  it("still fills a line that names nobody, in party order", () => {
    const rows = signatureRows(
      [line("a", "Name · signature"), line("b", "Name · signature")],
      [QUI, BILLY],
    );
    expect(rows.map((row) => row.signer?.name)).toEqual([BILLY.name, QUI.name]);
  });

  it("leaves a line blank rather than inventing a signer", () => {
    const rows = signatureRows([line("a", "{{ARTIST_NAME}} · artist")], [null]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.signer).toBeNull();
  });

  it("gives every signer a line, however many the template drew", () => {
    const rows = signatureRows(
      [line("a", "{{ARTIST_NAME}} · artist")],
      [QUI, BILLY, signed("Jordan Lee", "Producer")],
    );
    expect(rows.filter((row) => row.signer)).toHaveLength(3);
    expect(rows.every((row) => !!row.label.trim())).toBe(true);
  });
});

describe("signatureLine", () => {
  const company = "Came Through Audio, LLC · Company representative";

  it("knows the company from its role, on a page that carries no owner flag", () => {
    const line = signatureLine(
      {
        name: "Qui-Ona Peterson",
        role: "Company",
        signedAt: "2026-12-01T20:00:00Z",
        signatureName: "Qui-Ona Peterson",
      },
      company,
    );
    expect(line.company).toBe(true);
    expect(line.label).toBe(company);
  });

  it("falls back to the name they typed, never to the role word", () => {
    const line = signatureLine(
      {
        legalName: "  ",
        role: "Recipient",
        signedAt: "2026-12-01T18:00:00Z",
        signatureName: "William T. Smith",
      },
      company,
    );
    expect(line.legalName).toBe("William T. Smith");
    expect(line.label).toBe("William T. Smith · Recipient");
  });

  it("labels a participant with their own name and role", () => {
    const line = signatureLine(
      {
        name: "Hu$tlemann The O.G.",
        role: "Recipient",
        isOwner: false,
        signedAt: "2026-12-01T18:00:00Z",
        signatureName: "Hu$tlemann The O.G.",
      },
      company,
    );
    expect(line.company).toBe(false);
    expect(line.label).toBe("Hu$tlemann The O.G. · Recipient");
  });
});

describe("the company is found by its owner flag", () => {
  const COMPANY = "Came Through Audio, LLC · Company representative";
  // The founder's own company party on 2026-12-01 read "Founder & CEO", so a role-only check read it as a participant
  // and put that signature on the artist's line — the page carries the flag from the database for exactly this.
  const titled = signatureLine(
    {
      name: "Qui-Ona Peterson",
      role: "Founder & CEO",
      isOwner: true,
      signedAt: "2026-12-01T15:33:08Z",
      signatureName: "Qui-Ona Peterson",
    },
    COMPANY,
  );

  it("reads a company party whose role is a title", () => {
    expect(titled.company).toBe(true);
    expect(titled.label).toBe(COMPANY);
  });

  it("keeps a titled company off the participant's line", () => {
    const rows = signatureRows(
      [line("a", "{{ARTIST_NAME}} · artist"), line("b", "Came Through Audio, LLC · Company")],
      [titled, BILLY],
    );
    expect(rows.map((row) => row.signer?.name)).toEqual([BILLY.name, titled.name]);
  });

  it("gives a titled company its own line when the template drew none", () => {
    const rows = signatureRows([line("a", "{{ARTIST_NAME}} · artist")], [titled, BILLY]);
    expect(rows[0]!.signer?.name).toBe(BILLY.name);
    expect(rows[1]!.signer?.name).toBe(titled.name);
    expect(rows[1]!.label).toBe(COMPANY);
  });
});

describe("withCompanySignatureLine", () => {
  const signatures = (labels: string[]): TemplateBlock => ({
    id: "sig",
    kind: "signatures",
    heading: "Signatures",
    parties: labels.map((label, index) => ({ id: `p${index}`, label })),
  });
  const company = "Came Through Audio, LLC · Company representative";

  it("adds the company's line to the template's own signature block", () => {
    const blocks = withCompanySignatureLine([signatures(["{{ARTIST_NAME}} · artist"])], company);
    const block = blocks[0]!;
    if (block.kind !== "signatures") throw new Error("expected a signature block");
    expect(block.parties.map((party) => party.label)).toEqual([
      "{{ARTIST_NAME}} · artist",
      company,
    ]);
  });

  it("leaves a template that already has a company line exactly as it is", () => {
    const before = [signatures(["Company", "{{ARTIST_NAME}} · artist"])];
    expect(withCompanySignatureLine(before, company)).toBe(before);
  });

  it("adds a signature block when the template has none at all", () => {
    const blocks = withCompanySignatureLine(
      [{ id: "c1", kind: "clause", heading: "Term", body: "One year.", help: "" }],
      company,
    );
    const added = blocks.find((block) => block.kind === "signatures");
    expect(added?.kind).toBe("signatures");
  });
});
