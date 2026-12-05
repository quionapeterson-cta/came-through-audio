import { describe, it, expect } from "vitest";
import { emptyMetadata } from "@/lib/metadata";
import {
  LIST_DOWNLOAD_STEPS,
  compareList,
  listFormat,
  listGaps,
  matchWork,
  parseDelimited,
  readTable,
  readWorks,
  sameWriter,
  scaledShares,
  spelledDifferently,
  titleCore,
} from "@/lib/agency-lists";
import { societyForPro, withOwnPro } from "@/lib/repertoires";

const track = (id: string, title: string, extra = {}) => ({
  id,
  title,
  artist: "Q",
  updatedAt: "",
  metadata: {
    ...emptyMetadata(),
    title,
    artist: "Q",
    composers: [],
    writers: [
      {
        name: "",
        legalName: "Ann Lee",
        role: "Author/Composer",
        pro: "ASCAP",
        ipi: "00123456789",
        percentage: "50",
      },
      { name: "", legalName: "Bo Ray", role: "Composer", pro: "BMI", ipi: "", percentage: "50" },
    ],
    publishers: [],
    ...extra,
  },
});

/**
 * Each agency's list is described by the document that agency gives (founder, 2026-12-05): every card used to say
 * "CSV, Excel (.xlsx) or BMI PDF", so ASCAP, SESAC, GMR, The MLC and SoundExchange all named a BMI file.
 */
describe("agency list descriptions", () => {
  it("names only the files each agency itself gives, never another agency's document", () => {
    expect(listFormat("bmi")).toMatch(/BMI/);
    expect(listFormat("bmi")).toMatch(/PDF/);
    expect(listFormat("ascap")).toMatch(/ASCAP/);
    expect(listFormat("ascap")).not.toMatch(/BMI|PDF/i);
    expect(listFormat("mlc")).toMatch(/MLC/);
    expect(listFormat("soundexchange")).toMatch(/SoundExchange/);
  });

  it("offers the member's own PRO list before every song carries the PRO, once", () => {
    const bmi = societyForPro("BMI")!;
    const withAscap = withOwnPro([bmi], "ASCAP");
    expect(withAscap.map((s) => s.id)).toContain("ascap");
    expect(withAscap).toHaveLength(2);
    // The same PRO is never offered twice, and one that is already on the list stays as it is.
    expect(withOwnPro(withAscap, "ASCAP")).toHaveLength(2);
    // No PRO on file, or one this build doesn't list: nothing is added.
    expect(withOwnPro([bmi], "")).toEqual([bmi]);
    expect(withOwnPro([bmi], "Not a real PRO")).toEqual([bmi]);
  });

  it("leads to SESAC's own Song Management download as the CSV it gives", () => {
    const steps = LIST_DOWNLOAD_STEPS["sesac"]!.join(" ");
    expect(steps).toMatch(/Song Management/);
    expect(steps).toMatch(/Download \(CSV\)/);
    expect(steps).not.toMatch(/BMI|ASCAP/);
  });

  it("leads to ASCAP's own Works download as the Excel file it gives", () => {
    const steps = LIST_DOWNLOAD_STEPS["ascap"]!.join(" ");
    expect(steps).toMatch(/Download Works/);
    expect(steps).toMatch(/MS\.\s*Excel/);
    expect(steps).not.toMatch(/BMI/);
  });

  it("reads ASCAP's Works download by the headings ASCAP gives it", () => {
    // ASCAP's own catalog carries the ASCAP Work ID, title, writer, publisher, society affiliation, ISWC and share
    // (its Copyright Office filing describes that file), with headings spaced out and a published row skipped.
    const rows = [
      ["ASCAP Catalog Request", "", "", "", "", "", "", ""],
      [
        " ASCAP Work ID ",
        "Work Title",
        "Alternate Title",
        "ISWC",
        "Writer Name",
        "IPI #",
        " Writer Share % ",
        "Society Affiliation",
      ],
      [
        "39283719",
        "Quit Playing With Me",
        "Quit Playing",
        "T9187370996",
        "PETERSON QUI ONA",
        "658645500",
        "50",
        "ASCAP",
      ],
      ["", "", "", "", "STEPHENS CALVIN", "00549852210", "50", "BMI"],
    ];
    const [work] = readWorks(rows);
    expect(work?.workId).toBe("39283719");
    expect(work?.title).toBe("Quit Playing With Me");
    expect(work?.iswc).toBe("T9187370996");
    expect(work?.writers.map((w) => [w.name, w.share, w.ipi, w.pro])).toEqual([
      ["PETERSON QUI ONA", 50, "658645500", "ASCAP"],
      ["STEPHENS CALVIN", 50, "00549852210", "BMI"],
    ]);
  });

  it("reads ASCAP's .xlsx by its Works sheet, with the share the file shows", async () => {
    // The download opens on its Catalog Request sheet, and the Share column is formatted as a percent: the cell holds
    // 0.5 while the member reads 50%, so the sheet and the number are both read the way the list states them.
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const request = wb.addWorksheet("Catalog Request");
    request.addRow(["ASCAP Catalog Request"]);
    request.addRow(["Submitted", "12/05/2026"]);
    const works = wb.addWorksheet("Works");
    works.addRow(["ASCAP Work ID", "Work Title", "ISWC", "Writer Name", "IPI #", "Share %"]);
    const row = works.addRow([
      39283719,
      "Quit Playing With Me",
      "T9187370996",
      "PETERSON QUI ONA",
      "658645500",
      0.5,
    ]);
    row.getCell(6).numFmt = "0%";
    const bytes = (await wb.xlsx.writeBuffer()) as unknown as ArrayBuffer;
    const file = new File([bytes], "ascap.xlsx");
    // jsdom's File has no arrayBuffer(), so the bytes are handed over the way a browser reads them.
    Object.defineProperty(file, "arrayBuffer", { value: async () => bytes });
    const [work] = readWorks(await readTable(file, { id: "ascap", name: "ASCAP" }));
    expect(work?.workId).toBe("39283719");
    expect(work?.title).toBe("Quit Playing With Me");
    expect(work?.writers[0]?.share).toBe(50);
  });

  it("refuses a PDF for an agency whose own list is a spreadsheet", async () => {
    const file = new File(["%PDF-1.7"], "ascap.pdf", { type: "application/pdf" });
    await expect(readTable(file, { id: "ascap", name: "ASCAP" })).rejects.toThrow(/spreadsheet/);
  });
});

