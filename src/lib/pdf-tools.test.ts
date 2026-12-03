import { PDFArray, PDFBool, PDFDocument, PDFName, PDFString } from "pdf-lib";
import {
  buildPdf,
  carryPlaced,
  pageRatios,
  refitGuard,
  signedFileName,
  TEXT_BASELINE_EM,
  TEXT_INSET_PX,
  textAnchor,
  toBase64,
} from "./pdf-tools";

async function formPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const form = doc.getForm();
  form.createTextField("name").addToPage(page, { x: 50, y: 700, width: 200, height: 20 });
  const kept = form.createTextField("kept");
  kept.setText("Already here");
  kept.addToPage(page, { x: 50, y: 650, width: 200, height: 20 });
  form.createCheckBox("agree").addToPage(page, { x: 50, y: 600, width: 12, height: 12 });
  return doc.save();
}

/** A list box whose options read as a name but store a code, the way a country list usually does. */
async function pairedListPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const list = doc.getForm().createOptionList("country");
  list.setOptions(["US", "CA"]);
  list.addToPage(page, { x: 50, y: 600, width: 200, height: 40 });
  const pairs = PDFArray.withContext(doc.context);
  for (const [code, name] of [
    ["US", "United States"],
    ["CA", "Canada"],
  ]) {
    const pair = PDFArray.withContext(doc.context);
    pair.push(PDFString.of(code!));
    pair.push(PDFString.of(name!));
    pairs.push(pair);
  }
  list.acroField.dict.set(PDFName.of("Opt"), pairs);
  return doc.save();
}

// A 1×1 transparent PNG.
const PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  ),
  (c) => c.charCodeAt(0),
);

describe("buildPdf", () => {
  it("returns the uploaded file untouched when nothing was added", async () => {
    const original = await formPdf();
    expect(await buildPdf(original, {}, [])).toBe(original);
  });

  it("fills only the boxes that were changed and keeps the form fillable", async () => {
    const out = await PDFDocument.load(
      await buildPdf(await formPdf(), { name: "Jordan Lee", agree: true }, []),
    );
    const form = out.getForm();
    expect(form.getTextField("name").getText()).toBe("Jordan Lee");
    expect(form.getCheckBox("agree").isChecked()).toBe(true);
    expect(form.getTextField("kept").getText()).toBe("Already here");
    expect(form.getFields()).toHaveLength(3);
  });

  it("cuts a value to the box's own length instead of losing the box", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([612, 792]);
    const ssn = doc.getForm().createTextField("ssn1");
    ssn.setMaxLength(3);
    ssn.addToPage(page, { x: 50, y: 700, width: 40, height: 20 });
    const out = await PDFDocument.load(await buildPdf(await doc.save(), { ssn1: "123456789" }, []));
    expect(out.getForm().getTextField("ssn1").getText()).toBe("123");
  });

  it("still saves a name the standard font can't draw, instead of losing the download", async () => {
    const bytes = await buildPdf(await formPdf(), { name: "Nguyễn Văn Ánh" }, []);
    const out = await PDFDocument.load(bytes);
    expect(out.getForm().getTextField("name").getText()).toBe("Nguyễn Văn Ánh");
    // The value is kept and the reader is asked to draw it.
    expect(out.getForm().acroForm.dict.get(PDFName.of("NeedAppearances"))).toBeInstanceOf(PDFBool);
  });

  it("keeps a list box pick whose options carry their own code", async () => {
    const out = await PDFDocument.load(
      await buildPdf(await pairedListPdf(), { country: "US" }, [], { country: "United States" }),
    );
    expect(out.getForm().getOptionList("country").getSelected()).toEqual(["United States"]);
  });

  it("keeps every pick of a list box that takes several", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([612, 792]);
    const list = doc.getForm().createOptionList("colors");
    list.setOptions(["red", "blue", "green"]);
    list.addToPage(page, { x: 50, y: 600, width: 200, height: 60 });
    const out = await PDFDocument.load(
      await buildPdf(await doc.save(), { colors: ["red", "blue"] }, []),
    );
    expect(out.getForm().getOptionList("colors").getSelected().sort()).toEqual(["blue", "red"]);
  });

  it("keeps a radio choice and a dropdown choice", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([612, 792]);
    const radio = doc.getForm().createRadioGroup("status");
    radio.addOptionToPage("yes", page, { x: 50, y: 700, width: 12, height: 12 });
    radio.addOptionToPage("no", page, { x: 80, y: 700, width: 12, height: 12 });
    const drop = doc.getForm().createDropdown("state");
    drop.setOptions(["NY", "CA"]);
    drop.addToPage(page, { x: 50, y: 650, width: 100, height: 20 });
    const out = await PDFDocument.load(
      await buildPdf(await doc.save(), { status: "yes", state: "CA" }, []),
    );
    expect(out.getForm().getRadioGroup("status").getSelected()).toBe("yes");
    expect(out.getForm().getDropdown("state").getSelected()).toEqual(["CA"]);
  });

  it("adds placed text and signatures without dropping pages", async () => {
    const bytes = await buildPdf(await formPdf(), {}, [
      { kind: "text", page: 0, x: 100, y: 100, size: 11, text: "10/27/2026 ✓" },
      { kind: "image", page: 0, x: 100, y: 150, width: 120, height: 40, png: PNG },
      { kind: "text", page: 5, x: 0, y: 0, size: 11, text: "no such page" },
    ]);
    const out = await PDFDocument.load(bytes);
    expect(out.getPageCount()).toBe(1);
    expect(out.getForm().getFields()).toHaveLength(3);
  });
});

