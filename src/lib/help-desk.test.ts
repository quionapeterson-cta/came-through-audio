import { describe, expect, it, vi } from "vitest";
import {
  askHelpDesk,
  EXPERT_HELP,
  HELP_DESK_TICKET,
  helpActions,
  helpTab,
  localAnswer,
  MAX_HELP_CHARS,
  quickQuestions,
} from "./help-desk";

describe("staying", () => {
  it("answers a cancellation with the two ways to stay, pause first", () => {
    const reply = localAnswer("I want to cancel my subscription");
    expect(reply.text).toMatch(/\$1\.99/);
    expect(reply.text).toMatch(/Catalog Management/);
    expect(reply.text.indexOf("Pause")).toBeLessThan(reply.text.indexOf("artist-seat price"));
    // No yearly limit recited, and the support-only free month is never put to a member here.
    expect(reply.text).not.toMatch(/once every 12 months|once a year|pushed back/i);
    expect(reply.text).not.toMatch(/free month|30 days at no charge|Need More Time/i);
  });
});

const ok = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("running a label", () => {
  it("answers a label question with the label blueprint and the seat prices", () => {
    const reply = localAnswer("I have my own record label, can I use this platform to run it?");
    expect(reply.text).toMatch(/Independent Record Label/);
    expect(reply.text).toMatch(/\$69\.99/);
    expect(reply.text).toMatch(/Group Power Sessions/);
  });
});

describe("quick questions", () => {
  it("fits the workspace tab the member is on", () => {
    expect(helpTab("/workspace?tab=splits")).toBe("splits");
    expect(quickQuestions("/workspace?tab=splits")[0]).toMatch(/split/i);
    expect(quickQuestions("/workspace?tab=health")).toContain("Which PRO should I join?");
    expect(quickQuestions("/workspace?tab=embed").join(" ")).toMatch(/ISWC/);
  });

  it("falls back to questions any visitor can ask", () => {
    expect(quickQuestions("/")).toHaveLength(3);
    expect(quickQuestions("/")).toContain("What's the difference between © and ℗?");
    expect(quickQuestions("/", 2)).toHaveLength(2);
  });
});

describe("action pills", () => {
  it("offers the done-for-you desk where it belongs", () => {
    expect(helpActions("/workspace?tab=health")).toContainEqual({
      label: "Jump to Expert Help →",
      to: EXPERT_HELP,
    });
    expect(helpActions("/workspace?tab=splits")).toContainEqual({
      label: "Let Us Do It For You →",
      to: EXPERT_HELP,
    });
  });

  it("always leaves a way to a person", () => {
    expect(helpActions("/somewhere")).toContainEqual({
      label: "Open the Help Center →",
      to: "/contact",
    });
  });
});

describe("local knowledge base", () => {
  it("answers the two copyrights without the worker", () => {
    const answer = localAnswer("what is the difference between composition and master?");
    expect(answer.source).toBe("local");
    expect(answer.title).toMatch(/Composition/);
    expect(answer.text).toContain("©");
    expect(answer.text).toContain("℗");
  });

  it("understands the copyright symbols on their own", () => {
    const answer = localAnswer("What's the difference between © and ℗?");
    expect(answer.title).toMatch(/Composition/);
    expect(answer.text).toContain("℗");
    expect(localAnswer("copyright of the recording?").title).toMatch(/Composition/);
  });

  it("does not treat an upload question as a copyright question", () => {
    expect(localAnswer("how do I upload a wav file?").title).not.toMatch(/Composition/);
  });

  it("answers a code question with that code", () => {
    expect(localAnswer("what is an ISRC?").text).toContain("ISRC");
    expect(localAnswer("what is an iswc").text).toContain("ISWC");
    expect(localAnswer("what is an ipi number").text).toContain("IPI");
  });

  it("answers a splits question with the two halves", () => {
    const answer = localAnswer("how should two writers split a song 50/50?");
    expect(answer.text).toMatch(/writer share/i);
    expect(answer.text).toMatch(/publisher share/i);
  });

  it("points a done-for-you question at Expert Help", () => {
    const answer = localAnswer("can you register my songs for me?");
    expect(answer.link?.to).toBe(EXPERT_HELP);
  });

  it("never leaves the member with nothing", () => {
    const answer = localAnswer("zzzz qqqq");
    expect(answer.link?.to).toBe(HELP_DESK_TICKET);
    expect(answer.text).toMatch(/support ticket/i);
  });

  it("quotes the real plan prices without the worker", () => {
    const answer = localAnswer("how much does catalog management cost?");
    expect(answer.text).toContain("$89.99");
    expect(answer.text).toContain("$24.99");
    expect(localAnswer("how much is a plan").text).toContain("$44.99");
  });

  it("answers the signing question honestly: producers, not artists", () => {
    const answer = localAnswer("do you sign artists?");
    expect(answer.text).toMatch(/sign producers, not artists/i);
    expect(answer.text).toContain("Karma Came");
    expect(answer.text).toMatch(/announced on the homepage/i);
    expect(answer.text).toMatch(/label services/i);
    expect(answer.text).toMatch(/masters/i);
    expect(answer.text).toMatch(/custom agreement/i);
  });

  it("explains the studio-to-catalog workflow and the tab count", () => {
    expect(localAnswer("what is the studio to catalog workflow?").text).toMatch(/Six steps/i);
    expect(localAnswer("how many tabs are in the dashboard?").text).toMatch(/eight tabs/i);
  });

  it("answers refunds and AI Protection prices", () => {
    const refund = localAnswer("how do refunds work?");
    expect(refund.text).toMatch(/30 days/i);
    expect(refund.text).toContain("billing@camethroughaudio.com");
    const ai = localAnswer("how much is AI Protection?");
    expect(ai.text).toContain("$2.99");
    expect(ai.text).toContain("$24.99");
  });

  it("keeps an artist-seat question on plans, not on signing", () => {
    expect(localAnswer("how do artist seats work?").title).toBe("Plans and prices");
  });
});

