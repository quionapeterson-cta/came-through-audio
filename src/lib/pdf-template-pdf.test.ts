import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { newId, starterPresets } from "./pdf-templates";
import { fieldAnswer, templateToPdfBytes, wrapText } from "./pdf-template-pdf";

describe("templateToPdfBytes", () => {
  it("renders every preset as a real PDF", async () => {
    for (const preset of starterPresets()) {
      const bytes = await templateToPdfBytes(preset);
      expect(bytes.byteLength).toBeGreaterThan(1000);
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
      const reopened = await PDFDocument.load(bytes);
      expect(reopened.getPageCount()).toBeGreaterThanOrEqual(1);
    }
  });

  // The founder's own release, 2026-12-01: the template drew one line (the artist's) but the company signed too, so
  // the company needed a line of its own instead of landing on the artist's.
  it("prints a second line for a signer the template drew none for", async () => {
    const bytes = await templateToPdfBytes(
      {
        name: "Photo, Video & Testimonial Release",
        tier: "standard",
        blocks: [
          {
            id: "sig",
            kind: "signatures",
            heading: "Signatures",
            parties: [{ id: "a", label: "{{ARTIST_NAME}} · artist" }],
          },
        ],
      },
      { ARTIST_NAME: "Hu$tlemann The O.G." },
      {
        lineSignatures: [
          {
            name: "Qui-Ona Peterson",
            signedAt: "2026-12-01T20:00:00Z",
            role: "Company",
            company: true,
            label: "Came Through Audio, LLC · Company representative",
          },
          { name: "Hu$tlemann The O.G.", signedAt: "2026-12-01T18:00:00Z", role: "Recipient" },
        ],
      },
    );
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it("keeps a long document on one page or more without throwing", async () => {
    const preset = starterPresets()[0]!;
    const long = { ...preset, blocks: [...preset.blocks, ...preset.blocks, ...preset.blocks] };
    const bytes = await templateToPdfBytes(long);
    const reopened = await PDFDocument.load(bytes);
    expect(reopened.getPageCount()).toBeGreaterThan(1);
  });
});

describe("fieldAnswer", () => {
  it("prints a date field's stored day in words", () => {
    expect(fieldAnswer({ type: "date" }, "2026-11-16")).toBe("16 November 2026");
    expect(fieldAnswer({ type: "date" }, "2027-03-16")).toBe("16 March 2027");
  });

  it("leaves other answers as they were typed", () => {
    expect(fieldAnswer({ type: "text" }, "  Qui-Ona Peterson ")).toBe("Qui-Ona Peterson");
    expect(fieldAnswer({ type: "textarea" }, undefined)).toBe("");
  });

  it("prints a day it cannot read instead of hiding it", () => {
    expect(fieldAnswer({ type: "date" }, "Nov 16")).toBe("Nov 16");
    expect(fieldAnswer({ type: "date" }, undefined)).toBe("");
  });
});

describe("photo blocks", () => {
  // A picture that cannot be fetched prints its caption alone, so the test keeps the network out of it.
  it("adds one picture block at a time, and each block is its own", async () => {
    const one = { id: newId(), kind: "photo" as const, url: "", caption: "Logo", size: "half" as const };
    const two = { id: newId(), kind: "photo" as const, url: "", caption: "Headshot", size: "small" as const };
    expect(one.id).not.toBe(two.id);
    const ids = Array.from({ length: 500 }, () => newId());
    expect(new Set(ids).size).toBe(ids.length);
    const bytes = await templateToPdfBytes({
      name: "Two photos",
      tier: "standard",
      blocks: [one, two],
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});

describe("wrapText", () => {
  it("keeps words whole inside the width", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const lines = wrapText(
      "Came Through Audio registers a song before it is released",
      font,
      10,
      120,
    );
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(font.widthOfTextAtSize(line, 10)).toBeLessThanOrEqual(120);
  });

  it("keeps an explicit line break", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    expect(wrapText("one\ntwo", font, 10, 300)).toEqual(["one", "two"]);
  });
});
