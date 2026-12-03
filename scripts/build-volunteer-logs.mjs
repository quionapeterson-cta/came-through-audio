/**
 * Builds the two intern hour logs (founder, 2026-12-03):
 *
 *   documents/internship-time-log.pdf    weekly record for college credit
 *   documents/volunteer-hours-log.pdf    weekly record for plain volunteer hours
 *
 * Both are ordinary AcroForm PDFs, so they open in PDF Fill & Sign like any other form: every date, hour, note,
 * initials, name and date box below is a real field, and a supervisor signs on the drawn line with the Sign tool.
 * The same file is filled week after week — reopening it keeps the weeks already recorded.
 *
 * Run with: node scripts/build-volunteer-logs.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const W = 612;
const H = 792;
const M = 40;
const CONTENT = 532;

const C = {
  black: rgb(0.043, 0.043, 0.043), // Primary Black #0b0b0b
  cobalt: rgb(0, 0.29, 0.678), // Cobalt Blue #004AAD
  grey: rgb(0.44, 0.45, 0.47),
  faint: rgb(0.82, 0.83, 0.84),
  band: rgb(0.976, 0.98, 0.984),
  hair: rgb(0.86, 0.87, 0.89),
  white: rgb(1, 1, 1),
};

const COMPANY = "Came Through Audio, LLC";
const ADDRESS = "789 Garden Walk Blvd, Atlanta, GA 30349";
const SITE = "camethroughaudio.com";

/** From the top of the page, so the layout reads like the printed sheet. */
const y = (fromTop) => H - fromTop;

async function makeDoc() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([W, H]);
  const fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  return { doc, page, fonts };
}

function write(page, fonts, s, x, top, { size = 9, font = "regular", color = C.black, align } = {}) {
  const f = fonts[font];
  const drawX =
    align === "right"
      ? x - f.widthOfTextAtSize(s, size)
      : align === "center"
        ? x - f.widthOfTextAtSize(s, size) / 2
        : x;
  page.drawText(s, { x: drawX, y: y(top), size, font: f, color });
}

/** A panel drawn behind the form. A fill and a stroke are each optional, so an outlined panel never paints over what is already there. */
function box(page, { x, top, w, h, fill, stroke, thickness = 0.6 }) {
  page.drawRectangle({
    x,
    y: y(top + h),
    width: w,
    height: h,
    ...(fill ? { color: fill } : {}),
    ...(stroke ? { borderColor: stroke, borderWidth: thickness } : {}),
  });
}

/** A fillable box whose drawn border is the line the person types inside. */
function field(form, page, name, { x, top, w, h = 18, size = 9.5, align = "left" }) {
  const f = form.createTextField(name);
  // The page gives the field its default appearance, so size and alignment come after it is placed.
  f.addToPage(page, { x, y: y(top + h), width: w, height: h, borderWidth: 0.6, borderColor: C.faint });
  f.setFontSize(size);
  if (align === "center") f.setAlignment(1);
  if (align === "right") f.setAlignment(2);
  return f;
}

/** The company block and the document title, the same on both logs. */
function header(page, fonts, { tag, title, subtitle, note }) {
  write(page, fonts, COMPANY.toUpperCase(), M, 44, { size: 10.5, font: "bold" });
  write(page, fonts, `${ADDRESS}  ·  ${SITE}`, M, 56, { size: 7.6, color: C.grey });

  const tagW = fonts.bold.widthOfTextAtSize(tag, 7.6) + 18;
  box(page, { x: M + CONTENT - tagW, top: 34, w: tagW, h: 17, stroke: C.cobalt, thickness: 0.9 });
  write(page, fonts, tag, M + CONTENT - tagW / 2, 45, {
    size: 7.6,
    font: "bold",
    color: C.cobalt,
    align: "center",
  });

  page.drawLine({ start: { x: M, y: y(66) }, end: { x: M + CONTENT, y: y(66) }, thickness: 0.7, color: C.hair });
  page.drawRectangle({ x: M, y: y(68), width: 58, height: 2.4, color: C.cobalt });

  write(page, fonts, title, M, 92, { size: 19, font: "bold" });
  write(page, fonts, subtitle, M, 105, { size: 8.8, color: C.grey });
  if (note) write(page, fonts, note, M, 117, { size: 7.8, font: "italic", color: C.grey });
}