describe("agency lists", () => {
  it("reads quoted CSV, finds the heading row and groups one-row-per-writer lists into works", () => {
    const csv =
      'My ASCAP works,,,\n\nWork Title,ISWC,Writer Name,IPI,Share %\n"Midnight, Pt. 2",T-123.456.789-0,"LEE ANN",123456789,50\n,,RAY BO,,50\nGold Teeth,,LEE ANN,123456789,100\n';
    const works = readWorks(parseDelimited(csv));
    expect(works).toHaveLength(2);
    expect(works[0]).toMatchObject({
      title: "Midnight, Pt. 2",
      iswc: "T1234567890",
      writers: [
        { name: "LEE ANN", share: 50, ipi: "123456789" },
        { name: "RAY BO", share: 50 },
      ],
    });
  });

  it("matches by ISRC first, then title, and reports differences in writers, IPIs and shares on any scale", () => {
    const works = readWorks(
      parseDelimited(
        "Title,ISWC,Writer,IPI,Share\nMidnight Pt 2,T1234567890,Lee Ann,123456789,100\nMidnight Pt 2,T1234567890,Ray Bo,,100\nRun It Back,,Lee Ann,999999999,100\nUnknown Song,,Lee Ann,,100",
      ),
    );
    const r = compareList(works, [
      track("a", "Midnight (Pt. 2)", { iswc: "T-123.456.789-0" }),
      track("b", "Run It Back (feat. Zed)"),
      track("c", "Never Registered"),
    ]);
    expect(r.matched.map((m) => m.trackId)).toEqual(["a"]);
    expect(r.differences[0]).toMatchObject({ trackId: "b" });
    expect(r.differences[0]!.issues).toEqual(
      expect.arrayContaining([
        "Bo Ray isn't on the agency's registration",
        "Ann Lee's IPI is 999999999 there, 123456789 here",
        "Ann Lee's share is 100% there, 50% here",
      ]),
    );
    expect(r.notListed).toEqual([{ trackId: "c", title: "Never Registered" }]);
    // Each matched work names the recording it was matched to, so it can't be reused for another recording of the
    // same title; a song with no code names none.
    expect([...r.matched, ...r.differences].map((m) => m.isrc)).toEqual([undefined, undefined]);
    expect(r.extra.map((w) => w.title)).toEqual(["Unknown Song"]);
  });

  it("matches by ISRC before ISWC or title, because that is what the agencies match recordings by", () => {
    const works = readWorks(
      parseDelimited(
        "Title,ISWC,ISRC,Writer,Share\nDifferent Title,T9999999999,USCTA2600001,Ann Lee,100\nMidnight,T1234567890,USCTA2699999,Ann Lee,100",
      ),
    );
    const r = compareList(works, [
      track("a", "Midnight", { iswc: "T1234567890", isrc: "US-CTA-26-00001" }),
    ]);
    const found = [...r.matched, ...r.differences];
    expect(found).toHaveLength(1);
    expect(found[0]!.work?.title).toBe("Different Title");
    // Matched by its own code, which is the recording the work now belongs to.
    expect(found[0]!.isrc).toBe("USCTA2600001");
  });

  it("matches by ISWC before the title, because the ISWC names the composition exactly", () => {
    const works = readWorks(
      parseDelimited(
        "Title,ISWC,ISRC,Writer,Share\nOther Recording,T1234567890,USCTA2600777,Ann Lee,100\nMidnight,T9999999999,USCTA2600888,Ann Lee,100",
      ),
    );
    const r = compareList(works, [track("a", "Midnight", { iswc: "T1234567890" })]);
    const found = [...r.matched, ...r.differences];
    expect(found).toHaveLength(1);
    expect(found[0]!.work?.title).toBe("Other Recording");
  });

  it("breaks a shared title with the writer names, so a re-record isn't confused with the work", () => {
    const works = readWorks(
      parseDelimited(
        "Title,ISWC,Writer,Share\nMidnight,T1111111111,Someone Else,100\nMidnight,T2222222222,Lee Ann,100",
      ),
    );
    const r = compareList(works, [track("a", "Midnight")]);
    const found = [...r.matched, ...r.differences];
    expect(found).toHaveLength(1);
    expect(found[0]!.work?.iswc).toBe("T2222222222");
  });

  it("ignores a version the catalog names and the agency never registers", () => {
    // The founder's own titles, against a BMI list that registers the plain work (2026-11-12).
    const works = readWorks(
      parseDelimited("Title,Writer,Share\nQuit Playing With Me,Lee Ann,100\nBloodline,Lee Ann,100"),
    );
    const r = compareList(works, [
      track("dirty", "Quit Playing With Me - Dirty Version"),
      track("inst", "Quit Playing With Me - Official Instrumental"),
      track("clean", "Bloodline (Clean Version)"),
    ]);
    // Every version is the same work on their list, so it is a difference to settle — never a new song to add.
    expect(r.notListed).toEqual([]);
    expect(r.extra).toEqual([]);
    expect([...r.matched, ...r.differences].map((m) => m.trackId).sort()).toEqual([
      "clean",
      "dirty",
      "inst",
    ]);
  });

  it("recognises an agency still reporting under a retired code, and says what to send them", () => {
    const works = readWorks(
      parseDelimited("Title,ISRC,Writer,Share\nDo You Mind That,QZNMY2291725,Ann Lee,100"),
    );
    // The founder's real case: the catalog holds the live code, SoundExchange still states the retired one.
    const t = track("a", "Do you Mind That?", {
      isrc: "GXESV2623521",
      retiredIscrs: ["QZNMY2291725"],
    });
    expect(matchWork(works, t)).toBe(works[0]);
    const r = compareList(works, [t], "recording", "SoundExchange");
    expect(r.matched).toHaveLength(0);
    const issues = r.differences[0]!.issues;
    expect(issues[0]).toContain("The agency only has the retired ISRC QZNMY2291725");
    // The live code is added next to the old one — never swapped in — because money filed under the old one can still
    // surface, and the member gets it done in their own account or through CTA, never by asking an agency politely
    // (founder, 2026-11-12).
    expect(issues[0]).toContain(
      "Add the recording under its current ISRC GXESV2623521 as an entry of its own and leave the old one open",
    );
    expect(issues[0]).toContain("CTA's Expert Registration Assistance");
    expect(issues[0]).not.toContain("ask them");
    // Paired, and settled: it is not an uncatalogued recording as well.
    expect(r.extra).toHaveLength(0);
  });

  it("is content when the agency keeps both codes, which is the state to aim for", () => {
    const both = readWorks(
      parseDelimited(
        "Title,ISRC,Writer,Share\nDo you Mind That,QZNMY2291725,Ann Lee,100\nDo you Mind That,GXESV2623521,Ann Lee,100",
      ),
    );
    const t = track("a", "Do you Mind That?", {
      isrc: "GXESV2623521",
      retiredIscrs: ["QZNMY2291725"],
    });
    const r = compareList(both, [t], "recording", "SoundExchange");
    expect(r.matched).toHaveLength(1);
    expect(r.differences).toHaveLength(0);
    // The old code's row belongs to the same recording: nothing to chase, nothing "not in your catalog".
    expect(r.extra).toHaveLength(0);
  });

  it("only drops a short version tail, never part of the title itself", () => {
    // A bracket that doesn't name a version is kept, so the looser pass can't swallow a real title.
    expect(titleCore("Song (Part 2)")).not.toBe(titleCore("Song"));
    expect(titleCore("Live and Learn")).toBe(titleCore("Live and Learn"));
    expect(titleCore("Song: Radio Edit")).toBe(titleCore("Song"));
    expect(titleCore("Song - Sped Up")).toBe(titleCore("Song"));
    expect(titleCore("Live and Learn")).toBe(titleCore("Live and Learn"));
  });

  it("reads the list's own gaps without needing a catalog", () => {
    const [w] = readWorks(parseDelimited("Title,Writer,Share\nMidnight,Ann Lee,80"));
    expect(listGaps(w!)).toEqual([
      "No ISRC — The MLC and SoundExchange match a recording by it",
      "No ISWC — your PRO registers the composition by it",
      "A writer with no IPI number",
      "The shares don't add up to 100%",
    ]);
    expect(
      listGaps({
        ...w!,
        isrc: "USCTA2600001",
        iswc: "T1234567890",
        writers: [{ name: "Ann Lee", share: 100, ipi: "123456789" }],
      }),
    ).toEqual([]);
    // A SoundExchange list is recordings: the ISRC is the only thing it is matched by.
    expect(listGaps(w!, true)).toEqual(["No ISRC — SoundExchange matches a recording by it"]);
  });

  it("compares recording lists by presence only", () => {
    const works = readWorks(parseDelimited("ISRC,Track Title,Artist\nUSCTA2600001,Midnight,Q"));
    const r = compareList(
      works,
      [track("a", "Midnight", { isrc: "US-CTA-26-00001" })],
      "recording",
    );
    expect(r.matched).toHaveLength(1);
  });

  it("reads a Version column and a version inside a title, and keeps the title as the list prints it", () => {
    const works = readWorks(
      parseDelimited(
        "Title,Version,ISRC,Artist\nBloodline,,GBSMU2963386,Karma Came\nQuit Playing With Me (Clean Version),,QT6HW2687935,Karma Came\nAM PM,Radio Edit,QT6HX2656773,Karma Came",
      ),
    );
    expect(works[0]).toMatchObject({ title: "Bloodline", artist: "Karma Came" });
    expect(works[0]!.version).toBeUndefined();
    expect(works[1]).toMatchObject({
      title: "Quit Playing With Me (Clean Version)",
      coreTitle: "Quit Playing With Me",
      version: "Clean Version",
    });
    expect(works[2]).toMatchObject({ title: "AM PM", version: "Radio Edit" });
    expect(works[2]!.coreTitle).toBeUndefined();
  });

  it("never invents a version on a recording the list calls plainly", () => {
    const works = readWorks(parseDelimited("Title,ISRC,Artist\nBloodline,GBSMU2963386,Karma Came"));
    // The catalog's own version field is not part of its title, so it can't make a name difference on a plain Bloodline.
    const r = compareList(
      works,
      [track("a", "Bloodline", { isrc: "GBSMU2963386", version: "Deluxe" })],
      "recording",
    );
    expect(r.matched).toHaveLength(1);
    expect(r.differences).toHaveLength(0);
  });

  it("treats a second code under one title as another recording of it, never an isolated mismatch", () => {
    const works = readWorks(
      parseDelimited("Title,ISRC\nBig Swag,QZNMY2291720\nBig Swag,QZNMY2291727"),
    );
    const r = compareList(works, [track("a", "Big Swag", { isrc: "QZNMY2291720" })], "recording");
    expect(r.matched).toHaveLength(1);
    expect(r.extra).toEqual([]);
    expect(r.differences).toHaveLength(1);
    expect(r.differences[0]!.issues[0]).toContain(
      'The agency holds a second ISRC for "Big Swag": QZNMY2291727',
    );
  });

  it("reports nothing when the agency keeps both the current and the retired code", () => {
    const works = readWorks(
      parseDelimited("Title,ISRC\nDo you Mind That,QZNMY2291725\nDo you Mind That,GXESV2623521"),
    );
    const t = track("a", "Do you Mind That?", {
      isrc: "GXESV2623521",
      retiredIscrs: ["QZNMY2291725"],
    });
    const r = compareList(works, [t], "recording");
    expect(r.differences).toHaveLength(0);
    expect(r.extra).toHaveLength(0);
  });

  it("compares a version as a version, and waits while the catalog's own version is unreleased", () => {
    const works = readWorks(
      parseDelimited("Title,ISRC\nQuit Playing With Me (Clean Version),QT6HW2687935"),
    );
    const r = compareList(
      works,
      [track("a", "Quit Playing With Me", { isrc: "QT6HW2687935", version: "Radio edit" })],
      "recording",
    );
    expect(r.differences[0]!.issues).toEqual([
      expect.stringContaining(
        'The agency has version "Clean Version", your catalog has "Radio edit"',
      ),
    ]);
    // A clean version the catalog holds but has not released waits for release day instead of reading as a mismatch.
    const waiting = compareList(
      readWorks(parseDelimited("Title,ISRC\nBloodline,GBSMU2963386")),
      [track("b", "Bloodline (Clean Version)", { isrc: "GBSMU2963386" })],
      "recording",
    );
    expect(waiting.differences[0]!.issues[0]).toContain("is not released yet");
  });

  it("never makes a capital letter, or a version the list doesn't name, a difference", () => {
    const works = readWorks(parseDelimited("Title,ISRC,Artist\nAM PM,QT6HX2656773,KARMA CAME"));
    const r = compareList(
      works,
      [track("a", "AM PM", { isrc: "QT6HX2656773", artist: "Karma Came" })],
      "recording",
    );
    expect(r.matched).toHaveLength(1);
    expect(r.differences).toHaveLength(0);
  });

  it("explains when it can't find the columns", () => {
    expect(() =>
      readWorks([
        ["a", "b"],
        ["1", "2"],
      ]),
    ).toThrow(/title or ISRC column/);
  });
});

