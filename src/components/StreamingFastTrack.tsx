import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import {
  CloudDownload,
  Copy,
  ShieldCheck,
  ShieldQuestion,
  ShieldX,
  Loader2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UpgradeLock } from "@/components/UpgradeLock";
import { runStreamingFastTrack, type FastTrackResult } from "@/lib/fast-track.functions";
import type { ArtistCandidate } from "@/lib/discography";
import { MLC_SEARCH_URL, UNREGISTERED_DIAGNOSIS, compositionCounts } from "@/lib/composition";
import { code, type ListResult, type ListWork } from "@/lib/agency-lists";
import {
  STORED_LISTS_KEY,
  STORED_READER,
  readStoredLists,
  rereadStored,
  type StoredLists,
} from "@/lib/discrepancy-treatments";
import { societyName } from "@/lib/repertoires";
import { listTracks, saveTrack, uploadCatalogFile, type CatalogTrack } from "@/lib/catalog";
import { coverExtension, coverFileFrom, coverThumb } from "@/lib/pull-cover";
import type { Metadata } from "@/lib/metadata";
import { loadProfile } from "@/lib/artist-profile";
import { prefillPlan, withStreamingDetails, type PrefillPlan } from "@/lib/fast-track-prefill";
import { SOVEREIGN_BACKUP } from "@/lib/copy";
import { clearIntake, readIntake, writeIntake } from "@/lib/intake-session";

/**
 * Streaming Profile — the Streaming Fast-Track intake (hub plan §4). The recording side is live on Deezer with no
 * account or key; the composition side says plainly what it does and does not know. A released track with no MLC
 * answer is "Not yet verified", never "unregistered", unless The MLC actually searched and found nothing.
 *
 * Independent artists usually share a name with someone, so a name search that is not uniquely matched shows the
 * candidates and asks which one is them. Nobody's catalog gets diagnosed against a stranger.
 */
type Ok = Extract<FastTrackResult, { ok: true; kind: "discography" }>;

/** What to do with a pulled song that matches one already in My Catalog. */
type Choice = "keep" | "streaming" | "both";

/** What the prefill did: songs added, songs left alone, and the first one, to open for audio. */
type SavedPull = {
  added: number;
  updated: number;
  kept: number;
  existing: number;
  matched: number;
  first?: string | undefined;
};
/** The sitting's pull, kept for the account so leaving the check-in doesn't throw it away. */
type StreamSession = {
  link: string;
  name: string;
  result?: Ok | undefined;
  candidates?: ArtistCandidate[] | undefined;
  saved?: SavedPull | undefined;
  later?: boolean | undefined;
  dismissed?: boolean | undefined;
};

/** Each recording once, however many releases list it: what the "Add" button can honestly promise. */
const uniqueRecordings = (r: Ok) => {
  const seen = new Set<string>();
  let n = 0;
  for (const release of r.discography.releases)
    for (const t of release.tracks) {
      const isrc = (t.isrc ?? "").trim().toUpperCase();
      if (isrc && seen.has(isrc)) continue;
      if (isrc) seen.add(isrc);
      n += 1;
    }
  return n;
};

/**
 * A work on one of the member's own uploaded agency lists: their official catalog, read in this browser, with the
 * recording the comparison matched that work to.
 */
type OwnListed = { work: ListWork; society: string; file: string; isrc: string };

/**
 * The works the member's own agency lists actually matched to a song — the "Confirm with your agency" files, kept in
 * this browser. It is what verifies a song result before our MLC Public Search API access is active (founder,
 * 2026-12-05): their own official export says the work is on file, which is the agency's word and never our guess.
 */
function ownListed(stored: StoredLists | undefined): OwnListed[] {
  const out: OwnListed[] = [];
  for (const [id, entry] of Object.entries(stored?.byId ?? {})) {
    const r = entry?.result;
    if (!r) continue;
    // Only a work the comparison actually matched verifies a song: a "same title, different writers" clash names the
    // agency's work and not this song's, and an extra work is one the catalog never had, so neither can ever mark a song
    // verified (founder, 2026-12-05).
    const matches = [...r.matched, ...r.differences].filter(
      (m): m is typeof m & { work: ListWork; isrc: string } => !!m.work && !!m.isrc,
    );
    for (const m of matches)
      out.push({
        work: m.work,
        society: societyName(id),
        file: entry?.file ?? "your list",
        isrc: m.isrc,
      });
  }
  return out;
}

/**
 * The member's own list that carries this song, when one does: the work must have been matched to this very recording,
 * never found again by title. Two songs can share a title, and a title lookup let one song's matched work confirm the
 * other (founder, 2026-12-05); a code is what tells two recordings apart.
 */
function onOwnList(lists: OwnListed[], match: { isrc?: string | undefined }) {
  const isrc = code(match.isrc ?? "");
  return isrc ? lists.find((l) => l.isrc === isrc) : undefined;
}