/** Two rows of four labelled fields. */
function details(form, page, fonts, rows, top) {
  const colW = (CONTENT - 3 * 12) / 4;
  rows.forEach((row, r) => {
    const rowTop = top + r * 33;
    row.forEach((cell, c) => {
      const x = M + c * (colW + 12);
      write(page, fonts, cell.label.toUpperCase(), x, rowTop + 7, {
        size: 6.6,
        font: "bold",
        color: C.grey,
      });
      field(form, page, cell.name, { x, top: rowTop + 11, w: colW, h: 18 });
    });
  });
}

/**
 * The weekly table. `cols` carry a stacked header (`lines`) and a width; each row draws four or five filled boxes named
 * `<prefix><week>_<key>`, so week 7's dates are always the same field on the same form.
 */
function table(form, page, fonts, { top, cols, weeks, firstWeek = 1 }) {
  const rowH = 22;
  const headH = 24;
  const totalW = cols.reduce((s, c) => s + c.w, 0);

  box(page, { x: M, top, w: totalW, h: headH, fill: C.black, stroke: C.black, thickness: 0.8 });
  let x = M;
  for (const col of cols) {
    col.lines.forEach((line, i) => {
      const offset = col.lines.length === 1 ? 9 : i === 0 ? 6.5 : 15.5;
      write(page, fonts, line, x + col.w / 2, top + 7 + offset - 2, {
        size: 6.8,
        font: "bold",
        color: C.white,
        align: "center",
      });
    });
    x += col.w;
  }

  for (let r = 0; r < weeks; r++) {
    const rowTop = top + headH + r * rowH;
    if (r % 2 === 1) box(page, { x: M, top: rowTop, w: totalW, h: rowH, fill: C.band });
    write(page, fonts, String(firstWeek + r), M + 16, rowTop + 14.5, {
      size: 8.4,
      color: C.grey,
      align: "center",
    });

    let cx = M;
    for (const col of cols) {
      if (col.name) {
        field(form, page, `w${firstWeek + r}_${col.name}`, {
          x: cx + 3,
          top: rowTop + 4,
          w: col.w - 6,
          h: rowH - 8,
          size: 8.4,
          align: col.align ?? "left",
        });
      }
      cx += col.w;
    }
  }

  // Grid lines over the field boxes, so the sheet prints as a ruled table.
  const bottom = top + headH + weeks * rowH;
  for (let r = 1; r <= weeks; r++) {
    const lineTop = top + headH + r * rowH;
    page.drawLine({
      start: { x: M, y: y(lineTop) },
      end: { x: M + totalW, y: y(lineTop) },
      thickness: 0.5,
      color: C.hair,
    });
  }
  let vx = M;
  for (const col of [...cols, null]) {
    page.drawLine({
      start: { x: vx, y: y(top) },
      end: { x: vx, y: y(bottom) },
      thickness: 0.5,
      color: C.hair,
    });
    if (col) vx += col.w;
  }
  box(page, { x: M, top, w: totalW, h: bottom - top, stroke: C.grey, thickness: 0.8 });
  return bottom;
}

/** Total hours (and, on the credit log, the hours the course requires), right under the table. */
function totals(form, page, fonts, { top, cols, extra }) {
  const hoursX = M + cols.slice(0, 2).reduce((s, c) => s + c.w, 0);
  const hoursW = cols[2].w;
  write(page, fonts, "TOTAL HOURS", hoursX - 8, top + 17, {
    size: 7.6,
    font: "bold",
    color: C.grey,
    align: "right",
  });
  field(form, page, "total_hours", {
    x: hoursX + 3,
    top: top + 6,
    w: hoursW - 8,
    h: 17,
    size: 9,
    align: "center",
  });
  if (extra) {
    const w = 84;
    const x = M + CONTENT - w;
    write(page, fonts, extra.label.toUpperCase(), x - 8, top + 17, {
      size: 7.6,
      font: "bold",
      color: C.grey,
      align: "right",
    });
    field(form, page, extra.name, { x, top: top + 6, w, h: 17, size: 9, align: "center" });
  }
  return top + 26;
}

