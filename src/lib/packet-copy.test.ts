import { describe, expect, it } from "vitest";
import { packetCopyAllowed } from "./packet-copy";

const base = { signerEmail: "Intern@Example.com", senderEmail: "hr@co.com", mailboxes: ["admin@co.com"] };
describe("packetCopyAllowed", () => {
  it("allows the signer, the sender and company mailboxes", () => {
    expect(packetCopyAllowed(" intern@example.com ", base)).toBe(true);
    expect(packetCopyAllowed("hr@co.com", base)).toBe(true);
    expect(packetCopyAllowed("admin@co.com", base)).toBe(true);
  });
  it("refuses any other address", () => {
    expect(packetCopyAllowed("stranger@evil.com", base)).toBe(false);
  });
});