describe("signedFileName", () => {
  it("marks the copy as signed", () => {
    expect(signedFileName("Lease.PDF")).toBe("Lease (signed).pdf");
    expect(signedFileName(".pdf")).toBe("Document (signed).pdf");
  });
});

describe("toBase64", () => {
  it("matches the browser's encoding", () => {
    const bytes = Uint8Array.from({ length: 70000 }, (_, i) => i % 256);
    expect(atob(toBase64(bytes)).length).toBe(70000);
    expect(toBase64(new Uint8Array([72, 105]))).toBe("SGk=");
  });
});

describe("carryPlaced", () => {
  const line = { id: "a", page: 0, left: 33, top: 43, kind: "text", text: "Karma", size: 11 };
  const sig = { id: "b", page: 0, left: 32, top: 229, kind: "sign", width: 85 };

  it("keeps a line on the same spot of a page that narrows", () => {
    const [moved] = carryPlaced([line], pageRatios([341], [271]));
    expect(moved!.left / 271).toBeCloseTo(33 / 341, 6);
    expect(moved!.top / 271).toBeCloseTo(43 / 341, 6);
  });

  it("scales a signature with the page", () => {
    const [moved] = carryPlaced([sig], [2]);
    expect(moved!.width).toBe(170);
  });

  it("leaves text size in points alone", () => {
    const [moved] = carryPlaced([line], [0.5]);
    expect(moved!.size).toBe(11);
  });

  it("does nothing when the page did not change width", () => {
    const items = [line];
    expect(carryPlaced(items, pageRatios([341], [341]))).toBe(items);
    expect(carryPlaced(items, [1.00002])[0]).toBe(line);
  });

  it("moves each page's items by that page's own ratio", () => {
    const first = { ...line, page: 0 };
    const second = { ...line, id: "c", page: 1, left: 100, top: 100 };
    const [movedFirst, movedSecond] = carryPlaced(
      [first, second],
      pageRatios([400, 400], [200, 800]),
    );
    expect(movedFirst!.left).toBeCloseTo(16.5);
    expect(movedSecond!.left).toBeCloseTo(200);
  });

  it("comes back to the placed spot after shrinking and growing again", () => {
    const there = carryPlaced([line], pageRatios([341], [271]))[0]!;
    const back = carryPlaced([there], pageRatios([271], [341]))[0]!;
    expect(back.left).toBeCloseTo(line.left, 9);
    expect(back.top).toBeCloseTo(line.top, 9);
    const sigThere = carryPlaced([sig], pageRatios([341], [271]))[0]!;
    const sigBack = carryPlaced([sigThere], pageRatios([271], [341]))[0]!;
    expect(sigBack.width).toBeCloseTo(sig.width, 9);
  });

  it("treats a page with no earlier width, or a broken ratio, as unchanged", () => {
    expect(pageRatios([], [300])).toEqual([1]);
    expect(pageRatios([0, 300], [300, 400])).toEqual([1, 400 / 300]);
    expect(carryPlaced([line], [Number.NaN])[0]).toBe(line);
    expect(carryPlaced([line], [])[0]).toBe(line);
  });

  it("holds a line at the same fraction of the page across every refit", () => {
    let items = [line];
    let width = 341;
    // A narrow phone, a landscape phone, back to the first, a smaller phone, a wide window.
    for (const next of [271, 795, 341, 320, 1000]) {
      items = carryPlaced(items, pageRatios([width], [next]));
      width = next;
      expect(items[0]!.left / width).toBeCloseTo(33 / 341, 6);
      expect(items[0]!.top / width).toBeCloseTo(43 / 341, 6);
    }
  });
});

