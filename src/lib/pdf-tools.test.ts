import { PDFArray, PDFBool, PDFDocument, PDFName, PDFString } from "pdf-lib";
import { buildPdf, signedFileName, toBase64 } from "./pdf-tools";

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