/** A signature line the signer signs on with the Sign tool, with a printed name and date beside it. */
function signature(form, page, fonts, { x, w, top, role }) {
  const key = role.toLowerCase().replace(/[^a-z]+/g, "_");
  write(page, fonts, role.toUpperCase(), x, top + 8, { size: 7.2, font: "bold" });
  page.drawLine({ start: { x, y: y(top + 32) }, end: { x: x + w, y: y(top + 32) }, thickness: 0.8 });
  write(page, fonts, "Signature", x, top + 41, { size: 6.8, color: C.grey });

  write(page, fonts, "PRINTED NAME", x, top + 52, { size: 6.6, font: "bold", color: C.grey });
  field(form, page, `sig_${key}_name`, { x, top: top + 56, w, h: 16, size: 9 });

  write(page, fonts, "DATE", x, top + 82, { size: 6.6, font: "bold", color: C.grey });
  field(form, page, `sig_${key}_date`, { x, top: top + 86, w: Math.min(132, w), h: 16, size: 9 });
}

function wrapped(page, fonts, s, x, top, { size = 7.6, color = C.grey, width, lineHeight = 10 }) {
  const words = s.split(" ");
  let line = "";
  let lineTop = top;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (fonts.italic.widthOfTextAtSize(next, size) > width && line) {
      write(page, fonts, line, x, lineTop, { size, font: "italic", color });
      line = word;
      lineTop += lineHeight;
    } else {
      line = next;
    }
  }
  if (line) write(page, fonts, line, x, lineTop, { size, font: "italic", color });
}

/** Certification line, then the signature blocks, all sharing one set of positions. */
function signOff(form, page, fonts, { afterTotals, statement, blocks }) {
  page.drawLine({
    start: { x: M, y: y(afterTotals + 8) },
    end: { x: M + CONTENT, y: y(afterTotals + 8) },
    thickness: 0.6,
    color: C.hair,
  });
  wrapped(page, fonts, statement, M, afterTotals + 22, { width: CONTENT });
  const top = afterTotals + 46;
  const gap = 14;
  const w = (CONTENT - gap * (blocks.length - 1)) / blocks.length;
  blocks.forEach((role, i) => {
    signature(form, page, fonts, { x: M + i * (w + gap), w, top, role });
  });
}

async function internshipLog() {
  const { doc, page, fonts } = await makeDoc();
  const form = doc.getForm();

  header(page, fonts, {
    tag: "FOR COLLEGE CREDIT",
    title: "Internship Time Log",
    subtitle: "Weekly record of hours completed for an internship taken for college credit.",
    note: "Add one row each week on this same form. Reopen the file to add the next week.",
  });

  details(
    form,
    page,
    fonts,
    [
      [
        { label: "Intern name", name: "intern_name" },
        { label: "School / program", name: "school" },
        { label: "Course number & title", name: "course" },
        { label: "Term", name: "term" },
      ],
      [
        { label: "Internship role", name: "role" },
        { label: "Site supervisor", name: "site_supervisor" },
        { label: "Faculty supervisor", name: "faculty_supervisor" },
        { label: "Period covered", name: "period" },
      ],
    ],
    124,
  );

  const cols = [
    { lines: ["Week"], w: 32 },
    { lines: ["Dates (from – to)"], w: 104, name: "dates" },
    { lines: ["Hours"], w: 44, name: "hours", align: "center" },
    { lines: ["Duties completed / learning objectives met"], w: 222, name: "duties" },
    { lines: ["Student", "initials"], w: 58, name: "student", align: "center" },
    { lines: ["Supervisor", "initials"], w: 72, name: "supervisor", align: "center" },
  ];

  const tableBottom = table(form, page, fonts, { top: 192, cols, weeks: 16 });
  const afterTotals = totals(form, page, fonts, {
    top: tableBottom + 6,
    cols,
    extra: { label: "Hours required by the course", name: "hours_required" },
  });

  signOff(form, page, fonts, {
    afterTotals,
    statement:
      "I certify that the hours recorded above were completed by the intern named on this form under my supervision, and that this log is accurate to the best of my knowledge.",
    blocks: ["Site supervisor", "Faculty supervisor", "Intern"],
  });

  return doc.save();
}

/** The short header a continued sheet carries, so page 2 is still recognisably the same log. */
function continuedHeader(page, fonts, { title, range, tag }) {
  write(page, fonts, COMPANY.toUpperCase(), M, 40, { size: 9, font: "bold" });
  write(page, fonts, `${ADDRESS}  ·  ${SITE}`, M, 51, { size: 7.2, color: C.grey });

  const tagW = fonts.bold.widthOfTextAtSize(tag, 7) + 14;
  box(page, { x: M + CONTENT - tagW, top: 30, w: tagW, h: 15, stroke: C.cobalt, thickness: 0.8 });
  write(page, fonts, tag, M + CONTENT - tagW / 2, 40, {
    size: 7,
    font: "bold",
    color: C.cobalt,
    align: "center",
  });
  page.drawLine({ start: { x: M, y: y(60) }, end: { x: M + CONTENT, y: y(60) }, thickness: 0.6, color: C.hair });

  write(page, fonts, `${title} — continued`, M, 78, { size: 11.5, font: "bold" });
  write(page, fonts, range, M + CONTENT, 78, { size: 8.2, color: C.grey, align: "right" });
}

