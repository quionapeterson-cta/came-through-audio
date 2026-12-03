import {
  PDFBool,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  StandardFonts,
  rgb,
} from "pdf-lib";

/** Company mailboxes staff can send a PDF from (founder, 2026-10-27: pick one each time, admin@ by default). Replies come back to the same box. */
export const PDF_MAILBOXES = [
  "admin",
  "legal",
  "registrations",
  "partnerships",
  "support",
  "billing",
  "collaborate",
] as const;
export type PdfMailbox = (typeof PDF_MAILBOXES)[number];

/** Resend allows 40 MB per email; base64 adds a third, so the PDF itself stays under 10 MB. */
export const PDF_EMAIL_MAX_BYTES = 10 * 1024 * 1024;

/** Something placed on a page, in PDF points from the page's bottom-left corner. */
export type PdfMark =
  | { kind: "text"; page: number; x: number; y: number; size: number; text: string }
  | {
      kind: "image";
      page: number;
      x: number;
      y: number;
      width: number;
      height: number;
      png: Uint8Array;
    };

/**
 * Fill-in box values by full field name: text for text boxes and dropdowns, the chosen option (or options, for a list
 * box that takes several) for a choice field, and true/false for checkboxes.
 */
export type PdfFieldValues = Record<string, string | boolean | string[]>;

/** The choices a value names, so a single pick and a multi-pick save the same way. */
function chosenValues(value: string | boolean | string[]): string[] {
  if (Array.isArray(value)) return value.map(String).filter((v) => v !== "");
  return typeof value === "string" && value ? [value] : [];
}

/**
 * Saves the filled document. A value the standard font can't encode (a name like "Nguyễn") stops pdf-lib drawing that
 * box's appearance, which used to lose the whole download; the value itself is fine, so it is kept and NeedAppearances
 * is set, which asks the reader to draw the boxes instead.
 */
async function savePdf(doc: PDFDocument): Promise<Uint8Array> {
  try {
    return await doc.save();
  } catch (e) {
    console.warn("Couldn't redraw every box, so the reader will:", e);
    doc.getForm().acroForm.dict.set(PDFName.of("NeedAppearances"), PDFBool.True);
    return doc.save({ updateFieldAppearances: false });
  }
}

/** "Lease.pdf" → "Lease (signed).pdf". */
export function signedFileName(name: string) {
  const base = name.replace(/\.pdf$/i, "").trim() || "Document";
  return `${base} (signed).pdf`;
}

/**
 * Writes the boxes the person filled in and the text/signatures they placed into a copy of the PDF and returns its bytes.
 * The uploaded document is kept as is (founder, 2026-10-27): `values` holds only the boxes they changed, nothing is
 * flattened or removed, and with no changes at all the original bytes come back untouched.
 */
export async function buildPdf(
  original: Uint8Array,
  values: PdfFieldValues,
  marks: PdfMark[],
  /**
   * The text each choice field shows for the value it holds. pdf-lib matches a list box's selection by that displayed
   * text, so a form whose options carry their own codes (`US` shown as `United States`) needs both to keep the pick.
   */
  labels: Readonly<Record<string, string | string[]>> = {},
): Promise<Uint8Array> {
  if (!Object.keys(values).length && !marks.length) return original;
  const doc = await PDFDocument.load(original, { ignoreEncryption: true });
  const form = doc.getForm();
  for (const field of form.getFields()) {
    const value = values[field.getName()];
    if (value === undefined) continue;
    // One odd field shouldn't stop the rest of the form from saving.
    try {
      if (field instanceof PDFTextField) {
        // A comb field declares its own length (the W-9's 3-2-4 TIN boxes), and pdf-lib refuses anything longer.
        // Cut it instead, so a long value never loses the whole box on the way into the file.
        const limit = field.getMaxLength();
        const text = Array.isArray(value) ? value.join(", ") : String(value);
        field.setText(limit ? text.slice(0, limit) : text);
      } else if (field instanceof PDFCheckBox) {
        if (value) field.check();
        else field.uncheck();
      } else if (field instanceof PDFRadioGroup) {
        if (typeof value === "string" && value) field.select(value);
      } else if (field instanceof PDFDropdown) {
        const chosen = chosenValues(value);
        if (chosen.length) field.select(chosen.length === 1 ? chosen[0]! : chosen);
      } else if (field instanceof PDFOptionList) {
        const chosen = chosenValues(value);
        if (chosen.length) {
          try {
            field.select(chosen.length === 1 ? chosen[0]! : chosen);
          } catch (e) {
            // A list box only takes the text its options show, so the displayed names are the fallback.
            const shown = labels[field.getName()];
            const names = Array.isArray(shown) ? shown : shown ? [shown] : [];
            if (!names.length) throw e;
            field.select(names.length === 1 ? names[0]! : names);
          }
        }
      }
    } catch (e) {
      console.warn(`Couldn't fill "${field.getName()}":`, e);
    }
  }
  // Forms like the IRS W-9 carry a second, older copy of their boxes (XFA) that Adobe Reader shows instead of the
  // filled-in ones, so it goes only when boxes were actually filled.
  if (Object.keys(values).length) form.deleteXFA();

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  for (const mark of marks) {
    const page = pages[mark.page];
    if (!page) continue;
    if (mark.kind === "text") {
      // Helvetica only covers basic Latin characters; anything else would stop the save.
      const text = mark.text.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");
      if (text.trim())
        page.drawText(text, { x: mark.x, y: mark.y, size: mark.size, font, color: rgb(0, 0, 0) });
    } else {
      const image = await doc.embedPng(mark.png);
      page.drawImage(image, { x: mark.x, y: mark.y, width: mark.width, height: mark.height });
    }
  }
  return savePdf(doc);
}

/** Base64 for email attachments, in chunks so large PDFs don't overflow the call stack. */
export function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
