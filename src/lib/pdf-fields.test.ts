import {
  fieldLimit,
  nextBoxOnLine,
  optionLabel,
  optionLabels,
  spreadAlongRow,
  tapTarget,
  withinLimit,
} from "./pdf-fields";

const box = (name: string, left: number, top: number, width: number, height = 24) => ({
  name,
  left,
  top,
  width,
  height,
});

// The IRS W-9's Part I, as pdf.js lays it out on a 612pt page (points from the top-left corner).
const ssn = [
  { ...box("ssn1", 417.6, 396, 43.2), maxLen: 3 },
  { ...box("ssn2", 475.2, 396, 28.8), maxLen: 2 },
  { ...box("ssn3", 518.4, 396, 57.6), maxLen: 4 },
];
const ein = [
  { ...box("ein1", 417.6, 348, 28.8), maxLen: 2 },
  { ...box("ein2", 460.8, 348, 100.8), maxLen: 7 },
];
const requester = box("requester", 389.8, 468, 186.2, 38);

describe("fieldLimit", () => {
  it("reads the box's own length", () => {
    expect(fieldLimit(3)).toBe(3);
  });

  it("treats no limit, zero and junk as open-ended", () => {
    expect(fieldLimit(0)).toBeUndefined();
    expect(fieldLimit(undefined)).toBeUndefined();
    expect(fieldLimit(null)).toBeUndefined();
    expect(fieldLimit(Number.NaN)).toBeUndefined();
  });
});

describe("withinLimit", () => {
  it("cuts a value to the box rather than letting the PDF writer refuse it", () => {
    expect(withinLimit("123456789", 3)).toBe("123");
    expect(withinLimit("123456789", 0)).toBe("123456789");
    expect(withinLimit("12", 7)).toBe("12");
  });
});

describe("nextBoxOnLine", () => {
  it("steps along the 3-2-4 TIN boxes and stops at the last one", () => {
    expect(nextBoxOnLine(ssn, ssn[0]!)!.name).toBe("ssn2");
    expect(nextBoxOnLine(ssn, ssn[1]!)!.name).toBe("ssn3");
    expect(nextBoxOnLine(ssn, ssn[2]!)).toBeNull();
  });

  it("keeps the EIN's pair together and never jumps to another row", () => {
    expect(nextBoxOnLine(ein, ein[0]!)!.name).toBe("ein2");
    expect(nextBoxOnLine([...ein, ...ssn, requester], ein[1]!)).toBeNull();
    expect(nextBoxOnLine([...ssn, requester], ssn[2]!)).toBeNull();
  });

  it("only ever moves right", () => {
    expect(nextBoxOnLine(ssn, ssn[1]!)).not.toBe(ssn[0]);
  });
});