import { bmiPdfRows as _bmiPdfRows, readWorks as _readWorks } from "./agency-lists";
describe("BMI Catalog Detail PDF", () => {
  it("reads each work with its writers, skipping the publisher", () => {
    const items = [
      "10K",
      "07/01/2025",
      "T3335071513",
      "74058036",
      "Participant Name",
      "Work Name:",
      "PETERSON QUI ONA LASHAY",
      "W",
      "100.00%",
      "BMI",
      "00658645500",
      "STEPHENS CALVIN ANDRE",
      "W",
      "100.00%",
      "BMI",
      "00549852210",
      "MANUSCRIPT",
      "P",
      "0.00%",
      "NA",
      "00686021835",
      "BEAUTY KING",
      "06/06/2017",
      "24494803",
      "Participant Name",
      "PARIS JOSHUA",
      "W",
      "33.00%",
      "NA",
      "PETERSON QUI ONA LASHAY",
      "W",
      "167.00%",
      "BMI",
      "00658645500",
    ];
    const works = _readWorks(_bmiPdfRows(items));
    expect(works).toHaveLength(2);
    expect(works[0]).toMatchObject({ title: "10K", workId: "74058036", iswc: "T3335071513" });
    expect(works[0]!.writers.map((w) => w.name)).toEqual([
      "PETERSON QUI ONA LASHAY",
      "STEPHENS CALVIN ANDRE",
    ]);
    expect(works[1]!.writers[0]).toMatchObject({ name: "PARIS JOSHUA", share: 33, ipi: undefined });
  });
});

