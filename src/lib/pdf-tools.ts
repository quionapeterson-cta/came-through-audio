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

/** A line, a date or a signature placed on a page, in screen pixels from the page's top-left corner. */
export type PlacedBox = { page: number; left: number; top: number; width?: number };

/**
 * Each page's width now against the width its items were placed at (2026-12-03). A page is drawn at whatever width its
 * container has — a phone, a scrollbar, a rotation — and the items on it are kept in screen pixels, so they have to move
 * by the same ratio or they drift off the field they were placed on. A page with no earlier width counts as unchanged.
 */
export function pageRatios(previous: readonly number[], next: readonly number[]): number[] {
  return next.map((width, i) => {
    const before = previous[i];
    return before && before > 0 && width > 0 ? width / before : 1;
  });
}

/**
 * Move placed lines and signatures with their page, by the ratio it was redrawn at; a signature's width goes with it,
 * while text size stays in points. Nothing is copied when the page did not change width.
 */
export function carryPlaced<T extends PlacedBox>(
  items: readonly T[],
  ratios: readonly number[],
): T[] {
  let changed = false;
  const out = items.map((item) => {
    const ratio = ratios[item.page] ?? 1;
    if (!Number.isFinite(ratio) || ratio <= 0 || Math.abs(ratio - 1) < 0.0001) return item;
    changed = true;
    return (
      typeof item.width === "number"
        ? { ...item, left: item.left * ratio, top: item.top * ratio, width: item.width * ratio }
        : { ...item, left: item.left * ratio, top: item.top * ratio }
    ) as T;
  });
  return changed ? out : (items as T[]);
}

/** The text box's own frame: 1px border plus 4px padding, the same on every screen. */
export const TEXT_INSET_PX = 5;
/**
 * Where the words inside a line box of `line-height: 1` sit, in ems: half the leading of Arial/Helvetica
 * (ascent 0.905, descent 0.212) then the ascent. This is the number the browser uses to place the text, so the
 * export has to use the same one or the words print a little high on every line.
 */
export const TEXT_BASELINE_EM = (1 - (0.905 + 0.2119)) / 2 + 0.905;

/**
 * Where a placed line's words begin, in the page's own pixels: the first glyph's left edge and its baseline.
 * `sizePx` is the line's font size at the page's current scale.
 */
export function textAnchor(left: number, top: number, sizePx: number) {
  return { x: left + TEXT_INSET_PX, y: top + TEXT_INSET_PX + sizePx * TEXT_BASELINE_EM };
}

/**
 * Ceremony for refits (2026-12-03): remembers the page widths the placed items are expressed in and lets only the
 * newest refit land. Two refits overlap whenever the width changes while one is still measuring its pages — a phone
 * turning as a scrollbar appears, the keyboard closing mid-turn — and the older one must not apply its ratios, or a
 * line gets scaled twice and ends up far off its field. Every settle writes the widths synchronously, so the next
 * ratio is always measured against what the lines already reflect.
 */
export function refitGuard(initialWidths: readonly number[]) {
  let widths = [...initialWidths];
  let newest = 0;
  return {
    /** Claim a refit; the token must be offered back when its pages are ready. */
    start() {
      newest += 1;
      return newest;
    },
    /** The ratios to move the lines by, or null when a newer refit has taken over. */
    settle(token: number, nextWidths: readonly number[]): number[] | null {
      if (token !== newest) return null;
      const ratios = pageRatios(widths, nextWidths);
      widths = [...nextWidths];
      return ratios;
    },
    /** The widths the placed lines currently reflect. */
    widths: () => [...widths],
  };
}