describe("the answer order", () => {
  it("answers from Groq when it answers, and asks nothing else", async () => {
    const fetchImpl = vi.fn(async () => ok({ reply: "Groq's answer.", source: "groq" }));
    const reply = await askHelpDesk(
      { message: "what is a master" },
      { url: "https://w.example", fetchImpl: fetchImpl as never },
    );
    expect(reply).toEqual({ text: "Groq's answer.", source: "help-desk" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("sends the question, the route and the last turns to the worker", async () => {
    const fetchImpl = vi.fn(async () => ok({ reply: "ok" }));
    await askHelpDesk(
      {
        message: "what is an isrc",
        currentRoute: "/workspace?tab=embed",
        history: [{ role: "user", content: "hi" }],
      },
      { url: "https://cta-help-desk.example.workers.dev", fetchImpl: fetchImpl as never },
    );
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://cta-help-desk.example.workers.dev");
    expect(JSON.parse(String(init.body))).toMatchObject({
      message: "what is an isrc",
      currentRoute: "/workspace?tab=embed",
      history: [{ role: "user", content: "hi" }],
    });
  });

  it("answers from the help centre when the worker cannot, and says why", async () => {
    const down = await askHelpDesk(
      { message: "what is an isrc" },
      {
        url: "https://w.example",
        fetchImpl: vi.fn(async () => {
          throw new Error("offline");
        }) as never,
      },
    );
    expect(down.source).toBe("local");
    expect(down.text).toContain("ISRC");
    expect(down.degraded).toBe("offline");

    const limited = await askHelpDesk(
      { message: "what is an isrc" },
      {
        url: "https://w.example",
        fetchImpl: vi.fn(async () => ok({ error: "Too many" }, 429)) as never,
      },
    );
    expect(limited.source).toBe("local");
    expect(limited.text).toContain("ISRC");
    expect(limited.degraded).toBe("rate-limited");

    // Groq's own free-plan limit arrives as a 503 with its reason, and still ends at the help centre's answer.
    const deskLimited = await askHelpDesk(
      { message: "what is an isrc" },
      {
        url: "https://w.example",
        fetchImpl: vi.fn(async () =>
          ok({ error: "The Help Desk has hit its limit for now.", reason: "rate-limited" }, 503),
        ) as never,
      },
    );
    expect(deskLimited.source).toBe("local");
    expect(deskLimited.text).toContain("ISRC");
    expect(deskLimited.degraded).toBe("rate-limited");

    const empty = await askHelpDesk(
      { message: "what is an isrc" },
      { url: "https://w.example", fetchImpl: vi.fn(async () => ok({})) as never },
    );
    expect(empty.source).toBe("local");
    expect(empty.text).toContain("ISRC");
    expect(empty.degraded).toBe("offline");
  });

  it("asks the worker nothing when it is not configured", async () => {
    const fetchImpl = vi.fn();
    const reply = await askHelpDesk(
      { message: "what is an isrc" },
      { url: "", fetchImpl: fetchImpl as never },
    );
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(reply.source).toBe("local");
    expect(reply.text).toContain("ISRC");
    expect(reply.degraded).toBeUndefined();
  });

  it("ends a question neither tier can answer at the ticket", async () => {
    const reply = await askHelpDesk(
      { message: "zzzz qqqq" },
      { url: "https://w.example", fetchImpl: vi.fn(async () => ok({}, 503)) as never },
    );
    expect(reply.notFound).toBe(true);
    expect(reply.link?.to).toBe(HELP_DESK_TICKET);
  });

  it("keeps the question within the worker's limit", async () => {
    const fetchImpl = vi.fn(async () => ok({ reply: "ok" }));
    await askHelpDesk(
      { message: "a".repeat(MAX_HELP_CHARS + 200) },
      { url: "https://w.example", fetchImpl: fetchImpl as never },
    );
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).message).toHaveLength(MAX_HELP_CHARS);
  });
});