describe("BMI's 200% column and its spelling of a name", () => {
  it("reads the writer's half and the publisher's half on the composition's 100% scale", () => {
    const [w] = readWorks(
      parseDelimited("Title,Writer,Share\nBig Booty Bouncing,PETERSON QUI ONA LASHAY,200"),
    );
    expect(scaledShares(w!.writers)).toEqual([100]);
    // Two writers BMI prints at 100% each are 50/50 of the composition, which is what the catalog holds.
    expect(
      scaledShares([
        { name: "A", share: 100 },
        { name: "B", share: 100 },
      ]),
    ).toEqual([50, 50]);
  });

  it("sees one writer behind an agency's middle name, title and word order", () => {
    expect(sameWriter("PETERSON QUI ONA LASHAY", "Qui-Ona Peterson")).toBe(true);
    expect(sameWriter("STEPHENS CALVIN ANDRE JR (MR)", "Calvin Andre Stephens Jr")).toBe(true);
    expect(sameWriter("LEE ANN", "Ann Lee")).toBe(true);
    expect(sameWriter("Ann Lee", "Bo Ray")).toBe(false);
    expect(sameWriter("Lee", "Ann Lee")).toBe(false);
  });

  it("says the share is right and the full registered name is the only thing to fix when BMI prints 200%", () => {
    const [w] = readWorks(
      parseDelimited(
        "Title,Writer,Share\nBig Booty Bouncing feat. OG PI,PETERSON QUI ONA LASHAY,200",
      ),
    );
    const me = {
      ...emptyMetadata(),
      title: "Big Booty Bouncing",
      artist: "Q",
      iswc: "",
      isrc: "",
      writers: [
        {
          name: "",
          legalName: "Qui-Ona Peterson",
          role: "Author/Composer" as const,
          pro: "BMI",
          ipi: "",
          percentage: "100",
        },
      ],
      composers: [],
    };
    const r = compareList(
      [w!],
      [{ id: "a", title: me.title, artist: "Q", updatedAt: "", metadata: me }],
    );
    expect(r.differences).toHaveLength(1);
    // The person and the share both match; only the name needs bringing up to the registration, and the sentence says
    // exactly which name to put there — the founder's own case: "Qui-Ona Peterson" finds nothing at BMI.
    expect(r.differences[0]!.issues).toEqual([
      'The agency has PETERSON QUI ONA LASHAY where your catalog has Qui-Ona Peterson — repertoire search matches the registered name exactly, so the legal name here has to read "Qui-Ona Lashay Peterson"',
    ]);
  });

  it("flags a real name difference, so the catalog can be brought up to the registration", () => {
    const [w] = readWorks(
      parseDelimited("Title,Writer,Share\nBloodline,STEPHENS CALVIN ANDRE JR (MR),100"),
    );
    const me = {
      ...emptyMetadata(),
      title: "Bloodline",
      artist: "Q",
      iswc: "",
      isrc: "",
      writers: [
        {
          name: "",
          legalName: "Calvin Stephens",
          role: "Author/Composer" as const,
          pro: "BMI",
          ipi: "",
          percentage: "100",
        },
      ],
      composers: [],
    };
    const r = compareList(
      [w!],
      [{ id: "a", title: "Bloodline", artist: "Q", updatedAt: "", metadata: me }],
    );
    expect(r.differences[0]!.issues).toEqual([
      'The agency has STEPHENS CALVIN ANDRE JR (MR) where your catalog has Calvin Stephens — repertoire search matches the registered name exactly, so the legal name here has to read "Calvin Andre Stephens"',
    ]);
    // Word order and the "MR" title on their own are not a difference; a missing middle name and suffix are.
    expect(spelledDifferently("STEPHENS CALVIN ANDRE JR (MR)", "Calvin Andre Stephens Jr")).toBe(
      false,
    );
  });
});