describe("tapTarget", () => {
  it("grows a printed 8 pt checkbox to something a thumb can hit, around its centre", () => {
    const out = tapTarget(box("check", 73, 603.7, 8, 8));
    expect(out.width).toBe(20);
    expect(out.height).toBe(20);
    expect(out.left + out.width / 2).toBeCloseTo(77);
    expect(out.top + out.height / 2).toBeCloseTo(607.7);
  });

  it("leaves a box that is already big enough alone", () => {
    const wide = box("name", 58.6, 660, 517.4, 34);
    expect(tapTarget(wide)).toEqual({ left: 58.6, top: 660, width: 517.4, height: 34 });
  });

  it("stops growing at the box above or below, so stacked checkboxes keep their own taps", () => {
    // Two W-9 checkboxes two lines apart, as they sit on screen: 8px tall, 13.25px apart.
    const top = box("individual", 46.4, 100, 5.1, 5.1);
    const under = box("llc", 46.4, 113.25, 5.1, 5.1);
    const a = tapTarget(top, [top, under]);
    const b = tapTarget(under, [top, under]);
    expect(a.top + a.height).toBeLessThanOrEqual(under.top + 0.01);
    expect(b.top).toBeGreaterThanOrEqual(top.top + top.height - 0.01);
    expect(a.top + a.height / 2).toBeCloseTo(102.55);
    expect(b.top + b.height / 2).toBeCloseTo(115.8);
    expect(a.height).toBeGreaterThan(top.height);
  });

  it("lifts a 12 pt text box to a typing height without moving its line", () => {
    const out = tapTarget(box("line", 58.6, 492, 329.45, 14));
    expect(out.height).toBe(20);
    expect(out.top + out.height / 2).toBeCloseTo(492 + 7);
    expect(out.width).toBe(329.45);
  });

  it("keeps the boxes printed along one line from reaching into each other", () => {
    // The W-9 prints its classification boxes 8px wide, 107px apart, all on the same line.
    const row = [
      box("individual", 73, 604, 8, 8),
      box("c-corp", 180, 604, 8, 8),
      box("s-corp", 252, 604, 8, 8),
    ];
    const first = tapTarget(row[0]!, row);
    const second = tapTarget(row[1]!, row);
    expect(first.width).toBe(20);
    expect(first.left + first.width / 2).toBeCloseTo(77);
    expect(first.left + first.width).toBeLessThanOrEqual(second.left);
    expect(second.left + second.width).toBeLessThanOrEqual(tapTarget(row[2]!, row).left);
  });

  it("never reaches past a neighbour's centre when two boxes almost touch", () => {
    const tight = [box("a", 100, 300, 8, 8), box("b", 116, 300, 8, 8)];
    const a = tapTarget(tight[0]!, tight);
    const b = tapTarget(tight[1]!, tight);
    expect(a.left).toBeLessThanOrEqual(100);
    expect(a.left + a.width).toBeLessThanOrEqual(116 + 4 + 0.01);
    expect(b.left).toBeGreaterThanOrEqual(100 + 4 - 0.01);
  });
});

describe("spreadAlongRow", () => {
  it("spreads a pasted SSN across the 3-2-4 boxes instead of dropping six digits", () => {
    expect(spreadAlongRow(ssn, ssn[0]!, "123456789").map((f) => [f.box.name, f.value])).toEqual([
      ["ssn1", "123"],
      ["ssn2", "45"],
      ["ssn3", "6789"],
    ]);
  });

  it("spreads a pasted EIN across its 2-7 pair", () => {
    expect(spreadAlongRow(ein, ein[0]!, "987654321").map((f) => f.value)).toEqual([
      "98",
      "7654321",
    ]);
  });

  it("never invents a box past the end of the row", () => {
    const filled = spreadAlongRow(ein, ein[1]!, "1234567890");
    expect(filled).toHaveLength(1);
    expect(filled[0]!.value).toBe("1234567");
  });

  it("leaves a value that already fits in its own box", () => {
    expect(spreadAlongRow(ssn, ssn[0]!, "12").map((f) => f.value)).toEqual(["12"]);
  });
});

describe("nextBoxOnLine, across the whole form", () => {
  it("doesn't jump ninety points to another group on the same line", () => {
    // The W-9's 3b classification box takes one character and sits on the line of the exemption code box.
    const classification = box("class", 418, 589, 28, 11);
    const exemption = box("exempt", 544, 588, 32, 12);
    expect(nextBoxOnLine([classification, exemption], classification)).toBeNull();
  });
});

describe("optionLabel", () => {
  const countries = [
    { value: "US", label: "United States" },
    { value: "CA", label: "Canada" },
  ];

  it("shows the words behind the code a form stores", () => {
    expect(optionLabel(countries, "US")).toBe("United States");
  });

  it("keeps a value that isn't on the list, as a typed one isn't", () => {
    expect(optionLabel(countries, "Mexico")).toBe("Mexico");
  });
});

describe("optionLabels", () => {
  const country = {
    name: "country",
    type: "choice",
    left: 0,
    top: 0,
    width: 40,
    height: 20,
    options: [
      { value: "US", label: "United States" },
      { value: "CA", label: "Canada" },
    ],
  };

  it("names the option a filled choice box holds", () => {
    expect(optionLabels([country], { country: "US" })).toEqual({ country: "United States" });
  });

  it("names every pick of a list box that takes several", () => {
    expect(optionLabels([country], { country: ["US", "CA"] })).toEqual({
      country: ["United States", "Canada"],
    });
  });

  it("ignores boxes that weren't filled in, or aren't choices", () => {
    expect(optionLabels([country], {})).toEqual({});
    expect(optionLabels([{ ...country, type: "text" }], { country: "US" })).toEqual({});
  });
});
