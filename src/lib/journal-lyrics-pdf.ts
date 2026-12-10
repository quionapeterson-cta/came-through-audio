import type { PdfBrand } from "@/lib/brand-kit";
import { safeName } from "@/lib/catalog";
import {
  accentOf,
  brandFooter,
  brandHeader,
  ensureSpace,
  font,
  INK,
  MARGIN,
  MUTED,
  newBrandedPdf,
} from "@/lib/brand-pdf";

/**
 * A journal song's words as a PDF (founder, 2026-12-10): the Came Through Audio header by default, and the member's
 * Personal Branding kit when their plan or a paid kit year allows one. The kit comes from `myBrand("lyrics")`, so the
 * browser never decides branding; a member with no kit prints our own header.
 */
export type LyricsSheet = {
  title: string;
  /** The line under the title, e.g. "Eb Major · 90 BPM · Idea". */
  meta?: string;
  blocks: { type: string; text: string }[];
  /** The scratchpad, printed after the words as "Notes". */
  notes?: string;
};

const LINE = 6.8;

export async function buildJournalLyricsPdf(sheet: LyricsSheet, brand?: PdfBrand | null) {
  const pdf = await newBrandedPdf(brand);
  let y = brandHeader(pdf, sheet.title.trim() || "Untitled", sheet.meta, undefined, brand);
  const width = pdf.internal.pageSize.getWidth() - MARGIN * 2;

  for (const block of sheet.blocks) {
    if (!block.text.trim()) continue;
    y = ensureSpace(pdf, y, 18);
    font(pdf, "semibold", 9)
      .setTextColor(...accentOf(pdf))
      .text(block.type.toUpperCase(), MARGIN, y, { charSpace: 0.35 });
    y += 6.5;
    font(pdf, "regular", 12).setTextColor(...INK);
    for (const raw of block.text.split("\n")) {
      // An empty line keeps its height, so the verses break where the writer broke them.
      const lines = raw.trim() ? (pdf.splitTextToSize(raw, width) as string[]) : [""];
      for (const line of lines) {
        y = ensureSpace(pdf, y, LINE);
        if (line) pdf.text(line, MARGIN, y);
        y += LINE;
      }
    }
    y += 5;
  }

  const notes = sheet.notes?.trim();
  if (notes) {
    y = ensureSpace(pdf, y, 20);
    font(pdf, "semibold", 9).setTextColor(...MUTED).text("NOTES", MARGIN, y, { charSpace: 0.35 });
    y += 6.5;
    font(pdf, "regular", 11).setTextColor(...MUTED);
    for (const line of pdf.splitTextToSize(notes, width) as string[]) {
      y = ensureSpace(pdf, y, LINE);
      pdf.text(line, MARGIN, y);
      y += LINE;
    }
  }

  brandFooter(pdf, brand);
  return pdf;
}

export async function downloadJournalLyricsPdf(sheet: LyricsSheet, brand?: PdfBrand | null) {
  (await buildJournalLyricsPdf(sheet, brand)).save(`${safeName(sheet.title.trim() || "lyrics")}-lyrics.pdf`);
}