describe("a work filed under another name", () => {
  const work = (title: string) => ({
    title,
    iswc: "T9187370996",
    isrc: "",
    workId: "1",
    writers: [{ name: "PETERSON QUI ONA LASHAY", share: 100, ipi: "" }],
  });
  const song = (title: string, alternateTitles: string[] = []) => ({
    id: "a",
    title,
    artist: "Karma Came",
    updatedAt: "",
    metadata: {
      ...emptyMetadata(),
      title,
      artist: "Karma Came",
      iswc: "T9187370996",
      alternateTitles,
      writers: [
        {
          name: "",
          legalName: "Qui-Ona Lashay Peterson",
          role: "Author/Composer" as const,
          pro: "BMI",
          ipi: "",
          percentage: "100",
        },
      ],
      composers: [],
    },
  });

  it("matches a work the member has already saved as an alternate title", () => {
    const r = compareList(
      [work("TWENTY FOUR SEVEN")],
      [song("24/7 Love", ["TWENTY FOUR SEVEN"])],
      "composition",
      "BMI",
    );
    expect(r.notListed).toHaveLength(0);
    expect(r.matched).toHaveLength(1);
    expect(r.differences).toHaveLength(0);
  });

  it("reports the two titles when neither side lists the other, because a work is found by its registered title", () => {
    const r = compareList([work("TWENTY FOUR SEVEN")], [song("24/7 Love")], "composition", "BMI");
    expect(r.differences[0]!.issues).toContain(
      'The agency registers this work as "TWENTY FOUR SEVEN", your catalog says "24/7 Love" — a work is found by its registered title, so the two names have to match or yours has to be saved as an alternate title',
    );
  });

  it("reads numbers as words as one title, so 24/7 Love is TWENTY FOUR SEVEN LOVE", () => {
    const r = compareList(
      [work("TWENTY FOUR SEVEN LOVE")],
      [song("24/7 Love")],
      "composition",
      "BMI",
    );
    expect(r.differences).toHaveLength(0);
    expect(r.matched).toHaveLength(1);
  });
});