/**
 * A pasted link is cleaned of whitespace only (founder, 2026-12-05): a share sheet pads it and adds a line break, and a
 * field left holding either reads as a failed paste. Nothing else is taken out — a `?si=…` sharing parameter and an
 * `/intl-de/` locale are both part of how Spotify shares a link, and wiping the field for either is what made a paste
 * look like it never landed. An artist name keeps its own spacing while it is typed, and is cleaned when it is used.
 */
const cleanLink = (value: string) => value.replace(/\s+/g, " ").trim();
const cleanName = (value: string) => value.replace(/\s+/g, " ").trim();
/**
 * A pasted name arrives with the share sheet's padding and doubled spaces (founder, 2026-12-05: "  Karma  Came" sat in
 * the field until it was used). A single-line field drops the line break itself, so only the padding and the run of
 * spaces are left to clean; a single space typed between two words stays exactly where it is, and a two-word name can
 * still be typed.
 */
const typingName = (value: string) => value.replace(/^\s+/, "").replace(/\s{2,}/g, " ");

export function StreamingFastTrack({
  userId,
  canCatalog = false,
  onUpgrade,
  onUploadAudio,
  onAgencyCatalog,
  onSaved,
}: {
  userId?: string | undefined;
  /** Prefilling My Catalog is a paid feature (plan §4.6); the diagnosis itself is free on every plan (§4.8). */
  canCatalog?: boolean | undefined;
  onUpgrade?: ((priceId?: string) => void) | undefined;
  /** Opens My Catalog on a prefilled song, at its master upload. */
  onUploadAudio?: ((trackId?: string) => void) | undefined;
  /** Opens the "Confirm with your agency" intake, where the member adds their own official catalog. */
  onAgencyCatalog?: (() => void) | undefined;
  /** Told after songs land in My Catalog, so the Doctor examines them in this same visit. */
  onSaved?: (() => void) | undefined;
}) {
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const linkRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [result, setResult] = useState<Ok | undefined>();
  const [candidates, setCandidates] = useState<ArtistCandidate[] | undefined>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<SavedPull>();
  /** Songs that look like ones already in My Catalog, waiting on the member's choice before anything is written. */
  const [review, setReview] = useState<{
    plan: PrefillPlan;
    tracks: CatalogTrack[];
    choices: Choice[];
  }>();
  const [later, setLater] = useState(false);
  /**
   * The member's own uploaded agency lists: what confirms a work before our MLC lookup is active. A save from an older
   * reader is read again against My Catalog first, so a chip isn't quietly unverified by a verdict that predates each
   * matched work's own recording code (founder, 2026-12-05).
   */
  const savedLists = useMemo(() => readStoredLists(userId), [userId]);
  const stale =
    !!savedLists && Object.values(savedLists.byId).some((e) => e.reader !== STORED_READER);
  const [reread, setReread] = useState<StoredLists>();
  useEffect(() => {
    setReread(undefined);
    if (!savedLists || !stale || !userId) return;
    let live = true;
    listTracks(userId)
      .then((tracks) => {
        if (!live) return;
        const fresh = rereadStored(savedLists, tracks) ?? savedLists;
        if (fresh !== savedLists) writeIntake(userId, STORED_LISTS_KEY, fresh);
        setReread(fresh);
      })
      .catch(() => live && setReread(savedLists));
    return () => {
      live = false;
    };
  }, [savedLists, stale, userId]);
  const ownLists = useMemo(
    () => ownListed(stale ? reread : savedLists),
    [stale, reread, savedLists],
  );
  const ownMatch = (match: Ok["matches"][number] | undefined) =>
    match?.status === "unverified" ? onOwnList(ownLists, match) : undefined;
  const [dismissed, setDismissed] = useState(false);
  /** What the last paste attempt did, in one plain line, so a phone that won't paste says why instead of going quiet. */
  const [pasteNote, setPasteNote] = useState("");

  // A pull is a sitting, not a page: switching intake, leaving the Hub or opening a second window used to empty it.
  // The result is public streaming data, so it stays on this device against the account until it is started over.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const s = readIntake<StreamSession>(userId, "streaming");
    if (s) {
      // Cleaned as it comes back: a sitting saved before this was cleaned carried the share sheet's padding.
      setLink(cleanLink(s.link ?? ""));
      setName(cleanName(s.name ?? ""));
      if (s.candidates?.length) setCandidates(s.candidates);
      else if (s.result) setResult(s.result);
      setSaved(s.saved);
      setLater(!!s.later);
      setDismissed(!!s.dismissed);
    }
    setRestored(true);
  }, [userId]);
  useEffect(() => {
    if (!restored || !userId) return;
    if (!link && !name && !result && !candidates) {
      clearIntake(userId, "streaming");
      return;
    }
    writeIntake<StreamSession>(userId, "streaming", {
      link,
      name,
      result,
      candidates,
      saved,
      later,
      dismissed,
    });
  }, [restored, userId, link, name, result, candidates, saved, later, dismissed]);

  /**
   * A URL pasted from another app's share sheet is filled where iOS refuses it (founder, 2026-12-05). The browser's own
   * paste is always first and is never cancelled; only a paste that left the field exactly as it was — the share-sheet
   * URL a phone will not insert into any field — is filled here, from the link the paste itself carried. A paste that
   * carries no link at all is answered by the same read the Paste button makes, so a share-sheet URL still lands.
   */
  function pasteLink(e: ClipboardEvent<HTMLInputElement>) {
    const field = e.currentTarget;
    const before = field.value;
    const text = cleanLink(linkInPaste(e.clipboardData));
    // The browser inserts after this handler returns, so the field is looked at on the next frame.
    requestAnimationFrame(() => {
      // A field that changed is the browser's own paste: it is never written over.
      if (field.value !== before) return;
      // A field that already holds this link needs nothing: the paste landed where the member put the cursor.
      if (text && field.value.includes(text)) return;
      if (text) {
        insertAtCaret(field, text, setLink);
        field.focus();
        setPasteNote(
          `Paste: iOS inserted nothing, so we filled the field (${text.length} characters).`,
        );
        return;
      }
      // A paste that carried no link at all — the iPhone can hand a share-sheet URL over with no text in it — is answered
      // by the same read the Paste button makes, rather than leaving the field empty with nothing said.
      void readClipboardLink()
        .then((raw) => {
          // The browser inserted it after all: a paste that landed is never written over.
          if (field.value !== before) return;
          const read = cleanLink(raw);
          if (!read) {
            setPasteNote("Paste: neither the paste nor the clipboard handed over a link.");
            return;
          }
          insertAtCaret(field, read, setLink);
          field.focus();
          setPasteNote(
            `Paste: the paste carried no link, so we read the clipboard (${read.length} characters).`,
          );
        })
        .catch(() => setPasteNote("Paste: this browser refused the clipboard read."));
    });
  }

  function forget() {
    setResult(undefined);
    setCandidates(undefined);
    setError(undefined);
    setSaved(undefined);
    setReview(undefined);
    setLater(false);
    setDismissed(false);
  }

  /**
   * Prefills My Catalog with the pull (plan §4.6): recording details from streaming, composition details only from a
   * work The MLC actually returned, and blanks filled from the artist's profile. A song with the same ISRC is never
   * touched; one with the same title but another code waits for the member to choose, so a pull never overwrites an
   * entry on its own.
   */
  async function saveToCatalog() {
    if (!result || !userId) return;
    setSaving(true);
    try {
      const existing = await listTracks(userId);
      const plan = prefillPlan({
        discography: result.discography,
        matches: result.matches,
        existing: existing.map((t) => ({
          id: t.id,
          title: t.title,
          artist: t.artist,
          isrc: t.metadata.isrc,
          album: t.metadata.album,
        })),
        profile: loadProfile(userId),
      });
      if (plan.conflicts.length)
        setReview({ plan, tracks: existing, choices: plan.conflicts.map(() => "keep") });
      else await commit(plan, existing, []);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Couldn't add these songs to your catalog. Try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  /**
   * The release's own cover, saved onto the song it just created (founder, 2026-11-12). The pull has always carried the
   * artwork and never kept it, so a pulled song arrived with no cover and embedding wrote the master's own picture
   * instead of the release art. A CDN that refuses the read leaves the song as it was: the cover is a bonus, never a
   * reason to lose an entry.
   */
  async function attachCover(id: string, song: Metadata) {
    const album = song.album.trim().toLowerCase();
    const url = album
      ? result?.discography.releases.find((r) => r.title.trim().toLowerCase() === album)?.cover
      : undefined;
    if (!url) return;
    const file = await coverFileFrom(url, song.title || "cover");
    if (!file) return;
    try {
      const path = await uploadCatalogFile(userId!, id, "artwork", file, coverExtension(file.type));
      const thumb = await coverThumb(file).catch(() => "");
      await saveTrack(
        { ...song, artPath: path, ...(thumb ? { coverThumb: thumb } : {}) },
        userId!,
        id,
      );
    } catch (e) {
      // Quiet: the song is saved and usable, and the member can add the cover by hand.
      console.warn("The pulled cover wasn't saved:", e instanceof Error ? e.message : e);
    }
  }

  async function commit(plan: PrefillPlan, tracks: CatalogTrack[], choices: Choice[]) {
    let first: string | undefined;
    let updated = 0;
    let both = 0;
    for (const song of plan.songs) {
      const id = await saveTrack(song, userId!);
      first ??= id;
      await attachCover(id, song);
    }
    for (const [i, c] of plan.conflicts.entries()) {
      const choice = choices[i] ?? "keep";
      if (choice === "keep") continue;
      if (choice === "both") {
        const id = await saveTrack(c.song, userId!);
        first ??= id;
        await attachCover(id, c.song);
        both += 1;
        continue;
      }
      const mine = tracks.find((t) => t.id === c.existing.id);
      if (!mine) continue;
      await saveTrack(withStreamingDetails(mine.metadata, c.song), userId!, mine.id);
      updated += 1;
    }
    const added = plan.songs.length + both;
    const kept = plan.conflicts.length - updated - both;
    setSaved({
      added,
      updated,
      kept,
      existing: plan.existingCount,
      matched: plan.matchedCount,
      first,
    });
    setReview(undefined);
    setLater(false);
    if (added || updated) {
      toast.success(
        [added && `${added} song${added === 1 ? "" : "s"} added`, updated && `${updated} updated`]
          .filter(Boolean)
          .join(", ") + " in My Catalog.",
      );
      onSaved?.();
    } else {
      toast.success("Nothing changed: every track here is already in your catalog.");
    }
  }

  async function confirmReview() {
    if (!review) return;
    setSaving(true);
    try {
      await commit(review.plan, review.tracks, review.choices);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Couldn't add these songs to your catalog. Try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function run(pick?: ArtistCandidate) {
    setBusy(true);
    setError(undefined);
    try {
      const r = await runStreamingFastTrack({
        data: {
          ...(pick ? { artistId: pick.id } : {}),
          // Cleaned here, where the link is used, and not while it is typed: a pasted `?si=…` or locale survives.
          ...(!pick && cleanLink(link) ? { link: cleanLink(link) } : {}),
          ...(!pick && cleanName(name) ? { name: cleanName(name) } : {}),
        },
      });
      if (!r.ok) {
        setError(r.error);
        setResult(undefined);
        setCandidates(undefined);
        return;
      }
      if (r.kind === "choose") {
        setCandidates(r.candidates);
        setResult(undefined);
        return;
      }
      setCandidates(undefined);
      setResult(r);
      setSaved(undefined);
      setLater(false);
      setDismissed(false);
    } catch {
      setError("Couldn't reach the server. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  const counts = result ? compositionCounts(result.matches) : undefined;
  const sourceName = result?.discography.source === "spotify" ? "Spotify" : "Deezer";

  return (
    <div className="space-y-4">
      <p className="max-w-[70ch] text-sm text-muted-foreground">
        Paste your Deezer or Spotify artist link, or just type your artist name. We pull every
        released track with its ISRC, UPC, release date and artwork — no account and no approval
        needed.
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1 text-sm">
          <span id="streaming-link-label" className="font-semibold">
            Artist or release link
          </span>
          {/* The browser's own paste is the only paste (founder, 2026-12-05): every earlier attempt cancelled it or wrote
              over what it inserted, which is what left the field empty on a phone. So: a plain text field (never
              `type="url"`, which is what a phone would not paste into) with the URL keyboard, no page-level listener
              that calls preventDefault, and no frame-later re-insertion over a paste that landed. It is not wrapped in
              a <label>, because a long-press inside one aims the paste at the wrapper instead of the field; the title
              names the field for a screen reader through aria-labelledby. The text stays selectable, so the Paste menu
              opens. `cleanLink` trims the whitespace a share sheet adds and keeps everything else. The Paste button is
              the one-tap way in for a keyboard or menu with none of its own, and it sits beside the field in the flow,
              so it can never cover what is typed. The one paste iOS refuses — a URL copied in another app, which it will
              not insert into any field — is filled from the paste's own link in `pasteLink`, and only while the field is
              still exactly as it was; a paste that carries no link at all is answered by the same read the Paste button
              makes, so a share-sheet URL still lands. */}
          <span className="select-text flex items-center gap-2">
            <Input
              ref={linkRef}
              id="streaming-link"
              aria-labelledby="streaming-link-label"
              value={link}
              onChange={(e) => setLink(cleanLink(e.target.value))}
              onPaste={pasteLink}
              placeholder="https://open.spotify.com/artist/…"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="min-w-0 flex-1"
              style={{ userSelect: "text", WebkitUserSelect: "text" }}
            />
            <PasteButton
              what="link"
              onPaste={(text) => {
                insertAtCaret(linkRef.current, text, setLink);
                linkRef.current?.focus();
              }}
              onRefused={() => linkRef.current?.focus()}
              onNote={setPasteNote}
            />
          </span>
        </div>
        <div className="space-y-1 text-sm">
          <span id="streaming-name-label" className="font-semibold">
            Artist name
          </span>
          <Input
            id="streaming-name"
            aria-labelledby="streaming-name-label"
            value={name}
            onChange={(e) => setName(typingName(e.target.value))}
            placeholder="Your artist name"
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            className="select-text"
            style={{ userSelect: "text", WebkitUserSelect: "text" }}
          />
        </div>
      </div>
      {pasteNote && (
        <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
          {pasteNote}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        A link is the most exact way to say who you are — it names you, not just your name. Deezer
        links are read directly; Spotify links are read when our Spotify key is configured.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void run()} disabled={busy || (!link.trim() && !name.trim())}>
          {busy ? <Loader2 className="animate-spin" /> : <CloudDownload />}
          {busy ? "Reading your releases…" : "Pull my streaming releases"}
        </Button>
        {(result || candidates) && (
          <Button variant="ghost" onClick={forget}>
            Start over
          </Button>
        )}
      </div>

      {error && (
        <p className="rounded-xl border border-border bg-muted/40 p-3 text-sm" role="alert">
          {error}
        </p>
      )}

      {candidates && (
        <div className="rounded-2xl border-2 border-primary/40 bg-card p-4">
          <p className="font-bold">Which one is you?</p>
          <p className="mt-1 text-sm text-muted-foreground">
            More than one artist uses this name. We won't guess — pick yourself, and every check
            after this is about your catalog only. A Deezer artist link would skip this step.
          </p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {candidates.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(c)}
                  className="flex w-full items-center gap-3 rounded-xl border border-border p-3 text-left transition hover:border-primary disabled:opacity-50"
                >
                  {c.picture ? (
                    <img
                      src={c.picture}
                      alt=""
                      className="h-10 w-10 rounded-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="h-10 w-10 rounded-full bg-muted" />
                  )}
                  <span className="min-w-0 flex-1">
                    <b className="block truncate">{c.name}</b>
                    <span className="text-xs text-muted-foreground">
                      {c.releaseCount ?? 0} release{(c.releaseCount ?? 0) === 1 ? "" : "s"}
                      {c.fans ? ` · ${c.fans.toLocaleString()} fans` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-3">
              {result.discography.artist.picture && (
                <img
                  src={result.discography.artist.picture}
                  alt=""
                  className="h-12 w-12 rounded-full object-cover"
                  loading="lazy"
                />
              )}
              {/* A phone has no room for the name and the chip on one line, and the chip keeps its own width, so
                  without a floor this column shrank to about 75px: "Karma Came" broke into "Kar/ma/Cam/e" and the
                  counts ran one word per line (founder, 2026-12-05). The floor sends the chip to its own line. */}
              <div className="min-w-[9rem] flex-1">
                <b className="block text-lg">{result.discography.artist.name}</b>
                <span className="text-sm text-muted-foreground">
                  {result.discography.releases.length} release
                  {result.discography.releases.length === 1 ? "" : "s"} ·{" "}
                  {result.discography.trackCount} track
                  {result.discography.trackCount === 1 ? "" : "s"} · {result.discography.withIsrc}{" "}
                  with an ISRC
                  {result.discography.truncated ? " · newest releases only" : ""}
                </span>
              </div>
              <span className="ml-auto rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                Recording side · {result.discography.source === "spotify" ? "Spotify" : "Deezer"}
              </span>
            </div>
          </div>

          {/* §4.6: paid accounts get the pull saved into My Catalog, then choose to upload audio now or later. */}
          {canCatalog ? (
            saved ? (
              <div className="rounded-2xl border-2 border-primary/40 bg-primary/5 p-4 text-sm">
                <p className="font-bold">Your catalog is prefilled</p>
                <p className="mt-1 text-muted-foreground">
                  {saved.added
                    ? `${saved.added} song${saved.added === 1 ? " is" : "s are"} in My Catalog with ${saved.added === 1 ? "its" : "their"} verified details${saved.matched ? `, ${saved.matched} with the writers and publishers on file at The MLC` : ""}. All you need to do is upload your masters, then embed and download them.`
                    : saved.updated
                      ? ""
                      : "Every track in this pull is already in My Catalog, so nothing was added."}
                  {saved.updated
                    ? ` ${saved.updated} of your entries took ${sourceName}'s recording details (ISRC, UPC, release, track number), keeping your writers, lyrics and master.`
                    : ""}
                  {saved.kept
                    ? ` ${saved.kept} of your entries ${saved.kept === 1 ? "was" : "were"} kept as ${saved.kept === 1 ? "it is" : "they are"}, as you chose.`
                    : ""}
                  {saved.existing
                    ? ` ${saved.existing} song${saved.existing === 1 ? " was" : "s were"} already there with the same ISRC and left exactly as ${saved.existing === 1 ? "it is" : "they are"}.`
                    : ""}
                </p>
                {later ? (
                  <p className="mt-2 text-muted-foreground">
                    Kept for later: they're in My Catalog whenever you're ready to add the audio.
                  </p>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button onClick={() => onUploadAudio?.(saved.first)} disabled={!saved.first}>
                      <Upload />
                      Upload audio now
                    </Button>
                    <Button variant="outline" onClick={() => setLater(true)}>
                      Add Audio Later
                    </Button>
                  </div>
                )}
                <p className="mt-2 text-xs text-muted-foreground">{SOVEREIGN_BACKUP}</p>
              </div>
            ) : review ? (
              <div className="rounded-2xl border-2 border-primary/40 bg-card p-4 text-sm">
                <p className="font-bold">
                  {review.plan.conflicts.length} song
                  {review.plan.conflicts.length === 1 ? " looks" : "s look"} like{" "}
                  {review.plan.conflicts.length === 1 ? "one" : "ones"} already in My Catalog
                </p>
                <p className="mt-1 max-w-[68ch] text-muted-foreground">
                  Same title, so this may be the entry you already have — with a different or
                  missing ISRC, or a different artist credit. Choose which entry you want for each.{" "}
                  <b>Use {sourceName}&apos;s</b> puts the released ISRC, UPC, release and track
                  number on your entry and keeps your writers, lyrics and master. Nothing is saved
                  until you confirm.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setReview({ ...review, choices: review.choices.map(() => "streaming") })
                    }
                  >
                    Use {sourceName}&apos;s for all
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setReview({ ...review, choices: review.choices.map(() => "keep") })
                    }
                  >
                    Keep mine for all
                  </Button>
                </div>
                <ul className="mt-3 grid gap-2">
                  {review.plan.conflicts.map((c, i) => (
                    <li
                      key={`${c.existing.id}-${c.song.isrc}`}
                      className="rounded-xl border border-border p-3"
                    >
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Yours
                          </p>
                          <b className="block truncate">{c.existing.title}</b>
                          <span className="text-xs text-muted-foreground">
                            {[
                              c.existing.album,
                              c.existing.isrc ? `ISRC ${c.existing.isrc}` : "No ISRC",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                            {sourceName}
                          </p>
                          <b className="block truncate">{c.song.title}</b>
                          <span className="text-xs text-muted-foreground">
                            {[
                              c.song.album,
                              c.song.releaseDate.slice(0, 4),
                              c.song.isrc ? `ISRC ${c.song.isrc}` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </div>
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={`What to do with ${c.existing.title}`}
                        className="mt-2 flex flex-wrap gap-2"
                      >
                        {(
                          [
                            ["streaming", `Use ${sourceName}'s`],
                            ["keep", "Keep mine"],
                            ["both", "Keep both"],
                          ] as const
                        ).map(([value, label]) => (
                          <Button
                            key={value}
                            type="button"
                            size="sm"
                            role="radio"
                            aria-checked={review.choices[i] === value}
                            variant={review.choices[i] === value ? "default" : "outline"}
                            onClick={() =>
                              setReview({
                                ...review,
                                choices: review.choices.map((x, j) => (j === i ? value : x)),
                              })
                            }
                          >
                            {label}
                          </Button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button onClick={() => void confirmReview()} disabled={saving}>
                    {saving ? <Loader2 className="animate-spin" /> : <CloudDownload />}
                    {saving ? "Saving to My Catalog…" : "Confirm and save"}
                  </Button>
                  <Button variant="ghost" onClick={() => setReview(undefined)} disabled={saving}>
                    Cancel
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {review.plan.songs.length} new song{review.plan.songs.length === 1 ? "" : "s"}{" "}
                    will be added too.
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-card p-4 text-sm">
                <p className="font-bold">Keep these releases in your own catalog</p>
                <p className="mt-1 max-w-[68ch] text-muted-foreground">
                  Every track can be saved to My Catalog with what streaming confirmed: title,
                  artist, release, track number, duration, ISRC, UPC and label. A song you already
                  have with the same ISRC is left untouched; one with the same title and another
                  code is yours to choose. Then upload the masters now or later.
                </p>
                <Button className="mt-3" onClick={() => void saveToCatalog()} disabled={saving}>
                  {saving ? <Loader2 className="animate-spin" /> : <CloudDownload />}
                  {saving
                    ? "Adding to My Catalog…"
                    : `Add ${uniqueRecordings(result)} released track${uniqueRecordings(result) === 1 ? "" : "s"} to My Catalog`}
                </Button>
              </div>
            )
          ) : dismissed ? (
            <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground">
              Your diagnosis below is complete and free. Saving these releases to My Catalog starts
              with Catalog Plus.
            </p>
          ) : (
            <UpgradeLock
              tier="plus"
              title="Save these releases in your own catalog"
              text="Your diagnosis, report and prescriptions stay free. Saving pulled tracks to My Catalog and downloading embedded masters start with Catalog Plus."
              onUpgrade={() => onUpgrade?.()}
              free={{ label: "Not now", onClick: () => setDismissed(true) }}
            />
          )}

          {counts && !result.mlcActive && (
            <div className="rounded-2xl border border-border bg-muted/40 p-4 text-sm">
              <p className="font-semibold">
                Recording data verified. Composition checks not yet active.
              </p>
              <p className="mt-1 text-muted-foreground">
                Your released tracks and their ISRCs are confirmed. The musician-work side — writers
                as registered, publisher, IPI, ISWC — needs our MLC Public Search API access, which
                isn't active yet. Every work below is marked <b>Not yet verified</b>, and Add your
                official catalog opens your own agency list: a work on a list you upload reads
                verified there. None of them are being called missing.
              </p>
            </div>
          )}

          {result.discography.releases.map((release, ri) => (
            <div key={release.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-3">
                {release.cover && (
                  <img
                    src={release.cover}
                    alt=""
                    className="h-14 w-14 rounded-lg object-cover"
                    loading="lazy"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <b className="block">{release.title}</b>
                  <span className="text-xs text-muted-foreground">
                    {[
                      release.recordType,
                      release.releaseDate,
                      release.label,
                      release.upc ? `UPC ${release.upc}` : "no UPC",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              </div>
              <ul className="mt-3 divide-y divide-border">
                {release.tracks.map((track, ti) => (
                  <li
                    key={`${release.id}-${track.deezerId ?? ti}`}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      <b className="font-semibold">{track.title}</b>
                      <span className="block text-xs text-muted-foreground">
                        {track.isrc ?? "no ISRC on this release"}
                      </span>
                    </span>
                    <CompositionChip
                      match={result.matches[indexOfTrack(result, ri, ti)]}
                      title={track.title}
                      mlcActive={result.mlcActive}
                      own={ownMatch(result.matches[indexOfTrack(result, ri, ti)])}
                      onAgencyCatalog={onAgencyCatalog}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Puts text where the caret is in the field, the way the browser's own paste would, and leaves the caret after it. */
function insertAtCaret(field: HTMLInputElement | null, text: string, set: (value: string) => void) {
  const base = field?.value ?? "";
  const start = field?.selectionStart ?? base.length;
  const end = field?.selectionEnd ?? start;
  set(base.slice(0, start) + text + base.slice(end));
  requestAnimationFrame(() => {
    try {
      field?.setSelectionRange(start + text.length, start + text.length);
    } catch {
      /* A field that no longer accepts a selection (unmounted) needs nothing. */
    }
  });
}

/**
 * A link copied from another app arrives as a URL, not as plain text (founder, 2026-12-05). iOS hands that clipboard
 * over as `text/uri-list` or an HTML anchor, and `readText()` answers "" for it — which the Paste button read as "the
 * clipboard is empty", even though the iPhone's own Paste had the link all along. The link is taken out of every
 * representation the clipboard offers, in the order the field wants it: a share-sheet link is a URL or an HTML anchor,
 * and plain text is a keyboard's or a browser's own copy.
 */
const LINK_TYPES = ["text/uri-list", "text/html", "text/plain"];

/** The link inside one representation: a bare URL, a `text/uri-list` list, or an HTML anchor. */
const linkIn = (type: string, raw: string) =>
  type === "text/html"
    ? (raw.match(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/i)?.[1] ?? "")
    : type === "text/uri-list"
      ? (raw.split(/\r?\n/).find((line) => line.trim() && !line.trim().startsWith("#")) ?? "")
      : raw;

const linkInClipboard = async (items: ClipboardItems) => {
  for (const item of items) {
    for (const type of LINK_TYPES) {
      if (!item.types.includes(type)) continue;
      const blob = await item.getType(type).catch(() => undefined);
      const raw = blob ? await blob.text().catch(() => "") : "";
      const link = linkIn(type, raw);
      if (link.trim()) return link;
    }
  }
  return "";
};

/**
 * A URL copied from a share sheet is refused by the field itself (founder, 2026-12-05): iOS Safari will not insert a
 * link copied in another app into any HTML input, whatever the field is — the paste arrives, and the field stays empty
 * exactly as if nothing had been tapped. So the paste's own clipboard is read: it carries the link the member copied,
 * and the browser hands it to the paste without a prompt.
 */
const linkInPaste = (data: DataTransfer | null) => {
  if (!data) return "";
  let types: string[] = [];
  try {
    types = Array.from(data.types);
  } catch {
    types = [];
  }
  for (const type of LINK_TYPES) {
    if (types.length && !types.includes(type)) continue;
    let raw = "";
    try {
      raw = data.getData(type);
    } catch {
      raw = "";
    }
    const link = linkIn(type, raw);
    if (link.trim()) return link;
  }
  return "";
};

/** iPhone and iPad, where the clipboard asks for its own permission and can keep a copied URL to itself. */
const onPhone = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** How long the button waits for the clipboard before it stops and says what to do instead. iOS shows its own paste
 *  prompt for a read, and one the member dismisses can leave the read pending forever — a button that stayed disabled
 *  would leave them with no way in at all. */
const CLIPBOARD_WAIT_MS = 8000;

/** The read, or undefined when the browser's own prompt is still waiting. */
const within = async <T,>(p: Promise<T>, ms: number) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  try {
    return await Promise.race<T | undefined>([p, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

/**
 * The link on the clipboard, read the way the Paste button reads it: `readText()` first, then the item read for a link
 * copied in another app, which `readText()` answers "" for. A read the browser's own prompt leaves waiting answers
 * undefined, and a read it refuses throws, so a paste and a button can say the two differently.
 */
async function readClipboardLink() {
  const clipboard = navigator.clipboard;
  const textRead = await within(Promise.resolve(clipboard?.readText?.() ?? ""), CLIPBOARD_WAIT_MS);
  let raw = textRead ?? "";
  // A link copied in another app is a URL, and `readText` answers "" for it: the item read has the URL the share
  // sheet made, as `text/uri-list` or an HTML anchor. A read that is still waiting is the browser's own prompt, and
  // asking a second time only doubles the prompt, so that one is answered by the caller's message.
  if (textRead !== undefined && !raw.trim() && clipboard?.read) {
    const items = await within(clipboard.read(), CLIPBOARD_WAIT_MS);
    if (items) raw = (await within(linkInClipboard(items), CLIPBOARD_WAIT_MS)) ?? "";
  }
  return raw.replace(/\s+/g, " ").trim();
}

/**
 * A one-tap way in for a phone whose edit menu offers no Paste, or whose keyboard has no paste key. iOS shows its own
 * Allow Paste prompt for this, which is the permission the long-press path never asks for, so the button waits a few
 * seconds for that prompt rather than hanging. A clipboard that hands the app no link at all — iOS keeps a URL copied
 * in another app to itself on some settings — says so plainly and sends the member to the iPhone's own Paste, and to the
 * setting that allows the read, rather than claiming the clipboard is empty and leaving them stuck. When the browser
 * refuses the read — a cross-origin preview frame is refused whatever the member allows — the message says what works
 * there by hand rather than failing silently.
 */
function PasteButton({
  what,
  onPaste,
  onRefused,
  onNote,
}: {
  what: string;
  onPaste: (text: string) => void;
  /** Puts the cursor in the field, so a keyboard paste lands where the member expects it. */
  onRefused?: () => void;
  /** Reports what the read did, in one plain line the member can read back. */
  onNote?: (note: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  async function read() {
    setBusy(true);
    onNote?.("Paste button: waiting for the clipboard…");
    try {
      const text = await readClipboardLink();
      if (!text) {
        onRefused?.();
        onNote?.("Paste button: the clipboard didn't hand over a link.");
        toast.error(
          onPhone()
            ? `iPhone didn't share the clipboard. Press and hold the ${what} field, then tap Paste (or allow it in Settings → Safari → Paste from Other Apps).`
            : `The clipboard didn't hand over a link. Copy your link, then paste it into the ${what} field with your keyboard.`,
        );
        return;
      }
      onPaste(text);
      onNote?.(`Paste button: clipboard read (${text.length} characters).`);
    } catch {
      onRefused?.();
      onNote?.("Paste button: this browser refused the clipboard read.");
      toast.error(
        window.self !== window.top
          ? `This preview can't read the clipboard. Press and hold the ${what} field and choose Paste, or open the page in its own tab.`
          : onPhone()
            ? `iPhone didn't allow the clipboard read. Press and hold the ${what} field, then tap Paste.`
            : `This browser wouldn't share the clipboard. Press and hold the ${what} field, then choose Paste.`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={() => void read()}
      disabled={busy}
      aria-label={`Paste your ${what}`}
      className="shrink-0 rounded-md border border-border px-3 py-1 text-xs font-semibold text-primary transition hover:border-primary disabled:opacity-50"
    >
      Paste
    </button>
  );
}

/** Matches are returned in track order, so the flat position is the release's offset plus the track's index. */
function indexOfTrack(result: Ok, releaseIndex: number, trackIndex: number) {
  let n = 0;
  for (let i = 0; i < releaseIndex; i++) n += result.discography.releases[i]!.tracks.length;
  return n + trackIndex;
}

function CompositionChip({
  match,
  title,
  mlcActive,
  own,
  onAgencyCatalog,
}: {
  match: Ok["matches"][number] | undefined;
  title: string;
  /** Whether our MLC lookup can answer; until the data lookup plan is active it cannot. */
  mlcActive: boolean;
  /** The member's own agency list that carries the work, when one does. */
  own?: { society: string; file: string } | undefined;
  /** Opens the "Confirm with your agency" intake, where their official catalog is added. */
  onAgencyCatalog?: (() => void) | undefined;
}) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(title);
      toast.success("Title copied — paste it into the MLC search.");
    } catch {
      toast.error("Couldn't copy. Select the title by hand.");
    }
  };

  if (!match) return null;
  if (match.status === "matched") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
        title={match.note}
      >
        <ShieldCheck className="h-3.5 w-3.5" /> On file at The MLC
      </span>
    );
  }
  if (match.status === "unregistered") {
    return (
      <span className="inline-flex flex-col items-start gap-0.5 text-xs" title={match.note}>
        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-3 py-1 font-semibold text-destructive">
          <ShieldX className="h-3.5 w-3.5" /> No work on file
        </span>
        <span className="text-muted-foreground">{UNREGISTERED_DIAGNOSIS}</span>
      </span>
    );
  }
  // The member's own agency list verifies the work before our MLC lookup is active: their official export says the
  // work is on file there, so the chip says the same and names the list it was read from (founder, 2026-12-05).
  if (own)
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
        title={`On ${own.file}, the ${own.society} list you uploaded — your own agency catalog, which is the agency's word and never our guess.`}
      >
        <ShieldCheck className="h-3.5 w-3.5" /> Verified in your agency list
      </span>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 font-semibold text-muted-foreground">
        <ShieldQuestion className="h-3.5 w-3.5" /> Not yet verified
      </span>
      {/* The MLC's own search waits for the data lookup plan: until it is active, the field points at the member's own
          official catalog instead of a search the product doesn't have yet (founder, 2026-12-05). */}
      {mlcActive ? (
        <>
          <a
            href={MLC_SEARCH_URL}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-primary underline-offset-2 hover:underline"
          >
            Check at The MLC
          </a>
          <button
            type="button"
            onClick={() => void copy()}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            <Copy className="h-3.5 w-3.5" /> copy title
          </button>
        </>
      ) : (
        onAgencyCatalog && (
          <button
            type="button"
            onClick={onAgencyCatalog}
            className="font-semibold text-primary underline-offset-2 hover:underline"
          >
            Add your official catalog
          </button>
        )
      )}
    </span>
  );
}
