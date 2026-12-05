import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AgencyLists } from "@/components/AgencyLists";
// jsdom's File has no text(); browsers do.
if (!File.prototype.text)
  File.prototype.text = function (this: File) {
    return new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.readAsText(this);
    });
  };
import { emptyMetadata } from "@/lib/metadata";
import { saveTrack } from "@/lib/catalog";

vi.mock("@/lib/catalog", () => ({ saveTrack: vi.fn().mockResolvedValue(undefined) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// The account's own copy of a hand-typed release: by default the row comes back, as it does in the app.
vi.mock("@/lib/fill-releases.functions", () => ({
  listFillReleases: vi.fn().mockResolvedValue([]),
  rememberFillRelease: vi.fn(({ data }: { data: { type: string; name: string } }) =>
    Promise.resolve({ id: "acct-1", ...data }),
  ),
}));
import { countryByCode } from "@/lib/repertoires";
import { listFillReleases, rememberFillRelease } from "@/lib/fill-releases.functions";
import { toast } from "sonner";

const ascap = countryByCode("US")!.societies.performance![0]!;
const track = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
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
        percentage: "100",
      },
    ],
    publishers: [],
    ...extra,
  },
});

describe("AgencyLists", () => {
  // The visit's comparison is kept in the browser (intake-session), so each test starts from a clean one; otherwise the
  // first list uploaded is restored instead of the file the next test hands in.
  beforeEach(() => {
    // A test that stands in for a browser without storage leaves no `localStorage` behind, so clear it through the
    // global object and skip it when it is absent.
    (globalThis as { localStorage?: Storage }).localStorage?.clear();
    vi.clearAllMocks();
  });

  it("describes only the file that agency gives under its upload button", () => {
    render(
      <AgencyLists
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    // ASCAP's official list is its Works download; the card used to name BMI's Catalog Detail PDF instead.
    expect(
      screen.getByText("the Works download (MS. Excel) from ASCAP Member Access"),
    ).toBeTruthy();
    expect(screen.queryByText(/BMI PDF/)).toBeNull();
  });

  it("reads an uploaded list in the browser and hands back the comparison", async () => {
    const onApply = vi.fn().mockResolvedValue(undefined);
    render(
      <AgencyLists
        societies={[ascap]}
        songsFor={() => [track("a", "Midnight"), track("b", "Gold Teeth")]}
        summaries={{}}
        onApply={onApply}
      />,
    );
    const file = new File(
      ["Work Title,Writer Name,IPI,Share\nMidnight,LEE ANN,123456789,100\n"],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    await waitFor(() => expect(onApply).toHaveBeenCalled(), { timeout: 3000 });
    const [, result, name] = onApply.mock.calls[0]!;
    expect(name).toBe("ascap.csv");
    expect(result.matched.map((m: { trackId: string }) => m.trackId)).toEqual(["a"]);
    expect(result.notListed.map((m: { trackId: string }) => m.trackId)).toEqual(["b"]);
    expect(await screen.findByText(/Confirmed · 1/)).toBeTruthy();
  });

  it("shows a free member what their list is missing, and offers the catalog instead of a dead end", async () => {
    const onUpgrade = vi.fn();
    render(
      <AgencyLists
        userId="u1"
        canCatalog={false}
        onUpgrade={onUpgrade}
        societies={[ascap]}
        songsFor={() => [track("a", "Midnight")]}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      ["Work Title,Writer Name,IPI,Share\nGold Teeth,LEE ANN,,100\n"],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    expect(await screen.findByText("What the list itself shows")).toBeTruthy();
    // ASCAP registers the composition, so its list is never told a recording code is missing (founder, 2026-11-05).
    expect(screen.queryAllByText(/No ISRC/)).toHaveLength(0);
    expect(screen.getAllByText(/no IPI number/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Save to my catalog/ }));
    expect(onUpgrade).toHaveBeenCalled();
  });

  it("shows the differences beside both versions, and fixes the catalog from the agency's", async () => {
    const onExpert = vi.fn();
    render(
      <AgencyLists
        userId="u1"
        onExpert={onExpert}
        societies={[ascap]}
        songsFor={() => [track("a", "Midnight")]}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(["Work Title,Writer Name,Share\nMidnight,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    // One box holds the whole comparison and the two answers: "Your catalog" under one column, "The agency" under the other.
    expect(await screen.findByText("Your catalog")).toBeTruthy();
    expect(screen.getByText("The agency")).toBeTruthy();
    expect(screen.getAllByText("ASCAP").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/isn't on the agency's registration/).length).toBeGreaterThan(0);
    expect(screen.getByText("Writers")).toBeTruthy();
    // The agency's version is the answer already given, so the writers and the release are open to check straight away.
    expect(
      (screen.getByRole("radio", { name: "Use the agency's version" }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(screen.getByRole("button", { name: "RAY BO on Midnight: Author" })).toBeTruthy();
    expect(screen.getByLabelText("Release for Midnight")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: /Update 1 song/ }) as HTMLButtonElement).disabled,
    ).toBe(false);
    // Keeping theirs leaves the comparison on screen, folds the questions, and offers the expert route.
    fireEvent.click(screen.getByRole("radio", { name: "Keep my catalog version" }));
    expect(screen.getByText("Writers")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "RAY BO on Midnight: Author" })).toBeNull();
    expect(screen.getByText(/leaves the difference in place/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Get expert help/ }));
    expect(onExpert).toHaveBeenCalled();
    // Taking the agency's version is what opens the writers and the release for checking.
    fireEvent.click(screen.getByRole("radio", { name: "Use the agency's version" }));
    expect(screen.getByRole("button", { name: "RAY BO on Midnight: Author" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Update 1 song/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalled());
    const [meta, uid, id] = vi.mocked(saveTrack).mock.calls[0]!;
    expect((meta as { writers: { legalName: string }[] }).writers[0]!.legalName).toBe("RAY BO");
    expect(uid).toBe("u1");
    expect(id).toBe("a");
  });

  it("adds only the songs the member ticks, and says the file needs re-embedding", async () => {
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => [track("a", "Midnight", { audioPath: "u/a/master.mp3" })]}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      ["Work Title,Writer Name,Share\nMidnight,RAY BO,100\nGold Teeth,RAY BO,100\n"],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    expect(await screen.findByText("1 of 1 selected")).toBeTruthy();
    // The one song without a master in the example is unticked before anything is written.
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByText("0 of 1 selected")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Use the agency's version/ }));
    expect(screen.getByText(/Re-embed this song in My Catalog/)).toBeTruthy();
    vi.mocked(saveTrack).mockClear();
    fireEvent.click(screen.getByRole("button", { name: /Update 1 song/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveTrack).mock.calls[0]![2]).toBe("a");
  });

  it("asks for each writer's role while filling, and writes it into the songs", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    expect(
      await screen.findByText(
        "Who wrote what, where each song belongs, and which version is official",
      ),
    ).toBeTruthy();
    // Nothing is preselected: the list never said, so the member answers — and the answer names the song it is about,
    // because the same person can be the author of one song and the composer of another (founder, 2026-11-15).
    expect(
      screen
        .getByRole("button", { name: "RAY BO on Gold Teeth: Author" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "RAY BO on Gold Teeth: Composer" }));
    fireEvent.click(screen.getByRole("button", { name: /Add 1 song/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveTrack).mock.calls[0]![0].writers[0]!.role).toBe("Composer");
  });

  it("asks the role song by song, so one writer can be the author of one and the composer of another", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      ["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\nSilver Teeth,RAY BO,100\n"],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    expect(
      await screen.findByText(
        "Who wrote what, where each song belongs, and which version is official",
      ),
    ).toBeTruthy();
    // Both songs are open to begin with, and each gets its own answer.
    fireEvent.click(screen.getByRole("button", { name: "RAY BO on Gold Teeth: Composer" }));
    fireEvent.click(screen.getByRole("button", { name: "RAY BO on Silver Teeth: Author" }));
    fireEvent.click(screen.getByRole("button", { name: /Add 2 songs/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(2));
    const roles = vi
      .mocked(saveTrack)
      .mock.calls.map((c) => c[0].writers[0]!.role)
      .sort();
    expect(roles).toEqual(["Author", "Composer"]);
  });

  it("files each new song where its own dropdown puts it, Unreleased by default", async () => {
    vi.mocked(saveTrack).mockClear();
    const album = track("album1", "One", { album: "BAM", releaseType: "Album" });
    const ep = track("ep1", "Two", { album: "Tape", releaseType: "EP" });
    const single = track("single1", "Loose", {});
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        allTracks={[album, ep, single]}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      ["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\nAmber,RAY BO,100\n"],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    expect(await screen.findByText("2 of 2 selected")).toBeTruthy();
    // The instruction line stays while nothing is picked, then Unreleased, the instrumentals and Add a release come
    // before the catalog's own releases.
    const gold = screen.getByLabelText("Release for Gold Teeth") as HTMLSelectElement;
    expect(gold.value).toBe("");
    expect([...gold.options].map((o) => o.textContent)).toEqual([
      "Choose a release…",
      "Unreleased",
      "Instrumental",
      "Unreleased Instrumental",
      "Add a release…",
      "Loose",
      "Tape",
      "BAM",
    ]);
    expect([...gold.querySelectorAll("optgroup")].map((g) => g.label)).toEqual([
      "Not in my catalog",
      "Singles",
      "EPs",
      "Albums",
    ]);
    // One song to an album, one marked instrumental: each keeps its own answer.
    fireEvent.change(gold, { target: { value: "rel:BAM" } });
    fireEvent.change(screen.getByLabelText("Release for Amber"), {
      target: { value: "instrumental" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add 2 songs/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(2));
    const saved = vi.mocked(saveTrack).mock.calls.map((c) => c[0]);
    expect(saved.find((m) => m.title === "Gold Teeth")).toMatchObject({
      album: "BAM",
      releaseType: "Album",
    });
    expect(saved.find((m) => m.title === "Amber")).toMatchObject({ instrumental: true });
    expect(saved.find((m) => m.title === "Amber")!.album).toBe("");
  });

  it("asks the release in the same card as the writers, and remembers a release typed by hand for the next song", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      ["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\nAmber,RAY BO,100\n"],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    expect(
      await screen.findByText(
        "Who wrote what, where each song belongs, and which version is official",
      ),
    ).toBeTruthy();
    // The release sits in the same card as the song's writers, so one card answers both questions.
    const card = screen.getByLabelText("Release for Gold Teeth").closest("li")!;
    expect(card.textContent).toContain("RAY BO");
    // A release that isn't in the catalog yet: pick it, name it, and it is remembered for the next song.
    fireEvent.change(screen.getByLabelText("Release for Gold Teeth"), { target: { value: "new" } });
    fireEvent.change(screen.getByLabelText("Release type for Gold Teeth"), {
      target: { value: "EP" },
    });
    fireEvent.change(screen.getByLabelText("Release name for Gold Teeth"), {
      target: { value: "Afterglow" },
    });
    const amber = screen.getByLabelText("Release for Amber") as HTMLSelectElement;
    // The name is remembered once typing stops, so the other song offers it a moment later.
    await waitFor(
      () => expect([...amber.options].map((o) => o.textContent)).toContain("Afterglow · EP"),
      { timeout: 2500 },
    );
    // The other song takes it in one pick instead of typing it again.
    fireEvent.change(amber, {
      target: { value: [...amber.options].find((o) => o.textContent === "Afterglow · EP")!.value },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add 2 songs/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(2));
    for (const call of vi.mocked(saveTrack).mock.calls) {
      expect(call[0].album).toBe("Afterglow");
      expect(call[0].releaseType).toBe("EP");
    }
  });

  it("keeps both copies of a song's answer ticked when the song sits in two writer boxes", async () => {
    const both = [
      {
        name: "",
        legalName: "ANN LEE",
        role: "Author/Composer",
        pro: "ASCAP",
        ipi: "00123456789",
        percentage: "50",
      },
      {
        name: "",
        legalName: "KAY LEE",
        role: "Author/Composer",
        pro: "BMI",
        ipi: "00777123456",
        percentage: "50",
      },
    ];
    const midnight = track("a", "Midnight", { writers: both, album: "BAM", releaseType: "Album" });
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => [midnight]}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    // The list's ISWC is not in the catalog, so Midnight is a catalogued song with something to answer.
    const file = new File(
      [
        "Work Title,Writer Name,ISWC,Share\nMidnight,ANN LEE,T3335070554,50\nMidnight,KAY LEE,T3335070554,50\nSunrise,ANN LEE,,50\nSunrise,KAY LEE,,50\nGold,ANN LEE,,50\nGold,KAY LEE,,50\n",
      ],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    // Both writers are on every song, so each gets a box and Midnight is rendered in both of them.
    const copies = () =>
      screen
        .getAllByRole("radio", { name: "Use the agency's version" })
        .filter((r) => r.closest("li")!.textContent!.includes("Midnight"));
    expect(copies()).toHaveLength(2);
    fireEvent.click(copies()[0]!);
    // The second copy must not be knocked out of its tick by the browser's own radio grouping.
    expect(copies().every((r) => (r as HTMLInputElement).checked)).toBe(true);
    // Choosing the other answer in either copy sets the same answer for the song.
    fireEvent.click(
      screen
        .getAllByRole("radio", { name: "Keep my catalog version" })
        .filter((r) => r.closest("li")!.textContent!.includes("Midnight"))[1]!,
    );
    expect(copies().every((r) => !(r as HTMLInputElement).checked)).toBe(true);
  });

  it("remembers a release typed by hand once, not on every keystroke", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      ["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\nAmber,RAY BO,100\n"],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    fireEvent.change(screen.getByLabelText("Release for Gold Teeth"), { target: { value: "new" } });
    const field = screen.getByLabelText("Release name for Gold Teeth");
    for (const typed of ["N", "No", "Not", "Not A", "Not Ag", "Not Again"])
      fireEvent.change(field, { target: { value: typed } });
    const amber = screen.getByLabelText("Release for Amber") as HTMLSelectElement;
    const titled = () =>
      [...amber.options].map((o) => o.textContent ?? "").filter((t) => t.endsWith("· Single"));
    // Nothing is remembered while the name is still being typed.
    expect(titled()).not.toContain("N · Single");
    // Once typing stops, the settled name is offered once, on the other song.
    await waitFor(() => expect(titled()).toEqual(["Not Again · Single"]), { timeout: 2500 });
  });

  it("returns a song to Unreleased from the dropdown, and asks each song's release once even in two writer boxes", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      [
        "Work Title,Writer Name,Share\nGold Teeth,RAY BO,50\nGold Teeth,KAY LEE,50\nSilver Teeth,RAY BO,50\nSilver Teeth,KAY LEE,50\n",
      ],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    // Two writers on two songs: both songs sit in both boxes, but each release is asked once.
    expect(screen.getAllByLabelText("Release for Gold Teeth")).toHaveLength(1);
    const goldSelect = screen.getByLabelText("Release for Gold Teeth") as HTMLSelectElement;
    // Untouched, it keeps the instruction line rather than claiming a release.
    expect(goldSelect.value).toBe("");
    // The other copy still says what the release is and where it was set.
    expect(screen.getAllByText(/set in/).length).toBeGreaterThan(0);
    // Unreleased is one pick in the same dropdown, so a song can come back after a release was chosen.
    fireEvent.change(goldSelect, { target: { value: "instrumental" } });
    expect(goldSelect.value).toBe("instrumental");
    fireEvent.change(goldSelect, { target: { value: "unreleased" } });
    expect(goldSelect.value).toBe("unreleased");
    fireEvent.click(screen.getByRole("button", { name: /Add 2 songs/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(2));
    const gold = vi
      .mocked(saveTrack)
      .mock.calls.map((c) => c[0])
      .find((m) => m.title === "Gold Teeth")!;
    expect(gold.instrumental).toBe(false);
    expect(gold.album).toBe("");
  });

  it("gives a writer on two songs their own open box, and shows every writer of each song in it", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      [
        "Work Title,Writer Name,Share\nGold Teeth,RAY BO,50\nGold Teeth,KAY LEE,50\nSilver Teeth,RAY BO,50\nSilver Teeth,ANN MAY,50\n",
      ],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    // The repeat writer is a box of their own, open with both of their songs in it.
    const box = await screen.findByRole("button", { name: "Hide the songs RAY BO is on" });
    expect(box.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByText("Gold Teeth").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Silver Teeth").length).toBeGreaterThan(0);
    // The other writer on each song is there too, even one who is on nothing else in the list.
    expect(screen.getByRole("button", { name: "ANN MAY on Silver Teeth: Author" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "RAY BO on Silver Teeth: Author" })).toBeTruthy();
    // Each song shows all of its writers, so a co-writer is answered without leaving the song.
    fireEvent.click(screen.getByRole("button", { name: "KAY LEE on Gold Teeth: Composer" }));
    // And every song answers where it belongs, from its own dropdown, before anything is chosen.
    expect(screen.getByLabelText("Release for Gold Teeth")).toBeTruthy();
    expect(screen.getByLabelText("Release for Silver Teeth")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Add 2 songs/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(2));
    const gold = vi
      .mocked(saveTrack)
      .mock.calls.map((c) => c[0])
      .find((m) => m.title === "Gold Teeth")!;
    expect(gold.writers.find((w) => w.legalName === "KAY LEE")?.role).toBe("Composer");
    expect(gold.writers.find((w) => w.legalName === "RAY BO")?.role).toBe("");
  });

  it("answers every duplicate at once when the member takes the agency's version for all", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => [track("a", "Midnight"), track("b", "Gold Teeth")]}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      ["Work Title,Writer Name,Share\nMidnight,RAY BO,100\nGold Teeth,RAY BO,100\n"],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Use the agency's version for all 2/ }),
    );
    expect(
      (screen.getAllByRole("radio", { name: /Use the agency's version/ })[0] as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(
      (screen.getAllByRole("radio", { name: /Use the agency's version/ })[1] as HTMLInputElement)
        .checked,
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Update 2 songs/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(2));
  });

  it("files a new song as an unreleased instrumental when that is the release chosen", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    // Both instrumental answers are offered, and the unreleased one is not the same answer as the plain one.
    expect(screen.getByRole("option", { name: "Instrumental" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Release for Gold Teeth"), {
      target: { value: "unreleased-instrumental" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add 1 song/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveTrack).mock.calls[0]![0]).toMatchObject({
      instrumental: true,
      unreleased: true,
      album: "",
    });
  });

  it("lets a catalogued song take the agency's version as an unreleased instrumental", async () => {
    vi.mocked(saveTrack).mockClear();
    const bam = track("a", "Midnight", {
      album: "BAM",
      releaseType: "Album",
      releaseDate: "2025-05-01",
    });
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => [bam]}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(["Work Title,Writer Name,Share\nMidnight,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    fireEvent.click(screen.getByRole("radio", { name: "Use the agency's version" }));
    expect(screen.getByRole("option", { name: "Unreleased Instrumental" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Release for Midnight"), {
      target: { value: "unreleased-instrumental" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Update 1 song/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(1));
    // The flag goes on and the old date goes, or the song still reads as released everywhere else.
    expect(vi.mocked(saveTrack).mock.calls[0]![0]).toMatchObject({
      instrumental: true,
      unreleased: true,
      album: "",
      releaseType: "",
      releaseDate: "",
    });
  });

  it("writes the role verified for the agency's version, and a release the member moves", async () => {
    vi.mocked(saveTrack).mockClear();
    const tape = track("al", "One", { album: "Tape", releaseType: "EP" });
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => [track("a", "Midnight")]}
        allTracks={[track("a", "Midnight"), tape]}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(["Work Title,Writer Name,Share\nMidnight,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    fireEvent.click(screen.getByRole("radio", { name: "Use the agency's version" }));
    // The role verified in the box travels with the agency's copy.
    fireEvent.click(screen.getByRole("button", { name: "RAY BO on Midnight: Composer" }));
    // The release stays where it is unless the member moves it, and the move writes the album and its kind.
    expect((screen.getByLabelText("Release for Midnight") as HTMLSelectElement).value).toBe(
      "current",
    );
    fireEvent.change(screen.getByLabelText("Release for Midnight"), {
      target: { value: "rel:Tape" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Update 1 song/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(1));
    const [meta, uid, id] = vi.mocked(saveTrack).mock.calls[0]!;
    expect((meta as { writers: { legalName: string; role: string }[] }).writers[0]).toMatchObject({
      legalName: "RAY BO",
      role: "Composer",
    });
    expect(meta).toMatchObject({ album: "Tape", releaseType: "EP" });
    expect(uid).toBe("u1");
    expect(id).toBe("a");
  });

  it("starts every catalogued song on the agency's version, and both bulk answers flip them in one click", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => [track("a", "Midnight"), track("b", "Silver Lining")]}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      [
        "Work Title,Writer Name,Share\nMidnight,RAY BO,100\nSilver Lining,KAY LEE,100\nGold Teeth,RAY BO,100\n",
      ],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    const submit = () =>
      screen.getByRole("button", { name: /^(Add|Update) \d/ }) as HTMLButtonElement;
    // Both catalogued songs already say "the agency's version", so the one button names all of it and is ready.
    expect(submit().disabled).toBe(false);
    expect(submit().textContent).toContain("Add 1 and update 2");
    expect(
      (screen.getAllByRole("radio", { name: "Use the agency's version" })[0] as HTMLInputElement)
        .checked,
    ).toBe(true);
    // The bulk answer keeps the member's own version on every one of them at once, which writes nothing for them.
    fireEvent.click(screen.getByRole("button", { name: /Keep my version for all 2/ }));
    expect(
      (screen.getAllByRole("radio", { name: "Keep my catalog version" })[0] as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(submit().textContent).toContain("Add 1 song");
    fireEvent.click(submit());
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(1));
  });

  it("keeps the release a typed instrumental belongs to, and names none for an unreleased one", async () => {
    vi.mocked(saveTrack).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(
      ["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\nAmber,RAY BO,100\n"],
      "ascap.csv",
      { type: "text/csv" },
    );
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    // An instrumental cut from a release keeps that release's name, because that is where the member looks for it.
    fireEvent.change(screen.getByLabelText("Release for Gold Teeth"), { target: { value: "new" } });
    fireEvent.change(screen.getByLabelText("Release type for Gold Teeth"), {
      target: { value: "Instrumental" },
    });
    fireEvent.change(screen.getByLabelText("Release name for Gold Teeth"), {
      target: { value: "Afterglow" },
    });
    // One that isn't out yet may not belong to anything, so it names no album at all.
    fireEvent.change(screen.getByLabelText("Release for Amber"), {
      target: { value: "unreleased-instrumental" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add 2 songs/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(2));
    const saved = vi.mocked(saveTrack).mock.calls.map((c) => c[0]);
    expect(saved.find((m) => m.title === "Gold Teeth")).toMatchObject({
      instrumental: true,
      album: "Afterglow",
    });
    expect(saved.find((m) => m.title === "Amber")).toMatchObject({ instrumental: true, album: "" });
    // The single warning is gone: the version answer is the conflict resolution, so nothing competes with it.
    expect(screen.queryByText(/two-song release/)).toBeNull();
  });

  it("says a refused save beside the field and in a toast, so a closed dialog can't hide it", async () => {
    // The account refuses the write: the release only ever reaches this browser.
    vi.mocked(rememberFillRelease).mockRejectedValueOnce(new Error("the account refused it"));
    vi.mocked(toast.error).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    fireEvent.change(screen.getByLabelText("Release for Gold Teeth"), { target: { value: "new" } });
    fireEvent.change(screen.getByLabelText("Release name for Gold Teeth"), {
      target: { value: "Afterglow" },
    });
    // The name is saved once typing stops, so the refusal arrives a moment after the last keystroke.
    const alert = await screen.findByRole("alert", undefined, { timeout: 3000 });
    expect(alert.textContent).toContain("Afterglow");
    expect(alert.textContent).toContain("only in this browser");
    // The same words go out as a toast, which stays after the dialog is closed.
    expect(vi.mocked(toast.error)).toHaveBeenCalledWith(expect.stringContaining("Afterglow"));
    expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
      expect.stringContaining("only in this browser"),
    );
  });

  it("offers the release the account accepted, with the row it handed back, and files a song with it", async () => {
    // The accepted save: the account's own row is what the dialog offers from then on, and picking it writes the release.
    vi.mocked(rememberFillRelease).mockClear();
    vi.mocked(saveTrack).mockClear();
    vi.mocked(rememberFillRelease).mockResolvedValueOnce({
      id: "acct-7",
      type: "Single",
      name: "Afterglow",
    });
    vi.mocked(toast.error).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    fireEvent.change(screen.getByLabelText("Release for Gold Teeth"), { target: { value: "new" } });
    fireEvent.change(screen.getByLabelText("Release name for Gold Teeth"), {
      target: { value: "Afterglow" },
    });
    // Typing stops, the account answers with its row, and the offer carries that row's id rather than the browser's copy.
    const option = (await screen.findByRole(
      "option",
      { name: "Afterglow · Single" },
      { timeout: 3000 },
    )) as HTMLOptionElement;
    await waitFor(() => expect(option.value).toBe("custom:acct-7"));
    expect(vi.mocked(rememberFillRelease)).toHaveBeenCalledWith({
      data: { type: "Single", name: "Afterglow" },
    });
    expect(vi.mocked(toast.error)).not.toHaveBeenCalled();
    // Picked from the dropdown, it writes the title and its kind into the song.
    const select = screen.getByLabelText("Release for Gold Teeth") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "custom:acct-7" } });
    fireEvent.click(screen.getByRole("button", { name: /Add 1 song/ }));
    await waitFor(() => expect(vi.mocked(saveTrack)).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveTrack).mock.calls[0]![0]).toMatchObject({
      album: "Afterglow",
      releaseType: "Single",
    });
  });

  it("saves a release typed a moment before the dialog closes, instead of waiting for the typing pause", async () => {
    vi.mocked(rememberFillRelease).mockClear();
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    fireEvent.change(screen.getByLabelText("Release for Gold Teeth"), { target: { value: "new" } });
    fireEvent.change(screen.getByLabelText("Release name for Gold Teeth"), {
      target: { value: "Afterglow" },
    });
    // Closing inside those 900 ms saves the name there and then: the click is what saves it, not the timer.
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(vi.mocked(rememberFillRelease)).toHaveBeenCalledWith({
      data: { type: "Single", name: "Afterglow" },
    });
  });

  it("keeps a release the account list does not know yet, instead of replacing it with the account's answer", async () => {
    // Typed while signed out, so it only ever reached this browser; the account's list arrives without it. This test
    // environment has no localStorage, so the browser's copy is stood in for here.
    const map = new Map<string, string>();
    const shim: Storage = {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      getItem: (k) => map.get(k) ?? null,
      key: (i) => [...map.keys()][i] ?? null,
      removeItem: (k) => {
        map.delete(k);
      },
      setItem: (k, v) => {
        map.set(k, String(v));
      },
    };
    const globals = globalThis as unknown as { localStorage?: Storage };
    globals.localStorage = shim;
    map.set("cta.fill-releases.v2.u1", JSON.stringify([{ type: "EP", name: "Late Bloom" }]));
    vi.mocked(listFillReleases).mockResolvedValueOnce([
      { id: "acct-1", type: "Single", name: "Afterglow" },
    ]);
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    const file = new File(["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    // Both are offered: the account's release and the one only this browser knows.
    expect(await screen.findByRole("option", { name: "Afterglow · Single" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Late Bloom · EP" })).toBeTruthy();
    delete globals.localStorage;
  });

  it("offers the account a browser-only release again, so it doesn't stay stranded here", async () => {
    // Typed while signed out, so the account's list has never heard of it. This environment has no localStorage, so the
    // browser's copy is stood in for here.
    const map = new Map<string, string>();
    const shim: Storage = {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      getItem: (k) => map.get(k) ?? null,
      key: (i) => [...map.keys()][i] ?? null,
      removeItem: (k) => {
        map.delete(k);
      },
      setItem: (k, v) => {
        map.set(k, String(v));
      },
    };
    const globals = globalThis as unknown as { localStorage?: Storage };
    globals.localStorage = shim;
    map.set("cta.fill-releases.v2.u1", JSON.stringify([{ type: "EP", name: "Late Bloom" }]));
    vi.mocked(listFillReleases).mockResolvedValueOnce([]);
    vi.mocked(rememberFillRelease).mockClear();
    vi.mocked(rememberFillRelease).mockResolvedValueOnce({
      id: "acct-9",
      type: "EP",
      name: "Late Bloom",
    });
    render(
      <AgencyLists
        userId="u1"
        societies={[ascap]}
        songsFor={() => []}
        summaries={{}}
        onApply={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    // The account answers with an empty list, and the release it doesn't know is sent to it without anyone clicking.
    await waitFor(() =>
      expect(vi.mocked(rememberFillRelease)).toHaveBeenCalledWith({
        data: { type: "EP", name: "Late Bloom" },
      }),
    );
    const file = new File(["Work Title,Writer Name,Share\nGold Teeth,RAY BO,100\n"], "ascap.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Upload your ASCAP list"), {
      target: { files: [file] },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Fill my catalog/ }));
    // The offer then carries the account's own row, so the retry reached the account rather than the browser alone.
    await waitFor(() =>
      expect(
        (screen.getByRole("option", { name: "Late Bloom · EP" }) as HTMLOptionElement).value,
      ).toBe("custom:acct-9"),
    );
    delete globals.localStorage;
  });
});
