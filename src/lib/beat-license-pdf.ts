/**
 * The license a paid beat order unlocks (founder, 2026-12-08).
 *
 * The words come from `BEAT_LEASE_TERMS`, the same copy a buyer reads before paying, so the document and the page cannot
 * disagree. Nothing is promised here that the lease terms do not already say, and the producer keeps the copyright in
 * every tier except where the terms say otherwise.
 */
import { BEAT_LEASE_TERMS } from "./beat-lease-terms";
import { BEAT_TIER_LABELS, formatCents, type BeatTier } from "./journal";
import { shopTier } from "./beat-sales";

export type BeatLicenseFacts = {
  orderId: string;
  beatTitle: string;
  producerName: string;
  buyerLegalName: string;
  buyerPro: string;
  buyerIpi: string;
  tier: string;
  amountCents: number;
  paidAt: string | null;
};

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 56;
const LINE = 16;

/** Wrap one paragraph to the page width, so a long legal name never runs off the edge. */
function wrap(
  measure: (text: string) => number,
  text: string,
  width: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (measure(next) > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
    if (lines.length >= maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

/** The licence as a PDF, in black on white with the cobalt rule that marks the brand. */
export async function buildBeatLicensePdf(facts: BeatLicenseFacts): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const black = rgb(0.043, 0.043, 0.043);
  const grey = rgb(0.42, 0.42, 0.42);
  const cobalt = rgb(0, 0.29, 0.678);
  const width = PAGE_WIDTH - MARGIN * 2;
  let y = PAGE_HEIGHT - MARGIN;

  const draw = (text: string, options: { size?: number; bold?: boolean; color?: typeof black }) => {
    const size = options.size ?? 10;
    page.drawText(text, {
      x: MARGIN,
      y,
      size,
      font: options.bold ? bold : regular,
      color: options.color ?? black,
    });
    y -= size + 6;
  };

  draw("CAME THROUGH AUDIO BEAT STORE", { size: 8, color: grey });
  y -= 4;
  draw("BEAT LICENSE", { size: 22, bold: true });
  page.drawRectangle({ x: MARGIN, y: y + 2, width, height: 2, color: cobalt });
  y -= 18;

  // An order saved before the four tiers (2026-12-09) reads its old name as Limited Exclusive.
  const tier = BEAT_LEASE_TERMS[shopTier(facts.tier)];
  const label = tier?.name ?? BEAT_TIER_LABELS[facts.tier as BeatTier] ?? facts.tier;
  const paid = facts.paidAt ? new Date(facts.paidAt).toISOString().slice(0, 10) : "—";

  const rows: [string, string][] = [
    ["Beat", facts.beatTitle],
    ["Producer", facts.producerName],
    ["License", label],
    ["Licensee (legal name)", facts.buyerLegalName],
    ["PRO", facts.buyerPro || "—"],
    ["IPI", facts.buyerIpi || "—"],
    ["Amount paid", formatCents(facts.amountCents)],
    ["Paid on", paid],
    ["Order", facts.orderId],
  ];
  for (const [key, value] of rows) {
    page.drawText(key, { x: MARGIN, y, size: 9, font: regular, color: grey });
    const valueLines = wrap((text) => bold.widthOfTextAtSize(text, 10), value, width - 170, 2);
    for (const line of valueLines) {
      page.drawText(line, { x: MARGIN + 170, y, size: 10, font: bold, color: black });
      y -= LINE - 5;
    }
    y -= 4;
  }

  y -= 8;
  const section = (title: string, lines: readonly string[]) => {
    draw(title, { size: 11, bold: true });
    for (const line of lines) {
      for (const row of wrap(
        (text) => regular.widthOfTextAtSize(text, 9.5),
        `• ${line}`,
        width,
        3,
      )) {
        draw(row, { size: 9.5 });
      }
    }
    y -= 6;
  };

  if (tier) {
    section("What this license allows", tier.may);
    section("What it does not allow", tier.mayNot);
    for (const row of wrap(
      (text) => regular.widthOfTextAtSize(text, 9.5),
      tier.summary,
      width,
      4,
    )) {
      draw(row, { size: 9.5, color: grey });
    }
  } else {
    section("License", [facts.tier]);
  }

  page.drawText("Issued by Came Through Audio. Keep this license with your recording.", {
    x: MARGIN,
    y: MARGIN - 8,
    size: 8,
    font: regular,
    color: grey,
  });

  return doc.save();
}
