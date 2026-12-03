/**
 * The rules behind the fill-in boxes drawn over an opened PDF. A form like the IRS W-9 splits its
 * TIN into comb boxes — 3-2-4 digits for an SSN, 2-7 for an EIN, each its own field with its own length — and prints its
 * checkboxes at 8 pt, which is about five pixels on a phone. These helpers keep typing inside the box that holds the
 * value and keep every box big enough to tap, so a form fills the way its paper version does.
 */

/** A box as it sits on screen, in pixels from the page's top-left corner. */
export type FieldBoxLike = {
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

/** A box that declares how much text it holds, as a comb box does. */
export type LimitedBoxLike = FieldBoxLike & { maxLen?: number };

/** A box that offers a list, as a dropdown or a list box does. */
export type ChoiceBoxLike = LimitedBoxLike & {
  type: string;
  options?: readonly { value: string; label: string }[];
};

/** The length a box accepts, or undefined when it takes any length (pdf.js reports an unset maxLength as 0). */
export function fieldLimit(maxLen?: number | null): number | undefined {
  return typeof maxLen === "number" && Number.isFinite(maxLen) && maxLen > 0
    ? Math.floor(maxLen)
    : undefined;
}

/** Text cut to what the box holds, so a paste is never longer than the PDF will take. */
export function withinLimit(text: string, maxLen?: number | null): string {
  const limit = fieldLimit(maxLen);
  return limit ? text.slice(0, limit) : text;
}

/**
 * The next box along the same line, so a comb row fills left to right: the W-9's SSN steps 3 → 2 → 4 and stops, and a
 * box on another line (the EIN below it) is never picked up. A box a gap further along is a different part of the form,
 * not the rest of the row: the W-9 prints its 3b classification box (one character) on the same line as the exemption
 * code ninety points away, and typing "P" in the first must not throw the cursor over there.
 */
export function nextBoxOnLine<T extends FieldBoxLike>(boxes: readonly T[], current: T): T | null {
  const middle = (b: FieldBoxLike) => b.top + b.height / 2;
  const onSameLine = (b: FieldBoxLike) =>
    Math.abs(middle(b) - middle(current)) <= Math.min(b.height, current.height) / 2;
  const gap = (b: FieldBoxLike) => b.left - (current.left + current.width);
  const after = boxes
    .filter(
      (b) =>
        b.name !== current.name &&
        b.left > current.left &&
        onSameLine(b) &&
        gap(b) <= Math.max(current.height, 16),
    )
    .sort((a, b) => a.left - b.left);
  return after[0] ?? null;
}

/**
 * Pasted text is spread along a comb row the way the paper form takes it: the characters that don't fit the box they
 * were pasted into go into the boxes to its right, each taking what it holds, so pasting 123456789 into the W-9's
 * 3-digit box fills 123 / 45 / 6789 instead of dropping six digits. A box past the end of the row is not invented.
 */
export function spreadAlongRow<T extends LimitedBoxLike>(
  boxes: readonly T[],
  current: T,
  text: string,
): { box: T; value: string }[] {
  const filled: { box: T; value: string }[] = [];
  let rest = text;
  let box: T | null = current;
  while (box && (rest.length > 0 || !filled.length)) {
    const limit = fieldLimit(box.maxLen) ?? rest.length;
    const value = rest.slice(0, limit);
    filled.push({ box, value });
    rest = rest.slice(value.length);
    box = rest ? nextBoxOnLine(boxes, box) : null;
  }
  return filled;
}

/** The text an option is shown as, which is what a list box matches a selection against. */
export function optionLabel(
  options: readonly { value: string; label: string }[],
  value: string,
): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

/**
 * The displayed text of each choice field that was filled in. pdf-lib matches a list box's selection by the text the
 * option shows, so a form whose options carry their own codes (`US` shown as `United States`) needs both to save at all.
 */
export function optionLabels(
  boxes: readonly ChoiceBoxLike[],
  chosen: Readonly<Record<string, unknown>>,
): Record<string, string | string[]> {
  const labels: Record<string, string | string[]> = {};
  for (const box of boxes) {
    if (box.type !== "choice" || !(box.name in chosen) || !box.options?.length) continue;
    const label = (v: unknown) => optionLabel(box.options!, String(v ?? ""));
    const value = chosen[box.name];
    labels[box.name] = Array.isArray(value) ? value.map(label) : label(value);
  }
  return labels;
}

/**
 * A tap target at least `min` pixels each way, centred on the box it belongs to, so an 8 pt checkbox is still reachable
 * with a thumb. A box already that big stays exactly where it is, and the growth stops at the neighbour above, below or
 * beside it: the W-9 stacks its "Individual" and "LLC" boxes on neighbouring lines and prints six classification boxes
 * along one line, and a target that reached across would turn a tap on one into a tap on another.
 */
export function tapTarget<T extends FieldBoxLike>(
  box: T,
  others: readonly FieldBoxLike[] = [],
  min = 20,
) {
  const sameLine = others.filter(
    (o) => o.name !== box.name && o.top < box.top + box.height && o.top + o.height > box.top,
  );
  const leftEdge = sameLine
    .filter((o) => o.left + o.width <= box.left + 0.01)
    .reduce((edge, o) => Math.max(edge, o.left + o.width), -Infinity);
  const rightEdge = sameLine
    .filter((o) => o.left >= box.left + box.width - 0.01)
    .reduce((edge, o) => Math.min(edge, o.left), Infinity);
  const reach = Math.max(0, (min - box.width) / 2);
  const growLeft = Math.min(
    reach,
    Number.isFinite(leftEdge) ? Math.max(0, box.left - leftEdge) : Infinity,
  );
  const growRight = Math.min(
    reach,
    Number.isFinite(rightEdge) ? Math.max(0, rightEdge - (box.left + box.width)) : Infinity,
  );
  const left = box.left - growLeft;
  const width = box.width + growLeft + growRight;

  const stacked = others.filter(
    (o) => o.name !== box.name && o.left < left + width && o.left + o.width > left,
  );
  const above = stacked
    .filter((o) => o.top + o.height <= box.top + 0.01)
    .reduce((lowest, o) => Math.max(lowest, o.top + o.height), -Infinity);
  const below = stacked
    .filter((o) => o.top >= box.top + box.height - 0.01)
    .reduce((highest, o) => Math.min(highest, o.top), Infinity);
  const grow = Math.max(0, (min - box.height) / 2);
  const up = Math.min(grow, Number.isFinite(above) ? Math.max(0, box.top - above) : Infinity);
  const down = Math.min(
    grow,
    Number.isFinite(below) ? Math.max(0, below - (box.top + box.height)) : Infinity,
  );
  return { left, top: box.top - up, width, height: box.height + up + down };
}