/** Page x of y, so a three-page sheet stays in order when it is printed. */
function pageFooter(page, fonts, { index, count, label }) {
  write(page, fonts, label, M, 768, { size: 6.8, color: C.grey });
  write(page, fonts, `Page ${index} of ${count}`, M + CONTENT, 768, {
    size: 6.8,
    color: C.grey,
    align: "right",
  });
}

/**
 * The volunteer log. `weeks` decides the sheet: 16 fills one page (about four months), 52 runs three pages so a year of
 * volunteering stays on the same form. Page 1 keeps the full header; each later page carries the short one and its week
 * range, and the last page also holds the total, the certification and the signatures.
 */
async function volunteerLog({ weeks }) {
  const { doc, page: first, fonts } = await makeDoc();
  const form = doc.getForm();

  const cols = [
    { lines: ["Week"], w: 32 },
    { lines: ["Date(s)"], w: 104, name: "dates" },
    { lines: ["Hours"], w: 44, name: "hours", align: "center" },
    { lines: ["Activities / notes"], w: 280, name: "activities" },
    { lines: ["Supervisor", "initials"], w: 72, name: "supervisor", align: "center" },
  ];

  // 18 rows a page; the first page gives up room to the details block, the last page to the signatures.
  const perPage = [];
  for (let left = weeks; left > 0; left -= 18) perPage.push(Math.min(18, left));

  let page = first;
  let week = 1;
  perPage.forEach((count, i) => {
    const last = i === perPage.length - 1;
    if (i === 0) {
      header(page, fonts, {
        tag: "VOLUNTEER SERVICE",
        title: "Volunteer Hours Log",
        subtitle:
          weeks > 18
            ? `Weekly record of volunteer hours for service verification · ${weeks} weeks`
            : "Weekly record of volunteer hours for service verification.",
        note: "Add one row each week on this same form. Reopen the file to add the next week.",
      });
      details(
        form,
        page,
        fonts,
        [
          [
            { label: "Volunteer name", name: "volunteer_name" },
            { label: "Email", name: "email" },
            { label: "Phone", name: "phone" },
            { label: "Start date", name: "start_date" },
          ],
          [
            { label: "Role / project", name: "role" },
            { label: "Supervisor (name & title)", name: "supervisor" },
            { label: "Supervisor email", name: "supervisor_email" },
            { label: "Period covered", name: "period" },
          ],
        ],
        124,
      );
    } else {
      page = doc.addPage([W, H]);
      continuedHeader(page, fonts, {
        tag: "VOLUNTEER SERVICE",
        title: "Volunteer Hours Log",
        range: `Weeks ${week} – ${week + count - 1}`,
      });
    }

    const bottom = table(form, page, fonts, {
      top: i === 0 ? 192 : 96,
      cols,
      weeks: count,
      firstWeek: week,
    });
    week += count;

    if (last) {
      const afterTotals = totals(form, page, fonts, { top: bottom + 6, cols });
      signOff(form, page, fonts, {
        afterTotals,
        statement:
          "I certify that the volunteer hours recorded above were completed by the volunteer named on this form under my supervision, and that this log is accurate to the best of my knowledge.",
        blocks: ["Supervisor", "Volunteer"],
      });
    }

    pageFooter(page, fonts, {
      index: i + 1,
      count: perPage.length,
      label: `${COMPANY}  ·  Volunteer Hours Log`,
    });
  });

  return doc.save();
}

mkdirSync("documents", { recursive: true });
writeFileSync("documents/internship-time-log.pdf", await internshipLog());
writeFileSync("documents/volunteer-hours-log.pdf", await volunteerLog({ weeks: 16 }));
writeFileSync("documents/volunteer-hours-log-52-weeks.pdf", await volunteerLog({ weeks: 52 }));
console.log("wrote the internship log and both volunteer logs (16 weeks, 52 weeks)");
