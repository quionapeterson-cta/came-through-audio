import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { emptyMetadata } from "@/lib/metadata";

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
vi.mock("@/lib/fast-track.functions", () => ({
  runStreamingFastTrack: async () => ({
    ok: true,
    kind: "discography",
    mlcActive: false,
    matches: [],
    discography: {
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
    },
  }),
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
});

/**
 * A phone has to be able to put a link in: an iOS share sheet hands the field a URL that Safari can accept the paste
 * for and then insert nothing, and yesterday's `type="url"` was enough to stop a paste landing at all. These tests hold
 * both halves still — the field's shape, and the paste that fills it in when the browser inserts nothing.
 */
describe("StreamingFastTrack pasted links", () => {
  // The pull tests above leave the sitting in localStorage, which prefills the next mount with that name.
  beforeEach(() => window.localStorage.clear());

  const clipboard = (text: string) => ({
    getData: (type: string) => (type === "text/plain" ? text : ""),
  });
  /** pasteInto checks the field one frame later, because the browser inserts after the event handler returns. */
  const nextFrame = () =>
    act(async () => {
      await new Promise<void>((resolve) => {
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => resolve());
        else setTimeout(resolve, 0);
      });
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

  it("puts a share-sheet link in the field, without the line break around it", async () => {
    const { link } = open();
    fireEvent.paste(link, {
      clipboardData: clipboard("  https://open.spotify.com/artist/KarmaCame?si=abc\n"),
    });
    await nextFrame();
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame?si=abc");
    // The one-line status says what the paste did, so a phone that refuses it can be read back instead of guessed at.
    expect(screen.getByRole("status").textContent).toMatch(
      /inserted nothing, so we filled the field/,
    );
  });

  it("adds the paste at the caret instead of replacing what was typed", async () => {
    const { link } = open();
    fireEvent.change(link, { target: { value: "https://open.spotify.com/artist/" } });
    link.setSelectionRange(link.value.length, link.value.length);
    fireEvent.paste(link, { clipboardData: clipboard("KarmaCame") });
    await nextFrame();
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame");
  });

  it("pastes an artist name as a single clean line", async () => {
    const { name } = open();
    fireEvent.paste(name, { clipboardData: clipboard("Karma  Came\n") });
    await nextFrame();
    expect(name.value).toBe("Karma Came");
  });

  it("changes nothing when the clipboard holds no text", async () => {
    const { link } = open();
    fireEvent.change(link, { target: { value: "https://open.spotify.com/artist/mine" } });
    fireEvent.paste(link, { clipboardData: clipboard("") });
    await nextFrame();
    expect(link.value).toBe("https://open.spotify.com/artist/mine");
    expect(screen.getByRole("status").textContent).toMatch(/clipboard held no text/);
  });

  it("does not paste the text a second time when the browser already inserted it", async () => {
    const { link } = open();
    fireEvent.change(link, { target: { value: "https://open.spotify.com/artist/" } });
    link.setSelectionRange(link.value.length, link.value.length);
    fireEvent.paste(link, { clipboardData: clipboard("KarmaCame") });
    // What the browser's own paste does right after the handler: it inserts the text and fires the change that
    // carries it into state. Faking only the DOM value would be undone by the next render of the controlled field.
    fireEvent.change(link, { target: { value: "https://open.spotify.com/artist/KarmaCame" } });
    await nextFrame();
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame");
    expect(screen.getByRole("status").textContent).toMatch(/the browser pasted it/);
  });

  it("puts a paste that landed on the page into the link field", () => {
    const { link } = open();
    // What a phone does when its edit menu opens and the field loses focus: the event never reaches the input.
    fireEvent.paste(document.body, {
      clipboardData: clipboard("  https://open.spotify.com/artist/KarmaCame?si=abc\n"),
    });
    expect(link.value).toBe("https://open.spotify.com/artist/KarmaCame?si=abc");
    expect(document.activeElement).toBe(link);
    expect(screen.getByRole("status").textContent).toMatch(
      /outside the field, so we put it in the link/,
    );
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