import { describe as societyDescribe, expect as societyExpect, it as societyIt } from "vitest";
import { listGaps as gapsFor } from "@/lib/agency-lists";

societyDescribe("what a society's own list leaves out", () => {
  const work = {
    title: "Bloom",
    iswc: "T1234567890",
    isrc: "",
    workId: "1",
    writers: [{ name: "Ann Lee", share: 100, ipi: "123456789" }],
  };
  societyIt(
    "never calls a BMI or ASCAP work missing an ISRC, because a PRO registers the composition",
    () => {
      societyExpect(gapsFor(work, false, "bmi")).toEqual([]);
      societyExpect(gapsFor(work, false, "ascap")).toEqual([]);
      societyExpect(gapsFor(work, false, "sesac")).toEqual([]);
      societyExpect(gapsFor(work, false, "gmr")).toEqual([]);
    },
  );
  societyIt("still names it for The MLC, which matches recordings by ISRC", () => {
    societyExpect(gapsFor(work, false, "mlc")).toEqual([
      "No ISRC — The MLC and SoundExchange match a recording by it",
    ]);
  });
  societyIt("keeps the old wording when the society isn't known", () => {
    societyExpect(gapsFor(work)).toEqual([
      "No ISRC — The MLC and SoundExchange match a recording by it",
    ]);
  });
});

