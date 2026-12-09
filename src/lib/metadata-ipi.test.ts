import { describe, expect, it } from "vitest";
import { emptyMetadata, ipiProblems, ipiWellFormed, savedSchema } from "@/lib/metadata";

const writer = (ipi: string) => ({
  ...emptyMetadata().writers[0]!,
  name: "Ann Lee",
  pro: "ASCAP",
  ipi,
  percentage: "100",
});

describe("an IPI name number is 9 to 11 digits", () => {
  it("accepts blank and 9 to 11 digits", () => {
    for (const v of ["", "   ", "123456789", "1234567890", "12345678901"]) expect(ipiWellFormed(v)).toBe(true);
  });
  it("refuses a shorter or longer number, and one with other characters", () => {
    for (const v of ["12345678", "123456789012", "12-345-6789", "abc123456789"]) expect(ipiWellFormed(v)).toBe(false);
  });
  it("stops a save in either tab, and says which contributor to fix", () => {
    const song = { ...emptyMetadata(), title: "Song", artist: "Me", writers: [writer("12345678")] };
    expect(savedSchema.safeParse(song).success).toBe(false);
    expect(ipiProblems(song)).toEqual(["Writers: Ann Lee"]);
  });
  it("names a publisher in its own group", () => {
    const song = {
      ...emptyMetadata(),
      title: "Song",
      artist: "Me",
      writers: [writer("123456789")],
      publishers: [{ ...emptyMetadata().publishers[0]!, name: "Lee Songs", pro: "", ipi: "1", percentage: "" }],
    };
    expect(ipiProblems(song)).toEqual(["Publishers: Lee Songs"]);
    expect(savedSchema.safeParse(song).success).toBe(false);
  });
});
