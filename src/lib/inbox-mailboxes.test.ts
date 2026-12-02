import { describe, expect, it } from "vitest";
import { resolveAccess } from "./departments";
import { INBOX_MAILBOXES, INBOX_ADDRESS, mailboxesFor } from "./inbox-mailboxes";

/**
 * Who reads the company inbox (founder, 2026-11-19). The panel draws its filters from `mailboxesFor` and every server
 * read is narrowed to the same list, so a super admin who could not open a mailbox would be a page with no mail on it,
 * and a support employee who could would be reading another desk's correspondence.
 */
const staff = (role: string, departments: string[] = []) =>
  resolveAccess([{ role, departments }]);

describe("who may read the company inbox", () => {
  it("gives a super admin every mailbox, including the security and legal desks", () => {
    expect(mailboxesFor(staff("super_admin"))).toEqual([...INBOX_MAILBOXES]);
    expect(mailboxesFor(staff("super_admin"))).toContain("security");
    expect(mailboxesFor(staff("super_admin"))).toContain("legal");
  });

  it("gives each desk only its own mailboxes", () => {
    expect(mailboxesFor(staff("department_lead", ["registration"]))).toEqual(["registrations"]);
    expect(mailboxesFor(staff("department_lead", ["marketing"]))).toEqual([
      "marketing",
      "partners",
      "collaborate",
    ]);
    expect(mailboxesFor(staff("department_lead", ["billing"]))).toEqual(["billing"]);
  });

  it("gives Support no inbox: info@ arrives as a ticket, not as mail here", () => {
    expect(mailboxesFor(staff("department_lead", ["support"]))).toEqual([]);
    expect(mailboxesFor(staff("employee", ["support"]))).toEqual([]);
  });

  it("gives a desk's team its own mailboxes, because the desk answers them", () => {
    // The panel hands the tab to the department (visibleTabs), so the server must hand its employees the same boxes.
    expect(mailboxesFor(staff("employee", ["marketing"]))).toEqual([
      "marketing",
      "partners",
      "collaborate",
    ]);
    expect(mailboxesFor(staff("employee", ["registration"]))).toEqual(["registrations"]);
    expect(mailboxesFor(staff("employee", ["billing"]))).toEqual(["billing"]);
  });

  it("gives no inbox to a desk that does not answer one", () => {
    expect(mailboxesFor(staff("employee", ["support"]))).toEqual([]);
    expect(mailboxesFor(staff("project_manager"))).toEqual([]);
    expect(mailboxesFor(null)).toEqual([]);
  });

  it("names every mailbox address on our own domain, once each", () => {
    const addresses = Object.values(INBOX_ADDRESS);
    expect(addresses).toHaveLength(INBOX_MAILBOXES.length + 1); // info@ is inbound-only
    expect(new Set(addresses).size).toBe(addresses.length);
    for (const address of addresses) expect(address).toMatch(/^[a-z]+@camethroughaudio\.com$/);
  });
});