import { describe as halfDescribe, expect as halfExpect, it as halfIt } from "vitest";
import {
  bmiPdfRows as pdfRows,
  matchWork as match,
  readWorks as readList,
} from "@/lib/agency-lists";
import { emptyContributor as writerRow } from "@/lib/metadata";

halfDescribe("both halves of a BMI list", () => {
  const items = [
    "Bloom",
    "Jan 2, 2026",
    "T1234567890",
    "123456789",
    "Participant Name",
    "LEE ANN",
    "W",
    "50%",
    "ASCAP",
    "123456789",
    "LEE SONGS",
    "P",
    "50%",
    "ASCAP",
    "987654321",
    "Participant Name",
  ];
  halfIt("keeps the publisher row instead of dropping it", () => {
    const rows = pdfRows(items);
    halfExpect(rows.some((r) => r[4] === "Publisher")).toBe(true);
    const [work] = readList(rows);
    halfExpect(work!.writers.map((w) => w.name)).toEqual(["LEE ANN"]);
    halfExpect(work!.publishers?.map((p) => p.name)).toEqual(["LEE SONGS"]);
  });
  halfIt("names a publisher with no IPI, because the agency matches it by one", () => {
    const rows = pdfRows([
      "Bloom",
      "Jan 2, 2026",
      "T1234567890",
      "123456789",
      "Participant Name",
      "LEE ANN",
      "W",
      "50%",
      "ASCAP",
      "123456789",
      "LEE SONGS",
      "P",
      "50%",
      "ASCAP",
      "",
      "Participant Name",
    ]);
    const [work] = readList(rows);
    halfExpect(work!.publishers?.[0]?.name).toBe("LEE SONGS");
    halfExpect(gapsFor(work!, false, "bmi")).toContain("A publisher with no IPI number");
  });
});

