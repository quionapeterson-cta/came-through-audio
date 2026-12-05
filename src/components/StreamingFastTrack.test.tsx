import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { toast } from "sonner";
import { emptyMetadata } from "@/lib/metadata";
import { writeIntake } from "@/lib/intake-session";
import { STORED_LISTS_KEY, STORED_READER } from "@/lib/discrepancy-treatments";

const saveTrack = vi.fn(async (_m: unknown, _u: string, id?: string) => id ?? "new-id");
const listTracks = vi.fn();
vi.mock("@/lib/catalog", () => ({
  saveTrack: (...a: [unknown, string, string?]) => saveTrack(...a),
  listTracks: (u?: string) => listTracks(u),
}));
vi.mock("@/lib/artist-profile", async (orig) => ({
  ...(await orig<typeof import("@/lib/artist-profile")>()),
  loadProfile: () => null,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// The pull every test answers with, unless a test replaces it: three tracks, two of them one recording on a single and
// an album (uniqueRecordings counts each recording once).
const { fastTrack } = vi.hoisted(() => ({ fastTrack: vi.fn() }));
const discography = {
  artist: { id: "A", name: "Karma Came" },
  source: "spotify",
  trackCount: 3,
  withIsrc: 3,
  truncated: false,
  fetchedAt: "2026-11-09T00:00:00Z",
  releases: [
    {
      id: "s",
      title: "Bossed Out",
      recordType: "single",
      tracks: [{ title: "Bossed Out", artist: "Karma Came", isrc: "GBSMU3483169" }],
    },
    {
      id: "b",
      title: "BAM",
      recordType: "album",
      upc: "5057917928823",
      tracks: [
        { title: "Bossed Out", artist: "Karma Came", isrc: "GBSMU3483169", position: 3 },
        { title: "Boys After Me", artist: "Karma Came", isrc: "GBSMU2956927", position: 6 },
      ],
    },
  ],
};
vi.mock("@/lib/fast-track.functions", () => ({
  runStreamingFastTrack: (...args: unknown[]) => fastTrack(...args),
}));

const { StreamingFastTrack } = await import("@/components/StreamingFastTrack");

const mine = {
  ...emptyMetadata(),
  title: "Bossed Out",
  artist: "Karma Came",
  album: "BAM",
  isrc: "US-CTA-16-00003",
  lyrics: "my words",
};

// Every pull answers with the same discography unless a test replaces it, so no test waits on a missing mock.
beforeEach(() => {
  fastTrack.mockResolvedValue({
    ok: true,
    kind: "discography",
    mlcActive: false,
    matches: [],
    discography,
  });
});

describe("StreamingFastTrack catalog prefill", () => {
  beforeEach(() => {
    saveTrack.mockClear();
    listTracks.mockResolvedValue([
      { id: "t1", title: "Bossed Out", artist: "Karma Came", updatedAt: "", metadata: mine },
    ]);
  });

  async function pull() {
    render(<StreamingFastTrack userId="u1" canCatalog />);
    fireEvent.change(screen.getByPlaceholderText("Your artist name"), {
      target: { value: "Karma Came" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Pull my streaming releases/ }));
    // Bossed Out is on the single and the album: one recording, so two songs to add, not three.
    fireEvent.click(await screen.findByRole("button", { name: /Add 2 released tracks/ }));
  }

  it("asks about a song already in My Catalog instead of skipping or duplicating it", async () => {
    await pull();
    expect(await screen.findByText(/1 song looks like one already in My Catalog/)).toBeTruthy();
    expect(saveTrack).not.toHaveBeenCalled();
    expect(listTracks).toHaveBeenCalledWith("u1");
    fireEvent.click(screen.getByRole("radio", { name: "Use Spotify's" }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm and save/ }));
    await waitFor(() => expect(saveTrack).toHaveBeenCalledTimes(2));
    const update = saveTrack.mock.calls.find((c) => c[2] === "t1")!;
    // The released code and the album's UPC land on the member's entry; their lyrics stay.
    expect(update[0]).toMatchObject({
      isrc: "GBSMU3483169",
      upc: "5057917928823",
      album: "BAM",
      lyrics: "my words",
    });
    expect(
      saveTrack.mock.calls.some(
        (c) => (c[0] as { title: string }).title === "Boys After Me" && c[2] === undefined,
      ),
    ).toBe(true);
  });

  it("leaves the entry alone when the member keeps theirs", async () => {
    await pull();
    fireEvent.click(await screen.findByRole("button", { name: /Confirm and save/ }));
    await waitFor(() => expect(saveTrack).toHaveBeenCalledTimes(1));
    expect(saveTrack.mock.calls[0]![2]).toBeUndefined();
  });

  it("keeps the pulled artist's name on a phone from squeezing to one word per line", async () => {
    await pull();
    const name = screen.getByText("Karma Came", { selector: "b.text-lg" });
    const column = name.parentElement!;
    // The chip beside the name keeps its own width, so a phone without a floor on this column shrank it to
    // about 75px and "Karma Came" read as "Kar/ma/Cam/e", with the counts stacked one word per line.
    expect(column.className).toContain("flex-1");
    expect(column.className).toMatch(/\bmin-w-\[9rem\]/);
    const chip = column.parentElement!.querySelector(":scope > span")!;
    expect(chip.textContent).toContain("Recording side");
    // The chip takes its own line, at the right, instead of taking the room the name needs.
    expect(chip.className).toContain("ml-auto");
  });
});

/**
 * A phone has to be able to put a link in, and the browser's own paste is how it does that. These tests hold the field's
 * shape, the one rule that makes a paste land (nothing here cancels it or writes over what the browser inserted), and the
 * one thing a pasted link is cleaned of: whitespace, and nothing else.
 */
/**
 * A released track's composition is matched only through a source that actually answers (founder, 2026-12-05): until our
 * MLC lookup is active, a work says Not yet verified and the field offers the member's own official catalog. A work on a
 * list they uploaded reads verified, because that list is the agency's own export.
 */
describe("StreamingFastTrack composition checks", () => {
  beforeEach(() => {
    window.localStorage.clear();
    fastTrack.mockResolvedValue({
      ok: true,
      kind: "discography",
      mlcActive: false,
      matches: [
        {
          title: "Bossed Out",
          artist: "Karma Came",
          isrc: "GBSMU3483169",
          status: "unverified",
          source: "none",
          note: "",
        },
        {
          title: "Bossed Out",
          artist: "Karma Came",
          isrc: "GBSMU3483169",
          status: "unverified",
          source: "none",
          note: "",
        },
        {
          title: "Boys After Me",
          artist: "Karma Came",
          isrc: "GBSMU2956927",
          status: "unverified",
          source: "none",
          note: "",
        },
      ],
      discography,
    });
    saveTrack.mockReset();
    saveTrack.mockResolvedValue("new-id");
    listTracks.mockResolvedValue([]);
  });

  async function pull(onAgencyCatalog?: () => void) {
    render(<StreamingFastTrack userId="u1" canCatalog onAgencyCatalog={onAgencyCatalog} />);
    fireEvent.change(screen.getByPlaceholderText("Your artist name"), {
      target: { value: "Karma Came" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Pull my streaming releases/ }));
    await screen.findAllByText("Not yet verified");
  }

  it("points a Not yet verified work at the member's own catalog, not The MLC's search", async () => {
    await pull(vi.fn());
    expect(screen.getAllByRole("button", { name: /Add your official catalog/ })).toHaveLength(3);
    expect(screen.queryByRole("link", { name: /Check at The MLC/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /copy title/ })).toBeNull();
  });

  it("shows a work on a list the member uploaded as verified, and names the list", async () => {
    writeIntake("u1", STORED_LISTS_KEY, {
      byId: {
        ascap: {
          file: "ascap.csv",
          reader: STORED_READER,
          result: {
            works: 1,
            matched: [
              {
                trackId: "t9",
                title: "Boys After Me",
                isrc: "GBSMU2956927",
                work: { title: "Boys After Me", iswc: "", isrc: "", workId: "", writers: [] },
                issues: [],
              },
            ],
            differences: [],
            clashes: [],
            notListed: [],
            extra: [],
          },
        },
      },
    });
    await pull(vi.fn());
    const chip = screen.getByText("Verified in your agency list");
    expect(chip.closest("span")?.title).toMatch(/ascap\.csv/);
    expect(chip.closest("span")?.title).toMatch(/ASCAP/);
    // The note above names the state too; the two Bossed Out chips are the only ones left unverified.
    expect(screen.getAllByRole("button", { name: /Add your official catalog/ })).toHaveLength(2);
  });

  it("never verifies a song from a work the same title was matched to on another recording", async () => {
    // The member's list holds "Boys After Me" against a different recording with that title, so this song's work is not
    // the one that was matched — a title alone must never carry the confirmation across (founder, 2026-12-05).
    writeIntake("u1", STORED_LISTS_KEY, {
      byId: {
        ascap: {
          file: "ascap.csv",
          reader: STORED_READER,
          result: {
            works: 1,
            matched: [
              {
                trackId: "t9",
                title: "Boys After Me",
                isrc: "GBSMU0000001",
                work: { title: "Boys After Me", iswc: "", isrc: "", workId: "", writers: [] },
                issues: [],
              },
            ],
            differences: [],
            clashes: [],
            notListed: [],
            extra: [],
          },
        },
      },
    });
    await pull(vi.fn());
    expect(screen.queryByText("Verified in your agency list")).toBeNull();
    expect(screen.getAllByRole("button", { name: /Add your official catalog/ })).toHaveLength(3);
  });

  it("never verifies a song a list only flagged as the same title with different writers", async () => {
    // The comparison names the agency's own work here, not this song's: "Boys After Me" is on the list under another
    // writer, so it must never read as verified, and the far more tempting title match is exactly the trap.
    writeIntake("u1", STORED_LISTS_KEY, {
      byId: {
        ascap: {
          file: "ascap.csv",
          reader: STORED_READER,
          result: {
            works: 1,
            matched: [],
            differences: [],
            clashes: [
              {
                trackId: "t1",
                title: "Boys After Me",
                work: {
                  title: "Boys After Me",
                  iswc: "",
                  isrc: "",
                  workId: "",
                  writers: [{ name: "Ann Lee" }],
                },
                issues: [],
              },
            ],
            notListed: [],
            extra: [],
          },
        },
      },
    });
    await pull(vi.fn());
    expect(screen.queryByText("Verified in your agency list")).toBeNull();
    expect(screen.getAllByRole("button", { name: /Add your official catalog/ })).toHaveLength(3);
  });

  it("reads a list saved by an older reader again before it leaves a song unverified", async () => {
    // Saved before the reader wrote each matched work's own recording code, so it is read again against My Catalog and
    // the chip reads that work's confirmation instead of the old save's silence (founder, 2026-12-05).
    writeIntake("u1", STORED_LISTS_KEY, {
      byId: {
        ascap: {
          file: "ascap.csv",
          reader: STORED_READER - 1,
          result: {
            works: 1,
            matched: [
              {
                trackId: "t9",
                title: "Boys After Me",
                work: { title: "Boys After Me", iswc: "", isrc: "", workId: "", writers: [] },
                issues: [],
              },
            ],
            differences: [],
            clashes: [],
            notListed: [],
            extra: [],
          },
        },
      },
    });
    listTracks.mockResolvedValue([
      {
        id: "t9",
        title: "Boys After Me",
        artist: "Karma Came",
        updatedAt: "",
        metadata: {
          ...emptyMetadata(),
          title: "Boys After Me",
          artist: "Karma Came",
          isrc: "GBSMU2956927",
        },
      },
    ]);
    await pull(vi.fn());
    const chip = await screen.findByText("Verified in your agency list");
    expect(chip.closest("span")?.title).toMatch(/ascap\.csv/);
  });

  it("opens the member's own agency intake from the chip", async () => {
    const onAgencyCatalog = vi.fn();
    await pull(onAgencyCatalog);
    fireEvent.click(screen.getAllByRole("button", { name: /Add your official catalog/ })[0]!);
    expect(onAgencyCatalog).toHaveBeenCalledTimes(1);
  });
});

describe("StreamingFastTrack pasted links", () => {
  // The pull tests above leave the sitting in localStorage, which prefills the next mount with that name.
  beforeEach(() => window.localStorage.clear());

  const clipboard = (text: string) => ({
    getData: (type: string) => (type === "text/plain" ? text : ""),
  });
  /** What a paste carries when the link is a URL or an HTML anchor, not the plain text a keyboard copies. */
  const transfer = (type: string, value: string) =>
    ({
      types: [type],
      getData: (asked: string) => (asked === type ? value : ""),
    }) as unknown as DataTransfer;
  /** The frame the paste handler checks: the browser inserts before it, so a refused paste is only seen there. */
  const frame = () =>
    act(async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
  const open = () => {
    render(<StreamingFastTrack userId="u1" canCatalog />);
    return {
      link: screen.getByPlaceholderText("https://open.spotify.com/artist/…") as HTMLInputElement,
      name: screen.getByPlaceholderText("Your artist name") as HTMLInputElement,
    };
  };

  it("keeps the link a text field with a URL keyboard", () => {
    const { link } = open();
    // type="url" is what stopped a paste landing on a phone; inputMode gives the same keyboard without it.
    expect(link.getAttribute("type")).toBeNull();
    expect(link.getAttribute("inputmode")).toBe("url");
  });

  it("cancels no paste at all, in the field or on the page", async () => {
    const { link } = open();
    // fireEvent returns false when a handler called preventDefault, so this pins the browser's own paste: the field
    // takes it natively, and nothing in this component may cancel it afterwards.
    expect(
      fireEvent.paste(link, {
        clipboardData: clipboard("  https://open.spotify.com/artist/KarmaCame?si=abc\n"),
      }),
    ).toBe(true);
    // A paste that lands beside the field is the browser's too: nothing is pulled out of it into the link.
    expect(
      fireEvent.paste(document.body, {
        clipboardData: clipboard("https://open.spotify.com/artist/KarmaCame"),
      }),
    ).toBe(true);
    // jsdom inserts nothing for a paste, the same as an iPhone refusing a share-sheet URL: the field is filled from
    // the paste's own link, and the paste that landed on the page is not.
    await frame();
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame?si=abc");
  });

  it("fills a URL the iPhone refuses to paste, from the paste itself", async () => {
    const { link } = open();
    // iOS Safari will not insert a URL copied in another app into any field: the paste arrives, the field stays empty.
    expect(
      fireEvent.paste(link, {
        clipboardData: transfer(
          "text/uri-list",
          "https://open.spotify.com/artist/KarmaCame?si=abc",
        ),
      }),
    ).toBe(true);
    await frame();
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame?si=abc");
    expect(screen.getByRole("status").textContent).toMatch(/iOS inserted nothing/);
  });

  it("takes the link out of an HTML anchor the paste carries", async () => {
    const { link } = open();
    fireEvent.paste(link, {
      clipboardData: transfer(
        "text/html",
        '<a href="https://open.spotify.com/artist/KarmaCame?si=abc">Karma Came</a>',
      ),
    });
    await frame();
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame?si=abc");
  });

  it("reads the clipboard when the paste carries no link, so a share-sheet URL still lands", async () => {
    const { link } = open();
    // The iPhone can hand a share-sheet URL over with no text in the paste at all: the Paste button's own read is next.
    Object.defineProperty(navigator, "clipboard", {
      value: {
        read: async () => [
          {
            types: ["text/uri-list"],
            getType: async () => ({
              text: async () => "https://open.spotify.com/artist/KarmaCame?si=abc",
            }),
          },
        ],
        readText: async () => "",
      },
      configurable: true,
    });
    fireEvent.paste(link, { clipboardData: clipboard("") });
    await frame();
    await waitFor(() =>
      expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame?si=abc"),
    );
    expect(screen.getByRole("status").textContent).toMatch(/read the clipboard/);
  });

  it("reads no clipboard when the paste already carries the link", async () => {
    const { link } = open();
    const read = vi.fn(async () => []);
    Object.defineProperty(navigator, "clipboard", {
      value: { read, readText: vi.fn(async () => "") },
      configurable: true,
    });
    fireEvent.paste(link, {
      clipboardData: transfer("text/uri-list", "https://open.spotify.com/artist/KarmaCame"),
    });
    await frame();
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame");
    expect(read).not.toHaveBeenCalled();
  });

  it("says so when neither the paste nor the clipboard carries a link", async () => {
    const { link } = open();
    Object.defineProperty(navigator, "clipboard", {
      value: { read: async () => [], readText: async () => "" },
      configurable: true,
    });
    fireEvent.paste(link, { clipboardData: clipboard("") });
    await frame();
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toMatch(
        /neither the paste nor the clipboard handed over a link/,
      ),
    );
    expect(link.value).toBe("");
  });

  it("leaves a paste the browser made exactly as it landed", async () => {
    const { link } = open();
    fireEvent.paste(link, {
      clipboardData: transfer("text/plain", "  https://open.spotify.com/artist/KarmaCame\n"),
    });
    // What the browser does before the handler's next frame: it inserts the paste, and cleaning trims the padding.
    fireEvent.change(link, { target: { value: "https://open.spotify.com/artist/KarmaCame" } });
    await frame();
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame");
    // Nothing was written over it, so there is no note about filling the field.
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps a phone-shared link's ?si= parameter and trims only the padding", () => {
    const { link } = open();
    fireEvent.change(link, {
      target: { value: "  https://open.spotify.com/artist/KarmaCame?si=abc&nd=1\n" },
    });
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame?si=abc&nd=1");
  });

  it("keeps a locale link exactly as Spotify shares it", () => {
    const { link } = open();
    fireEvent.change(link, {
      target: { value: " https://open.spotify.com/intl-de/artist/KarmaCame " },
    });
    expect(link.value).toBe("https://open.spotify.com/intl-de/artist/KarmaCame");
  });

  it("takes the share sheet's padding and doubled spaces off a pasted name", () => {
    const { name } = open();
    // What the browser's own paste leaves behind: a single-line field drops the line break, the padding stays.
    fireEvent.change(name, { target: { value: "  Karma  Came\n" } });
    expect(name.value).toBe("Karma Came");
    // A space typed between two words is left alone, so a two-word name can still be typed.
    fireEvent.change(name, { target: { value: "Karma " } });
    expect(name.value).toBe("Karma ");
  });

  it("is not wrapped in a label and keeps its own text selectable", () => {
    const { link, name } = open();
    // A long-press inside a <label> aims the paste at the wrapper instead of the field; the title names the field.
    expect(link.closest("label")).toBeNull();
    expect(name.closest("label")).toBeNull();
    expect(link.getAttribute("aria-labelledby")).toBe("streaming-link-label");
    expect(name.getAttribute("aria-labelledby")).toBe("streaming-name-label");
    // A field inside a `select-none` wrapper gets no Paste menu on a phone, so the field opts back in.
    expect(link.closest(".select-text")).not.toBeNull();
    expect(name.classList.contains("select-text")).toBe(true);
  });

  it("fills the link from one tap, for a menu that offers no Paste", async () => {
    const { link } = open();
    Object.defineProperty(navigator, "clipboard", {
      value: { readText: async () => "  https://open.spotify.com/artist/KarmaCame\n" },
      configurable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: /Paste your link/ }));
    await waitFor(() => expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame"));
    expect(screen.getByRole("status").textContent).toMatch(/Paste button: clipboard read/);
  });

  it("takes the link the iPhone hands over as a URL, with no plain text in the clipboard", async () => {
    const { link } = open();
    // A link copied in another app is a URL on the clipboard, and readText() answers "" for it; the item read has it.
    Object.defineProperty(navigator, "clipboard", {
      value: {
        read: async () => [
          {
            types: ["text/uri-list"],
            getType: async () => ({
              text: async () => "https://open.spotify.com/artist/KarmaCame?si=abc",
            }),
          },
        ],
        readText: async () => "",
      },
      configurable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: /Paste your link/ }));
    await waitFor(() =>
      expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame?si=abc"),
    );
    expect(screen.getByRole("status").textContent).toMatch(/Paste button: clipboard read/);
  });

  it("takes the link out of an HTML anchor when that is all the clipboard offers", async () => {
    const { link } = open();
    Object.defineProperty(navigator, "clipboard", {
      value: {
        read: async () => [
          {
            types: ["text/html"],
            getType: async () => ({
              text: async () =>
                '<a href="https://open.spotify.com/artist/KarmaCame?si=abc">Karma Came</a>',
            }),
          },
        ],
        readText: async () => "",
      },
      configurable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: /Paste your link/ }));
    await waitFor(() =>
      expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame?si=abc"),
    );
  });

  it("says plainly when the clipboard hands over no link, and leaves the cursor in the field", async () => {
    const { link } = open();
    Object.defineProperty(navigator, "clipboard", {
      value: { read: async () => [], readText: async () => "" },
      configurable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: /Paste your link/ }));
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(link.value).toBe("");
    expect(screen.getByRole("status").textContent).toMatch(/didn't hand over a link/);
  });

  it("stops waiting on a clipboard that never answers, so the button comes back", async () => {
    const { link } = open();
    Object.defineProperty(navigator, "clipboard", {
      // iOS shows its own prompt for a read, and one the member dismisses can leave the read pending forever.
      value: { readText: () => new Promise<string>(() => {}), read: undefined },
      configurable: true,
    });
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole("button", { name: /Paste your link/ }));
      const paste = () =>
        screen.getByRole("button", { name: /Paste your link/ }) as HTMLButtonElement;
      expect(paste().disabled).toBe(true);
      await act(async () => {
        vi.advanceTimersByTime(20000);
      });
      expect(paste().disabled).toBe(false);
      expect(document.activeElement).toBe(link);
      expect(screen.getByRole("status").textContent).toMatch(/didn't hand over a link/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("tells an iPhone how to allow the paste when the clipboard gives nothing", async () => {
    const { link } = open();
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15",
      configurable: true,
    });
    Object.defineProperty(navigator, "clipboard", {
      value: { read: async () => [], readText: async () => "" },
      configurable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: /Paste your link/ }));
    await waitFor(() => expect(document.activeElement).toBe(link));
    const calls = vi.mocked(toast.error).mock.calls;
    const guide = String(calls[calls.length - 1]?.[0] ?? "");
    expect(guide).toMatch(/press and hold/i);
    expect(guide).toMatch(/Settings → Safari → Paste from Other Apps/);
  });

  it("leaves the link alone and explains itself when the clipboard read is refused", async () => {
    const { link } = open();
    Object.defineProperty(navigator, "clipboard", {
      value: {
        readText: async () => {
          throw new DOMException("NotAllowedError");
        },
      },
      configurable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: /Paste your link/ }));
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(link.value).toBe("");
    expect(screen.getByRole("status").textContent).toMatch(/refused the clipboard read/);
  });
});