describe("textAnchor", () => {
  it("starts the words inside the box border and padding", () => {
    expect(TEXT_INSET_PX).toBe(5);
    expect(textAnchor(100, 200, 6).x).toBe(105);
    expect(textAnchor(100, 200, 6).y).toBeCloseTo(205 + 6 * TEXT_BASELINE_EM, 9);
  });

  it("puts the baseline where a line-height:1 Helvetica box does", () => {
    // Half the leading of ascent 0.905 + descent 0.212, then the ascent: 0.8466em, not the 0.9 it used to guess.
    expect(TEXT_BASELINE_EM).toBeCloseTo(0.8466, 3);
    expect(textAnchor(0, 0, 10).y).toBeCloseTo(13.466, 3);
  });

  it("keeps the 5px inset fixed while the baseline grows with the size", () => {
    const small = textAnchor(10, 10, 6);
    const large = textAnchor(10, 10, 30);
    expect(small.x).toBe(15);
    expect(large.x).toBe(15);
    expect(large.y - 15).toBeCloseTo(5 * (small.y - 15), 9);
  });
});

describe("refitGuard", () => {
  const line = { id: "a", page: 0, left: 149, top: 66 };

  it("drops an older refit when a newer one has started", () => {
    const guard = refitGuard([341]);
    const first = guard.start();
    const second = guard.start();
    expect(guard.settle(first, [320])).toBeNull();
    expect(guard.settle(second, [390])).toEqual([390 / 341]);
  });

  it("moves a line once when three refits overlap and resolve out of order", () => {
    const guard = refitGuard([341]);
    let items = [line];
    let page = 341;
    const racers = [320, 844, 390].map((width) => ({ token: guard.start(), width }));
    // The oldest promise resolves first, the newest last: exactly the phone-turn-while-a-scrollbar-lands case.
    for (const racer of racers) {
      const ratios = guard.settle(racer.token, [racer.width]);
      if (!ratios) continue;
      items = carryPlaced(items, ratios);
      page = racer.width;
    }
    expect(page).toBe(390);
    expect(items[0]!.left / page).toBeCloseTo(line.left / 341, 6);
    expect(items[0]!.top / page).toBeCloseTo(line.top / 341, 6);
  });

  it("still follows refits that arrive one after another", () => {
    const guard = refitGuard([341]);
    let items = [line];
    let page = 341;
    for (const width of [320, 844, 390, 320, 1000]) {
      const ratios = guard.settle(guard.start(), [width]);
      items = carryPlaced(items, ratios!);
      page = width;
    }
    expect(items[0]!.left / page).toBeCloseTo(line.left / 341, 6);
  });

  it("only records the widths of the refit that landed", () => {
    const guard = refitGuard([341]);
    const first = guard.start();
    const second = guard.start();
    guard.settle(first, [700]);
    guard.settle(second, [390]);
    expect(guard.widths()).toEqual([390]);
  });

  it("refuses a token that has already been overtaken", () => {
    const guard = refitGuard([341]);
    const first = guard.start();
    guard.start();
    expect(guard.settle(first, [300])).toBeNull();
    expect(guard.widths()).toEqual([341]);
  });
});