halfDescribe("a shared title", () => {
  const works = [
    { title: "Bloom", iswc: "", isrc: "", workId: "1", writers: [{ name: "Ann Lee", share: 100 }] },
    { title: "Bloom", iswc: "", isrc: "", workId: "2", writers: [{ name: "Bo Ray", share: 100 }] },
  ];
  const song = (name: string) => ({
    title: "Bloom",
    metadata: {
      writers: [{ ...writerRow(), name, legalName: name, role: "Author/Composer" }],
      iswc: "",
      isrc: "",
    },
  });
  halfIt("matches the work whose writers agree", () => {
    halfExpect(match(works, song("Bo Ray"))?.workId).toBe("2");
  });
  halfIt(
    "refuses to guess when no writer agrees, so another writer's registration is never pinned on the song",
    () => {
      halfExpect(match(works, song("Cal Ray"))).toBeUndefined();
    },
  );
});

import { describe as clashDescribe, expect as clashExpect, it as clashIt } from "vitest";
import { clashIssues as diagnosis, compareList as compare } from "@/lib/agency-lists";

clashDescribe("a title clash", () => {
  const list = [
    { title: "Bloom", iswc: "", isrc: "", workId: "1", writers: [{ name: "Ann Lee", share: 100 }] },
    { title: "Bloom", iswc: "", isrc: "", workId: "2", writers: [{ name: "Bo Ray", share: 100 }] },
  ];
  const track = {
    id: "t1",
    title: "Bloom",
    artist: "Q",
    updatedAt: "",
    metadata: {
      ...emptyMetadata(),
      iswc: "",
      isrc: "",
      writers: [{ ...writerRow(), name: "Cal Ray", legalName: "Cal Ray", role: "Author/Composer" }],
    },
  };

  clashIt("is diagnosed instead of being called not on the list", () => {
    const result = compare(list, [track as never], "composition", "ASCAP");
    clashExpect(result.notListed).toEqual([]);
    clashExpect(result.clashes).toHaveLength(1);
    // The list's own works are accounted for, so the fill dialog never offers to add them as new songs.
    clashExpect(result.extra).toEqual([]);
  });
  clashIt("says what is wrong and what each cause needs", () => {
    const issues = diagnosis(list[0]!, track.metadata, "ASCAP");
    clashExpect(issues[0]).toContain("none of its writers are on your song");
    clashExpect(issues[0]).toContain("Ann Lee");
    clashExpect(issues.join(" ")).toContain("My Catalog");
    clashExpect(issues.join(" ")).toContain("another writer's song");
  });
  clashIt("still reports a title the list does not have at all", () => {
    const result = compare(
      list,
      [{ ...track, id: "t2", title: "Amber" } as never],
      "composition",
      "ASCAP",
    );
    clashExpect(result.clashes).toEqual([]);
    clashExpect(result.notListed.map((n) => n.trackId)).toEqual(["t2"]);
  });
});
