import { describe, expect, it } from "vitest";
import { friendlyName } from "./useArtistName";

describe("friendlyName", () => {
  it("keeps a real name untouched", () => {
    expect(friendlyName("Karma Came")).toBe("Karma Came");
    expect(friendlyName("A Came Through writer")).toBe("A Came Through writer");
  });

  it("turns an email into a readable handle, dropping plus-addressing", () => {
    expect(friendlyName("cowriter.check+1796638285525@camethroughaudio.com")).toBe("Cowriter Check");
    expect(friendlyName("karma_came@example.com")).toBe("Karma Came");
    expect(friendlyName("j.doe@example.com")).toBe("J Doe");
  });

  it("never returns an empty heading", () => {
    expect(friendlyName("@example.com")).toBe("Artist");
    expect(friendlyName("+tag@example.com")).toBe("Artist");
  });
});
