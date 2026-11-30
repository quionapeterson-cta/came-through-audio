import { describe, expect, it } from "vitest";
import { agencyOf, readAgencyEmail } from "./agency-invites";

describe("agencyOf", () => {
  it("reads the agency's own sender domain", () => {
    expect(agencyOf("no-reply@soundexchange.com", "You have been added", "")).toBe("SoundExchange");
    expect(agencyOf("member@themlc.com", "Welcome", "")).toBe("The MLC");
    expect(agencyOf("access@ascap.com", "Designated user", "")).toBe("ASCAP");
  });

  it("does not file a newsletter that only mentions an agency", () => {
    // The mail that was filed as a SoundExchange invitation on 2026-11-23: a HubSpot newsletter, a Slack invite link,
    // and the agency named in the copy. It is nobody's invitation and must not sit in Admin → Registrations.
    const mail = {
      from: "1axcdipr4bv1jmgj6pta9grm4af9ukwtmoecpw@bf02x.hubspotemail.net",
      subject: "More than software: Meet the NachoNacho community",
      text: "Join the community: SoundExchange, The MLC and ASCAP are part of the conversation. https://join.slack.com/t/saas-ai-insider/shared_invite/zt-3wavyl0vo",
      html: '<a href="https://join.slack.com/t/saas-ai-insider/shared_invite/zt-3wavyl0vo">Join</a>',
    };
    expect(agencyOf(mail.from, mail.subject, mail.text, mail.html)).toBeNull();
    expect(readAgencyEmail(mail)).toBeNull();
  });

  it("still reads an agency's mailing platform when the mail links to the agency", () => {
    expect(
      agencyOf(
        "noreply@mailer.example.net",
        "You have been added as a guest",
        "Open SX Direct to see the repertoire: https://www.soundexchange.com/direct",
      ),
    ).toBe("SoundExchange");
  });

  it("reads a link in the HTML body too", () => {
    expect(
      agencyOf(
        "noreply@mailer.example.net",
        "Designated user access",
        "Open Member Access to accept.",
        '<a href="https://www.ascap.com/help">Open Member Access</a>',
      ),
    ).toBe("ASCAP");
  });
});
