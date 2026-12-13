import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  DollarSign,
  Download,
  FileMusic,
  Globe,
  Handshake,
  Headphones,
  History,
  LayoutGrid,
  Link2,
  Loader2,
  Lock,
  Mail,
  Menu,
  MoreVertical,
  MoreHorizontal,
  Music,
  Pencil,
  Repeat,
  Plus,
  Search,
  Sparkles,
  Star,
  Store,
  StickyNote,
  Trash2,
  Type,
  Upload,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { ArtistAvatar } from "@/components/ArtistOnboarding";
import { HeaderFold } from "@/components/WorkspaceHeaderStack";
import { CATALOG_BUCKET, listTracks, type CatalogTrack } from "@/lib/catalog";
import { useWorkspaceReminders } from "@/hooks/useWorkspaceReminders";
import { loadOnboarding } from "@/lib/artist-profile";
import {
  BLOCK_TYPES,
  GENRE_VOICINGS,
  JOURNAL_THEMES,
  PRODUCER_BEAT_BUCKET,
  ROOT_NOTES,
  SHARE_TOTAL,
  normalizeRoot,
  SCALE_MODES,
  SONG_STATUSES,
  beatPrice,
  BEAT_FILE_ACCEPT,
  MAX_PIANO_LOOP_MINUTES,
  emptyLyrics,
  formatCents,
  journalCoverFromHex,
  journalTheme,
  normalizeCoverHex,
  nextCoverSwatches,
  savedCoverSwatches,
  weekdayIndexFromStored,
  newBlock,
  normalizeLyrics,
  rhymesFor,
  syllableLines,
  type BeatTier,
  type DemoBed,
  type GenreVoicing,
  type LyricBlock,
  type LyricsDoc,
  type PianoIdea,
  type SongDemo,
  type RootNote,
  type ScaleMode,
} from "@/lib/journal";
import {
  acceptBeatLicenseOffer,
  acceptJournalInvite,
  acceptProducerDealInvite,
  declineBeatLicenseOffer,
  addJournalComment,
  buyProducerBeat,
  confirmBeatOrder,
  confirmDealPayment,
  createBeatCoverUpload,
  createBeatFileUpload,
  getBeatDownloads,
  saveBeatFileKey,
  createBeatPreviewUpload,
  createDealStemUpload,
  createJournalSong,
  deleteJournalSong,
  deleteJournalSticker,
  deleteProducerBeat,
  getJournalCover,
  getJournalPage,
  getJournalPayoutStatus,
  inviteJournalCollaborator,
  journalSplitSheet,
  listBeatStore,
  listMyBeatOffers,
  listProducerDeals,
  recordDealStems,
  refreshJournalPayoutStatus,
  removeJournalCollaborator,
  updateJournalCollaboratorShare,
  renameJournalBook,
  retryJournalPayout,
  saveJournalSong,
  saveJournalSticker,
  saveProducerBeat,
  setProducerBeatPublic,
  sendProducerDealAction,
  setJournalReminder,
  setJournalTheme,
  startDealCheckout,
  startJournalPayoutOnboarding,
  startProducerDeal,
  type BeatView,
  type CoverView,
  type DealView,
  type OrderView,
  type SongPage,
  type SongSummary,
} from "@/lib/journal.functions";
import { JournalPiano } from "@/components/JournalPiano";
import { JournalRecorder } from "@/components/JournalRecorder";
import { JournalDemo } from "@/components/JournalDemo";
import { JournalStickerLayer, type StickerView } from "@/components/JournalStickerLayer";
import { myBrand } from "@/lib/brand-load";
import { downloadJournalLyricsPdf } from "@/lib/journal-lyrics-pdf";
import { CoverArtLayer, CoverArtPreview } from "@/components/JournalCoverArt";
import {
  COVER_ART,
  COVER_ART_GROUPS,
  coverArtGroup,
  normalizeCoverArt,
  type CoverArtGroupId,
} from "@/lib/journal-cover-art";
import { BEAT_GENRES, BEAT_KEYS, BEAT_PRICE_DEFAULTS } from "@/lib/beat-form";
import { stickerCoverValue, stickerCoverOf } from "@/lib/beat-cover";
import { BeatCoverPicker } from "@/components/BeatCoverPicker";
import { DrivePickButton } from "@/components/DrivePickButton";
import { BEAT_STORE_PASSES } from "@/lib/plans";
import { beatStoreAccess, getPublicStoreBeat, startBeatStoreCheckout } from "@/lib/beat-store.functions";
import { producerSlug, producerStorePath, rosterFirst } from "@/lib/beat-store";
import { PILL, PILL_IDLE } from "@/lib/cta-store-ui";
import {
  BeatRow,
  BeatStoreSurface,
  useStorePlayer,
  type StoreRowBeat,
} from "@/components/BeatStore";
import { offerStatusLabel, type BeatOfferStatus } from "@/lib/beat-offers";
import { PAYOUT_STATE } from "@/lib/payouts";
import type { PayoutSummary } from "@/lib/payouts.server";

const field = "mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm";
const card = "rounded-2xl border border-border bg-card p-4 sm:p-5";
/** One look for every control in the song header (founder, 2026-12-13): 32px tall, left aligned, same padding. */
const DETAIL_FIELD =
  "h-8 w-full min-w-0 truncate rounded-md border bg-transparent px-2 text-left text-xs shadow-none focus-visible:ring-0";

type Hub = "journal" | "deals" | "beats";

/**
 * The Beat Hub's two roles (founder, 2026-12-12): "Browse & Create" shows the whole catalog with Record and License on
 * every row, and "My Beat Store" shows the producer's own listings and their management. The toggle starts on Browse.
 */
/** CTA Studio's Beat Hub shelves (founder, 2026-12-12): CTA Roster Beats is the default landing view. */
type HubMode = "roster" | "browse" | "mine";

/** An unselected pill, at the same height as the white one beside it. */
const PILL_IDLE_FILL = `${PILL_IDLE} bg-white/[0.04] text-white/70 border border-white/10`;

/** One offer as the producer's inbox reads it: the row plus the beat title the list joins on. */
type OfferRow = {
  id: string;
  beat_id: string;
  beatTitle: string;
  license_tier: string;
  amount_cents: number;
  buyer_legal_name: string;
  message: string;
  status: string;
  created_at: string;
};

/**
 * The Songwriter's Journal (founder spec, 2026-12-07). Free to every member and every invited writer.
 *
 * The cover and table of contents are the front of the book; a song opens its own printed page. The creative suite and
 * the writing tools sit on that page, and the co-writer, producer-deal and beat-store loops hang off it without ever
 * leaving the book. Every write goes through a server function; this component never talks to a journal table directly.
 */
function JournalInner({
  userId,
  onUpgrade,
  onHubChange,
  hub,
  onHub,
  beatMode,
  setBeatMode,
  listTick,
  onListed,
}: {
  userId: string;
  onUpgrade: () => void;
  /** Which room of CTA Studio is open, so the workspace header steps aside for Beat Hub's own header. */
  onHubChange?: ((hub: "journal" | "deals" | "beats") => void) | undefined;
  /** The open room and the Beat Hub's shelf. The header tab's menu holds them now (founder, 2026-12-12). */
  hub: Hub;
  onHub: (hub: Hub) => void;
  beatMode: HubMode;
  setBeatMode: (mode: HubMode) => void;
  /** A count from "+ List a Beat" in the header tab's menu: the listing form opens on each new count. */
  listTick?: number | undefined;
  /** The listing form closed after a menu tap, so the count goes back to zero. */
  onListed?: (() => void) | undefined;
}) {
  const [cover, setCover] = useState<CoverView | null>(null);
  const [page, setPage] = useState<SongPage | null>(null);

  useEffect(() => {
    onHubChange?.(hub);
  }, [hub]); // eslint-disable-line react-hooks/exhaustive-deps
  const [loading, setLoading] = useState(true);
  /** Why the book did not open, so the tab says it instead of leaving a blank space. */
  const [loadError, setLoadError] = useState<string | null>(null);
  const [songId, setSongId] = useState<string | null>(null);
  // A beat's own page deep-links into the store, so the CTA opens that beat rather than the top of the list.
  const [focusBeatId, setFocusBeatId] = useState<string | null>(null);
  // A public store row's Record link (`?record_beat=<slug>`): the beat the Studio opens with, picked before the cover.
  // A writer on a song lands on the lyrics (their take is never replaced from an outside link); on the cover it becomes
  // the next song's reference lane.
  const recordBeatSlug = useMemo(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("record_beat");
  }, []);
  const [storeBeats, setStoreBeats] = useState<StoreRowBeat[]>([]);
  const fnPublicBeat = useServerFn(getPublicStoreBeat);
  const fnStore = useServerFn(listBeatStore);
  const [beatNotice, setBeatNotice] = useState<string | null>(null);
  // "+ List a Beat" in the header tab's menu (founder, 2026-12-12): the Beat Hub opens the listing form, or the pass picker
  // first, the same gate the page's own button used.
  const [listAsked, setListAsked] = useState(false);
  useEffect(() => {
    if (!listTick) return;
    setBeatNotice("closed");
    setListAsked(true);
  }, [listTick]);
  // BEAT STORE opens from Pick a Beat, over the cover and the Beat Hub alike. It used to be drawn on the cover only, so
  // the button did nothing outside it (founder, 2026-12-10). The tab holds it now, around every room.
  const [beatStoreOpen, setBeatStoreOpen] = useState(false);
  useEffect(() => {
    if (!recordBeatSlug) return;
    void (async () => {
      try {
        const found = await fnPublicBeat({ data: { beatSlug: recordBeatSlug } });
        if (!found) {
          toast.error("That beat isn't on the store any more.");
          return;
        }
        setStoreBeats((rows) => (rows.length ? rows : [found.beat]));
      } catch {
        toast.error("Couldn't open that beat.");
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!recordBeatSlug || storeBeats.length) return;
    // The public read found nothing; a signed-in writer's own store still has the beat if they made it.
    void fnStore()
      .then((data) => setStoreBeats(data.beats.filter((b) => b.isPublished).map(beatRowOf)))
      .catch(() => undefined);
  }, [recordBeatSlug, storeBeats.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const recordBeat = useMemo(
    () => storeBeats.find((b) => b.slug === recordBeatSlug) ?? null,
    [storeBeats, recordBeatSlug],
  );
  // The Beat Hub header's picture: the same avatar the workspace header shows (founder, 2026-12-09).
  const profileAvatar = useMemo(() => loadOnboarding(userId)?.avatar ?? "", [userId]);
  // A player of its own for the strip's row: the page is not the store, so the tune here plays on its own.
  const recordPlayer = useStorePlayer();

  /**
   * "New song with this beat": one page is made and the beat is already its reference lane, so the writer opens the
   * demo with the beat in place and never has to pick it again (founder, 2026-12-09).
   */
  const openNewSongWithBeat = async (beat: StoreRowBeat) => {
    setBeatNotice("closed");
    window.history.replaceState(null, "", "?tab=journal&journal=1");
    try {
      const fnSave = await import("@/lib/journal.functions").then((m) => m.saveJournalSong);
      const created = await fnCreateSong({ data: {} });
      await loadCover();
      const bed = bedOfBeat(beat);
      const today = new Date();
      // The new page's own blank lyrics, with the beat as its bed: the save's payload is built here, not from the
      // cover's state, so nothing typed elsewhere holds the beat back.
      await fnSave({
        data: {
          id: created.id,
          title: beat.title ? `${beat.title} song` : "New page",
          musicalKey: normalizeRoot(beat.musicalKey || ""),
          bpm: beat.bpm ?? null,
          status: "draft",
          dateStamp: today.toISOString().slice(0, 10),
          dateCircleDay: String(today.getDate()),
          lyrics: { ...emptyLyrics(), demo: { bed, stems: [] } },
          scratchpad: "",
        },
      });
      await openSong(created.id);
      toast.success(`“${beat.title || "Beat"}” is the reference lane. Record your voice on its own lane.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't start a page with that beat.");
    }
  };

  const fnCover = useServerFn(getJournalCover);
  const fnPage = useServerFn(getJournalPage);
  const fnCreateSong = useServerFn(createJournalSong);
  const fnRename = useServerFn(renameJournalBook);
  const fnTheme = useServerFn(setJournalTheme);
  const fnDeleteSong = useServerFn(deleteJournalSong);
  const fnConfirmDeal = useServerFn(confirmDealPayment);
  const fnConfirmOrder = useServerFn(confirmBeatOrder);
  const fnAcceptInvite = useServerFn(acceptJournalInvite);
  const fnAcceptDeal = useServerFn(acceptProducerDealInvite);
  const fnRefreshPayout = useServerFn(refreshJournalPayoutStatus);

  const artistName = useMemo(() => loadOnboarding(userId)?.stageName?.trim() ?? "", [userId]);

  const loadCover = async () => {
    const next = await fnCover({ data: { artistName: artistName || undefined } });
    setCover(next);
    setLoadError(null);
    return next;
  };

  /** The whole first read again, so a failed one can be tried without reloading the page. */
  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await loadCover();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Couldn't open the journal.");
    } finally {
      setLoading(false);
    }
  };

  const openSong = async (id: string) => {
    setLoading(true);
    try {
      const next = await fnPage({ data: { songId: id } });
      setPage(next);
      setSongId(id);
      window.history.replaceState(null, "", `?tab=journal&journal=1&entry=${id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't open that page.");
    } finally {
      setLoading(false);
    }
  };

  const refreshPage = async () => {
    if (songId) {
      const next = await fnPage({ data: { songId } });
      setPage(next);
    }
    await loadCover();
  };

  // First load: open whatever the address asked for (a shared song, a deal return, a beat receipt).
  const settled = useRef(false);
  useEffect(() => {
    if (settled.current) return;
    settled.current = true;
    const params = new URLSearchParams(window.location.search);
    const requestedHub = params.get("journal");
    const requestedSong = params.get("entry");
    // A free member who picked "write a new song" on the way in lands in a blank page, not on the cover.
    const wantNew = params.get("new") === "1";
    const dealId = params.get("deal");
    const orderId = params.get("order");
    const beatId = params.get("beat");
    const sessionId = params.get("session_id");
    void (async () => {
      try {
        await loadCover();
        // An invite accepted after signing in waits here until the journal opens, so the song joins in one step.
        const waitingInvite = sessionStorage.getItem("cta.journal.invite");
        if (waitingInvite) {
          const joined = await fnAcceptInvite({ data: { token: waitingInvite } });
          sessionStorage.removeItem("cta.journal.invite");
          await loadCover();
          await openSong(joined.songId);
          return;
        }
        const waitingDeal = sessionStorage.getItem("cta.journal.deal");
        if (waitingDeal) {
          await fnAcceptDeal({ data: { token: waitingDeal } });
          sessionStorage.removeItem("cta.journal.deal");
          onHub("deals");
        }
        if (requestedHub === "deals") onHub("deals");
        if (requestedHub === "beats") onHub("beats");
        if (beatId) {
          onHub("beats");
          setFocusBeatId(beatId);
        }
        if (dealId && sessionId) {
          onHub("deals");
          await fnConfirmDeal({ data: { dealId, sessionId } });
          toast.success("The escrow is funded. The producer can deliver the stems.");
        }
        if (orderId && sessionId) {
          onHub("beats");
          await fnConfirmOrder({ data: { orderId, sessionId } });
          toast.success("Payment confirmed. Your license is on file.");
        }
        if (requestedSong) await openSong(requestedSong);
        else if (wantNew) {
          const created = await fnCreateSong({ data: {} });
          await loadCover();
          await openSong(created.id);
        }
        // Back from Stripe's payout setup: re-read the account so the card says ready, not "unfinished".
        if (params.get("payout")) {
          onHub("deals");
          try {
            await fnRefreshPayout();
            toast.success("Payout setup checked with Stripe.");
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : "Couldn't check the payout setup yet.",
            );
          }
        }
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : "Couldn't load the journal.");
        toast.error(error instanceof Error ? error.message : "Couldn't load the journal.");
      } finally {
        setLoading(false);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A slow read says so, with the page's own shape underneath: the tab used to draw nothing but empty space while the
  // book loaded, which looked exactly like a broken Studio (founder, 2026-12-11).
  if (loading && !cover) return <StudioLoading what="Opening the journal…" />;
  // A read that failed says so and offers the retry; it used to return nothing at all after one toast had faded.
  if (!cover) return <StudioFailed message={loadError} onRetry={() => void load()} />;

  if (page) {
    return (
      <SongSheet
        page={page}
        bookTheme={cover.book.theme}
        onBack={() => {
          setPage(null);
          setSongId(null);
          window.history.replaceState(null, "", "?tab=journal");
          void loadCover();
        }}
        onRefresh={refreshPage}
        onUpgrade={onUpgrade}
        onDeleted={async () => {
          setPage(null);
          setSongId(null);
          await loadCover();
        }}
        onOpenDeals={() => {
          setPage(null);
          setSongId(null);
          onHub("deals");
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* BEAT STORE over every room of the tab: Pick a Beat sits on the cover and on the Beat Hub, and a store drawn on
          one room only never answered the other (founder, 2026-12-10). Record opens a page on the beat, ready to record. */}
      {beatStoreOpen ? (
        <BeatStoreOverlay onClose={() => setBeatStoreOpen(false)} onRecord={openNewSongWithBeat} />
      ) : null}
      {/* No room menu of its own (founder, 2026-12-12): the header tab's drop-down names the room, the Beat Hub's
          shelves and the bank setup, so the Studio opens without a second strip on the page. */}

      {recordBeat && !beatNotice ? (
        // A public store row's Record link (founder, 2026-12-09): the beat it named is here, so the writer records on it
        // now instead of hunting for it in the store.
        <section
          aria-label="Record on the beat you picked"
          className="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-3"
        >
          <p className="text-xs text-muted-foreground">
            You picked this beat from the store. Open a song to record on it, or start a new page with it as its
            reference lane.
          </p>
          <BeatRow beat={recordBeat} beats={storeBeats} index={0} player={recordPlayer} />
          {recordPlayer.bars}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={!journalRecordable(recordBeat)}
              onClick={() => void openNewSongWithBeat(recordBeat)}
            >
              <Music className="h-4 w-4" /> New song with this beat
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setBeatNotice("closed")}>
              Not now
            </Button>
          </div>
        </section>
      ) : null}
      {
        // Beat Hub has a header of its own: the same artist name and picture, and the same Hide header button
        // (founder, 2026-12-09). The workspace header steps aside there, so only one header shows.
        hub === "beats" ? <HeaderFold
          tab={`journal-beats-${userId}`}
          title={<ArtistTitle name={artistName} avatar={profileAvatar} />}
        /> : null
      }
      {hub === "journal" ? (
        <Cover
          cover={cover}
          artistName={artistName}
          onRename={async (title) => {
            await fnRename({ data: { title } });
            await loadCover();
          }}
          onTheme={async (theme) => {
            await fnTheme({ data: { theme } });
            await loadCover();
          }}
          onNewSong={async () => {
            const created = await fnCreateSong({ data: {} });
            await loadCover();
            await openSong(created.id);
          }}
          onOpen={openSong}
          onDeleteSong={async (id) => {
            await fnDeleteSong({ data: { songId: id } });
            await loadCover();
            toast.success("Page removed.");
          }}
          onStickerSaved={async () => {
            await loadCover();
          }}
        />
      ) : hub === "deals" ? (
        <DealHub userId={userId} onOpenSong={openSong} />
      ) : (
        <BeatHub
          userId={userId}
          focusBeatId={focusBeatId}
          beatMode={beatMode}
          setBeatMode={setBeatMode}
          listAsked={listAsked}
          onListAsked={() => setListAsked(false)}
        />
      )}
    </div>
  );
}

/**
 * The narrow cut of CTA Studio (founder, 2026-12-12). The header tab's CTA Studio drop-down owns the room, the shelf and
 * "+ List a Beat", so the page draws only the open room, inside one element the workspace can keep mounted across
 * rooms. Everything else — the reads, the demo, the beat store, the deals, the payouts — is the Journal's own.
 */
export function StudioRoom(props: JournalInnerProps) {
  return (
    <div className="contents">
      <Journal {...props} />
    </div>
  );
}

type JournalInnerProps = Parameters<typeof JournalInner>[0];
const Journal = JournalInner;

// ------------------------------------------------------------------ loading

/**
 * The Studio while its book loads, or after the load failed: a named state with the tab's own shape, so a slow read is
 * never mistaken for an empty or broken Studio (founder, 2026-12-11). A failure gets the words and one button to try again.
 */
function StudioLoading({ what }: { what: string }) {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <div className="flex flex-wrap gap-2">
        {["Journal", "Producer deals", "Pick a Beat"].map((room) => (
          <div
            key={room}
            className="h-8 w-28 animate-pulse rounded-md border border-border bg-muted"
            aria-hidden
          />
        ))}
      </div>
      <div className="rounded-xl border border-border bg-card p-5">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Loader2 className="h-4 w-4 animate-spin" /> {what}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">Your songs are safe. This can take a few seconds.</p>
      </div>
      <div className="space-y-2" aria-hidden>
        {[0, 1, 2].map((row) => (
          <div key={row} className="h-16 animate-pulse rounded-xl border border-border bg-muted/60" />
        ))}
      </div>
    </div>
  );
}

/** The Studio when its first read failed: the reason, and the one action that can fix it. */
function StudioFailed({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  return (
    <div className="rounded-xl border border-border bg-card p-6 text-center" role="alert">
      <h3 className="text-base font-bold">CTA Studio didn&rsquo;t open</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        {message || "Your songs are safe. The Studio could not read them just now."}
      </p>
      <Button size="sm" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

// ------------------------------------------------------------------ cover

function Cover({
  cover,
  onRename,
  onTheme,
  onNewSong,
  onOpen,
  onDeleteSong,
  onStickerSaved,
}: {
  cover: CoverView;
  artistName: string;
  onRename: (title: string) => Promise<void>;
  onTheme: (theme: string) => Promise<void>;
  onNewSong: () => Promise<void>;
  onOpen: (id: string) => Promise<void>;
  onDeleteSong: (id: string) => Promise<void>;
  onStickerSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(cover.book.title);
  const [editing, setEditing] = useState(false);
  const [side, setSide] = useState<"mine" | "shared">("mine");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [savingSticker, setSavingSticker] = useState(false);
  const [customCover, setCustomCover] = useState<string | null>(null);
  const [savedCovers, setSavedCovers] = useState<string[]>([]);
  const [stickerDrawer, setStickerDrawer] = useState(false);
  // The preset cover art, saved beside the colour so both follow the member to another browser.
  const [coverArt, setCoverArt] = useState<string | null>(null);
  const [artGroup, setArtGroup] = useState<CoverArtGroupId>("awards");
  const colorInput = useRef<HTMLInputElement>(null);
  const fnStickerDelete = useServerFn(deleteJournalSticker);
  const saveSticker = useServerFn(saveJournalSticker);
  const theme = customCover ? journalCoverFromHex(customCover) : journalTheme(cover.book.theme);

  useEffect(() => setTitle(cover.book.title), [cover.book.title]);

  // A custom cover is the member's own colour, kept with their account (three saved) so it follows them to any browser.
  useEffect(() => {
    let alive = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!alive) return;
      const meta = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
      setCustomCover(normalizeCoverHex(meta["journal_cover_custom"]));
      // One swatch per colour (founder, 2026-12-07): an older save could hold the same hex twice, and the row drew both.
      const saved = Array.isArray(meta["journal_cover_saved"])
        ? savedCoverSwatches(meta["journal_cover_saved"])
        : [];
      setSavedCovers(saved);
      const art = normalizeCoverArt(meta["journal_cover_art"]);
      setCoverArt(art);
      const group = coverArtGroup(art);
      if (group) setArtGroup(group);
    });
    return () => {
      alive = false;
    };
  }, []);

  const applyPreset = async (id: string) => {
    // A colour still waiting to be saved must not land after this and pull the cover back to it.
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    try {
      await onTheme(id);
      if (customCover) {
        setCustomCover(null);
        await supabase.auth.updateUser({ data: { journal_cover_custom: null } });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't change the cover.");
    }
  };

  /** The newest saved list, so a save that follows another one does not work from a stale render. */
  const savedRef = useRef<string[]>([]);
  useEffect(() => {
    savedRef.current = savedCovers;
  }, [savedCovers]);
  const saveTimer = useRef<number | null>(null);

  /**
   * The native picker hands over a colour on every frame of a drag (founder, 2026-12-07): the cover follows each step
   * at once, but only the colour the member settles on is saved. Saving every step filled all three saved swatches
   * with three shades of the same colour.
   */
  const applyCustom = (value: string) => {
    const hex = normalizeCoverHex(value);
    if (!hex) return;
    setCustomCover(hex);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void saveCustom(hex), 600);
  };

  const saveCustom = async (hex: string) => {
    // A colour already in the row keeps its place; a new one takes the first slot and the oldest falls away. The whole
    // list is de-duplicated, so a repeated pick can never store the same swatch twice.
    const next = nextCoverSwatches(savedRef.current, hex);
    setSavedCovers(next);
    savedRef.current = next;
    const { error } = await supabase.auth.updateUser({
      data: { journal_cover_custom: hex, journal_cover_saved: next },
    });
    if (error) toast.error("That colour couldn't be saved to your account.");
  };

  /** One tap picks a preset cover drawing; it is drawn in the cover's own ink, so the colour picker recolours it. */
  const chooseCoverArt = async (id: string | null) => {
    setCoverArt(id);
    const { error } = await supabase.auth.updateUser({ data: { journal_cover_art: id } });
    if (error) toast.error("That cover art couldn't be saved to your account.");
  };

  const songs = side === "mine" ? cover.owned : cover.shared;
  const filtered = songs.filter((s) => {
    const hay =
      `${s.title} ${s.musicalKey} ${s.status} ${s.snippet} ${s.collaborators.join(" ")}`.toLowerCase();
    return (
      (status === "all" || s.status === status) &&
      (!query.trim() || hay.includes(query.trim().toLowerCase()))
    );
  });
  const stickers = cover.stickers.filter((s) => s.targetLocation === "cover" && !s.songId);

  return (
    <div className="space-y-6">
      {/* The journal names itself above the book, not on it (founder, 2026-12-07), as CTA Studio (founder, 2026-12-09). */}
      <p className="text-center text-[10px] font-bold uppercase tracking-[0.35em] text-muted-foreground">
        Came Through Audio · CTA Studio
      </p>
      <div
        className="relative min-h-[440px] overflow-hidden rounded-[28px] border-2 p-6 pb-24 shadow-2xl sm:min-h-[560px] sm:p-10"
        style={{
          background: theme.paper,
          borderColor: theme.stitch,
          color: theme.ink,
        }}
      >
        <div
          className="pointer-events-none absolute inset-3 rounded-[22px] border border-dashed opacity-60"
          style={{ borderColor: theme.stitch }}
        />
        {coverArt ? <CoverArtLayer art={coverArt} ink={theme.ink} accent={theme.accent} /> : null}
        <JournalStickerLayer
          stickers={stickers.map((s) => ({
            id: s.id,
            stickerAsset: s.stickerAsset,
            posX: s.posX,
            posY: s.posY,
            rotation: s.rotation,
            scale: s.scale,
          }))}
          onSave={async (next) => {
            setSavingSticker(true);
            try {
              await saveSticker({
                data: {
                  id: next.id,
                  stickerAsset: next.stickerAsset,
                  targetLocation: "cover",
                  songId: null,
                  posX: next.posX,
                  posY: next.posY,
                  rotation: next.rotation,
                  scale: next.scale,
                },
              });
              await onStickerSaved();
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Couldn't save that sticker.");
            } finally {
              setSavingSticker(false);
            }
          }}
          onDelete={async (id) => {
            await fnStickerDelete({ data: { id } });
            await onStickerSaved();
          }}
          hideBar
          drawerOpen={stickerDrawer}
          onDrawerOpenChange={setStickerDrawer}
        />
        <div className="relative z-10 mx-auto max-w-2xl text-center">
          {editing ? (
            <div className="mx-auto mt-3 flex max-w-xl gap-2">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                autoFocus
                className="bg-black/20 text-center text-xl"
                style={{ color: theme.ink }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  void onRename(title).then(() => setEditing(false));
                }}
              />
              <Button
                size="sm"
                onClick={() => void onRename(title).then(() => setEditing(false))}
                disabled={!title.trim()}
              >
                <Check className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2">
              <h2
                className="flex min-w-0 flex-wrap items-center justify-center gap-1.5 text-2xl font-black leading-tight sm:text-4xl"
                style={{ color: theme.ink }}
              >
                {title}
                <button
                  type="button"
                  aria-label="Rename this journal"
                  onClick={() => setEditing(true)}
                  className="rounded-full p-1 opacity-60 transition hover:opacity-100"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </h2>
              {/* The new-song button sits at the right of the title (founder, 2026-12-07), not in a row of its own. */}
              <button
                type="button"
                aria-label="New song"
                title="New song"
                onClick={() => void onNewSong()}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#004AAD] text-white transition hover:bg-[#004AAD]/90"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
        {savingSticker ? (
          <span className="absolute bottom-3 left-3 z-10 text-[10px] opacity-60">
            Saving sticker…
          </span>
        ) : null}
      </div>

      {/* One row of cover swatches, on the cover view: the four presets, three saved colours of their own, and the picker. */}
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-card/60 px-3 py-2">
        <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          Cover
        </span>
        <div className="flex flex-1 items-center gap-2 overflow-x-auto py-0.5">
          {JOURNAL_THEMES.map((preset) => {
            const active = !customCover && cover.book.theme === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                title={`${preset.label} — ${preset.note}`}
                aria-label={preset.label}
                aria-pressed={active}
                onClick={() => void applyPreset(preset.id)}
                className="h-7 w-7 shrink-0 rounded-full border transition hover:scale-105"
                style={{
                  background: preset.cover,
                  borderColor: active ? "#FFD700" : "var(--border)",
                  boxShadow: active ? "0 0 0 2px rgba(255,215,0,0.5)" : undefined,
                }}
              />
            );
          })}
          {savedCovers
            // A colour a preset already shows is drawn once, as that preset: two identical circles said nothing.
            .filter((hex) => !JOURNAL_THEMES.some((preset) => preset.cover.toUpperCase() === hex))
            .map((hex) => {
              const active = customCover === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  title={`Saved colour ${hex}`}
                  aria-label={`Saved cover colour ${hex}`}
                  aria-pressed={active}
                  onClick={() => void applyCustom(hex)}
                  className="h-7 w-7 shrink-0 rounded-full border transition hover:scale-105"
                  style={{
                    background: hex,
                    borderColor: active ? "#FFD700" : "var(--border)",
                    boxShadow: active ? "0 0 0 2px rgba(255,215,0,0.5)" : undefined,
                  }}
                />
              );
            })}
          {/* A label around the colour input: a label opens the system picker on every browser, a hidden input does not. */}
          <label
            title="Pick your own cover colour"
            aria-label="Pick your own cover colour"
            className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-border text-muted-foreground transition hover:scale-105 hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" />
            <input
              ref={colorInput}
              type="color"
              value={customCover ?? "#004AAD"}
              aria-label="Custom cover colour"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              onChange={(event) => applyCustom(event.target.value)}
            />
          </label>
        </div>
        <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:inline">
          {theme.label} · saved to your account
        </span>
      </div>

      {/* The decorate bar holds the stickers and the preset cover art (founder, 2026-12-07), under the colours so
          the journal itself stays in view. The drawings follow the swatch above them. */}
      <div className="space-y-2 rounded-2xl border border-border bg-card/60 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            Decorate
          </span>
          <button
            type="button"
            onClick={() => setStickerDrawer(true)}
            className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#FFD700] px-3 text-[11px] font-bold text-[#0b0b0b] transition hover:bg-[#FFD700]/90"
          >
            <Sparkles className="h-3.5 w-3.5" /> Stickers
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {COVER_ART_GROUPS.map((group) => {
            const active = artGroup === group.id;
            return (
              <button
                key={group.id}
                type="button"
                title={group.note}
                aria-pressed={active}
                onClick={() => setArtGroup(group.id)}
                className={`h-6 rounded-full border px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] transition ${
                  active
                    ? "border-[#FFD700] bg-[#FFD700]/15 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {group.label}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={!coverArt}
            onClick={() => void chooseCoverArt(null)}
            className={`h-6 rounded-full border px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] transition ${
              !coverArt
                ? "border-[#FFD700] bg-[#FFD700]/15 text-foreground"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            Plain
          </button>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {COVER_ART.filter((art) => art.group === artGroup).map((art) => {
            const active = coverArt === art.id;
            return (
              <button
                key={art.id}
                type="button"
                title={art.label}
                aria-label={`Cover art: ${art.label}`}
                aria-pressed={active}
                onClick={() => void chooseCoverArt(art.id)}
                className={`h-12 w-16 shrink-0 overflow-hidden rounded-lg border transition hover:scale-[1.03] ${
                  active ? "border-[#FFD700] ring-2 ring-[#FFD700]/40" : "border-border"
                }`}
              >
                <CoverArtPreview
                  art={art.id}
                  ink={theme.ink}
                  accent={theme.accent}
                  color={theme.cover}
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <h3 className="text-lg font-bold">{title}</h3>
        <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-muted-foreground">
          Index
        </span>
      </div>
      <div id="journal-toc" className={card}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-lg bg-muted p-1">
            {(["mine", "shared"] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setSide(id)}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${side === id ? "bg-background shadow-sm" : "text-muted-foreground"}`}
              >
                {id === "mine" ? "My Songs" : "Shared With Me"}
                <span className="ml-1 opacity-60">
                  {id === "mine" ? cover.owned.length : cover.shared.length}
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search lyrics, title, key, status, collaborator"
                className="pl-9 sm:w-80"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="all">Every status</option>
              {SONG_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-border p-8 text-center">
            <FileMusic className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">
              {side === "mine"
                ? "The first page is blank."
                : "Nothing has been shared with you yet."}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {side === "mine"
                ? "Start a song with + New song. It opens as an Idea, and the cover remembers it."
                : "When a songwriter invites your email, the song lands here with the share and permission they set."}
            </p>
          </div>
        ) : (
          <>
            <div className="mt-5 hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-2 py-2">Page</th>
                    <th className="px-2 py-2">Song</th>
                    <th className="px-2 py-2">Key · Tempo</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2">Collaborators</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s, index) => (
                    <tr key={s.id} className="border-t border-border/70">
                      <td className="px-2 py-3 font-mono text-xs text-muted-foreground">
                        {String(index + 1).padStart(2, "0")}
                      </td>
                      <td className="px-2 py-3">
                        <button
                          type="button"
                          onClick={() => void onOpen(s.id)}
                          className="text-left font-semibold hover:underline"
                        >
                          {s.title || (
                            <span className="rounded-full border border-dashed border-border px-2 py-0.5 text-xs text-muted-foreground">
                              Untitled
                            </span>
                          )}
                        </button>
                        {s.snippet ? (
                          <p className="mt-1 line-clamp-1 max-w-xs text-xs text-muted-foreground">
                            {s.snippet}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-2 py-3 text-muted-foreground">{keyLine(s)}</td>
                      <td className="px-2 py-3">
                        <StatusPill status={s.status} />
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex flex-wrap gap-1">
                          {s.collaborators.length ? (
                            s.collaborators.map((n) => (
                              <span
                                key={n}
                                className="rounded-full border border-border px-2 py-0.5 text-[11px]"
                              >
                                {initials(n)}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => void onOpen(s.id)}>
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                          {s.isOwner ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Remove this page"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Remove “${s.title || "Untitled"}” and its versions? This cannot be undone.`,
                                  )
                                )
                                  void onDeleteSong(s.id);
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 space-y-2 sm:hidden">
              {filtered.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void onOpen(s.id)}
                  className="flex w-full items-start justify-between gap-3 rounded-xl border border-border p-3 text-left"
                >
                  <div>
                    <p className="font-semibold">{s.title || "Untitled"}</p>
                    <p className="text-xs text-muted-foreground">
                      {keyLine(s)} · {s.status}
                    </p>
                    <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                      {s.snippet || "No lyrics yet"}
                    </p>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0" />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
function keyLine(s: SongSummary) {
  return [s.musicalKey, s.bpm ? `${s.bpm} BPM` : ""].filter(Boolean).join(" · ") || "—";
}
function StatusPill({ status }: { status: string }) {
  const meta = SONG_STATUSES.find((s) => s.id === status) ?? SONG_STATUSES[0];
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

// ------------------------------------------------------------------ song page

function SongSheet({
  page,
  bookTheme,
  onBack,
  onRefresh,
  onUpgrade,
  onDeleted,
  onOpenDeals,
}: {
  page: SongPage;
  /** The journal's own cover preset, so the entry header wears the book it belongs to. */
  bookTheme: string;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onUpgrade: () => void;
  onDeleted: () => Promise<void>;
  onOpenDeals: () => void;
}) {
  const song = page.song;
  // The entry header wears the member's own journal (founder, 2026-12-10): the book's cover preset, or the colour they
  // picked, so a page opens in the same paper, ink and stitching as its cover.
  const [coverHex, setCoverHex] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!alive) return;
      const meta = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
      setCoverHex(normalizeCoverHex(meta["journal_cover_custom"]));
    });
    return () => {
      alive = false;
    };
  }, []);
  const theme = coverHex ? journalCoverFromHex(coverHex) : journalTheme(bookTheme);
  const [title, setTitle] = useState(song.title);
  const [status, setStatus] = useState(song.status);
  const [keyName, setKeyName] = useState<RootNote>(() =>
    normalizeRoot(song.musicalKey.split(" ")[0]),
  );
  const [mode, setMode] = useState<ScaleMode>(
    (SCALE_MODES.find((m) => song.musicalKey.includes(m)) ?? "Major") as ScaleMode,
  );
  const [genre, setGenre] = useState<GenreVoicing>("Hip Hop");
  const [bpm, setBpm] = useState(song.bpm ? String(song.bpm) : "");
  const [dateStamp, setDateStamp] = useState(song.dateStamp);
  const [day, setDay] = useState<number | null>(() => weekdayIndexFromStored(song.dateCircleDay));
  const [lyrics, setLyrics] = useState<LyricsDoc>(normalizeLyrics(song.lyrics));
  const [scratchpad, setScratchpad] = useState(song.scratchpad);
  /**
   * The words as a PDF (founder, 2026-12-10): Came Through Audio's own header by default, or the member's Personal
   * Branding kit when their plan or a paid kit year allows one. `myBrand` asks the server, so the browser never turns a
   * kit on, and a failed check simply prints our header.
   */
  const exportLyrics = async () => {
    try {
      const brand = await myBrand("lyrics");
      await downloadJournalLyricsPdf(
        {
          title,
          meta: [`${keyName} ${mode}`, bpm ? `${bpm} BPM` : "", status].filter(Boolean).join(" · "),
          blocks: lyrics.blocks.map((block) => ({ type: block.type, text: block.text })),
          notes: scratchpad,
        },
        brand,
      );
      toast.success(
        brand
          ? "Lyrics PDF downloaded with your brand kit."
          : "Lyrics PDF downloaded in Came Through Audio branding.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make that lyrics PDF.");
    }
  };
  const [focusBlock, setFocusBlock] = useState<string | null>(null);
  const [typewriter, setTypewriter] = useState(false);
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // The song header starts as a compact bar with its title, key and tempo, so the lyrics are at the top of the screen
  // on every page load (founder, 2026-12-13, reaffirmed 2026-12-13). The chevron opens the rest for this visit only.
  const [headerFolded, setHeaderFolded] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [scratchOpen, setScratchOpen] = useState(false);
  // The page sticker drawer sits under the lyrics now (founder, 2026-12-10), not floating over the words.
  const [pageStickerDrawer, setPageStickerDrawer] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
  const [dealOpen, setDealOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [split, setSplit] = useState<{
    allowed: boolean;
    songTitle?: string;
    writers: { name: string; email: string; share: number; role: string }[];
  } | null>(null);
  const [rhymeWord, setRhymeWord] = useState("");

  const fnSave = useServerFn(saveJournalSong);
  const fnReminder = useServerFn(setJournalReminder);
  const fnInvite = useServerFn(inviteJournalCollaborator);
  const fnRemoveCollaborator = useServerFn(removeJournalCollaborator);
  const fnUpdateShare = useServerFn(updateJournalCollaboratorShare);
  // What the owner has typed into a writer's share box, before it is saved to the page.
  const [shareDrafts, setShareDrafts] = useState<Record<string, string>>({});

  /** Change a co-writer's share after the fact: the page keeps its writers, only the number moves. */
  const saveShare = async (collaboratorId: string, fallback: number) => {
    const raw = shareDrafts[collaboratorId] ?? String(fallback);
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      toast.error("Type a percentage first.");
      return;
    }
    try {
      const saved = await fnUpdateShare({ data: { collaboratorId, share: value } });
      setShareDrafts((drafts) => {
        const next = { ...drafts };
        delete next[collaboratorId];
        return next;
      });
      await onRefresh();
      toast.success(`Share changed to ${saved.share}%.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't change that share.");
    }
  };
  const fnSplit = useServerFn(journalSplitSheet);
  const fnComment = useServerFn(addJournalComment);
  const fnDeleteSong = useServerFn(deleteJournalSong);
  const fnStickerSave = useServerFn(saveJournalSticker);
  const fnStickerDelete = useServerFn(deleteJournalSticker);
  const reminders = useWorkspaceReminders();

  useEffect(() => {
    setTitle(song.title);
    setStatus(song.status);
    setKeyName(normalizeRoot(song.musicalKey.split(" ")[0]));
    setMode((SCALE_MODES.find((m) => song.musicalKey.includes(m)) ?? "Major") as ScaleMode);
    setBpm(song.bpm ? String(song.bpm) : "");
    setDateStamp(song.dateStamp);
    setDay(weekdayIndexFromStored(song.dateCircleDay));
    setLyrics(normalizeLyrics(song.lyrics));
    setScratchpad(song.scratchpad);
  }, [song.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // One write path: the page, its piano ideas and its scratchpad always go to the server together.
  const persist = async (doc: LyricsDoc) => {
    await fnSave({
      data: {
        id: song.id,
        title,
        musicalKey: `${keyName} ${mode}`,
        bpm: bpm ? Number(bpm) : null,
        status,
        dateStamp,
        dateCircleDay: day === null ? null : String(day),
        lyrics: doc,
        scratchpad,
      },
    });
    await onRefresh();
  };

  const save = async () => {
    if (!page.canEdit) return;
    setSaving(true);
    try {
      await persist(lyrics);
      toast.success("Page saved. Every lyric change is timestamped.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save the page.");
    } finally {
      setSaving(false);
    }
  };

  const pianoIdeas = lyrics.piano ?? [];
  const changePianoIdeas = async (next: PianoIdea[]) => {
    if (!page.canEdit) throw new Error("Only an editor can save a piano idea.");
    setLyrics((current) => ({ ...current, piano: next }));
    await persist({ ...lyrics, piano: next });
  };

  const [beatStoreOpen, setBeatStoreOpen] = useState(false);

  /**
   * A beat from BEAT STORE becomes the demo's locked reference lane (founder, 2026-12-09): its title, tempo, key and
   * producer travel with it, and the writer's voice records on a separate lane. An unsaved take is never thrown away
   * without a yes.
   */
  const pickStoreBeat = async (beat: StoreRowBeat) => {
    if (!page.canEdit) {
      toast.error("Only an editor can change the demo.");
      return;
    }
    if (page.demo.stems.length) {
      const ok = window.confirm(
        "Replace this demo's bed? The beat becomes the reference lane, and your saved vocal stems stay on the page.",
      );
      if (!ok) return;
    }
    try {
      await setReferenceBeat(beat);
    } catch (error) {
      // The save is refused (for example a beat field the page does not accept yet), so the reason is shown instead of a
      // success that never reached the page (founder, 2026-12-09).
      toast.error(error instanceof Error ? error.message : "Couldn't set that beat as the reference lane.");
    }
  };

  /**
   * One write for a store beat: the bed, the page's KEY and TEMPO, the beat link and its license go to the server
   * together. The save's own payload is built here, not from the page's state, so a title or lyric still being typed can
   * never hold the bed back (founder, 2026-12-09).
   */
  const setReferenceBeat = async (beat: StoreRowBeat) => {
    const bed = {
      kind: "beat" as const,
      label: beat.title || "Beat",
      key: "",
      beatId: beat.id,
      ...(beat.producerId ? { producerId: beat.producerId } : {}),
      storeOwnerType: beat.storeOwnerType ?? ("independent" as const),
      bpm: beat.bpm ?? null,
      musicalKey: beat.musicalKey,
      ...(beat.previewUrl ? { previewUrl: beat.previewUrl } : {}),
      licenseStatus: "unlicensed_draft" as const,
    };
    const nextKey = normalizeRoot(beat.musicalKey || "");
    const nextBpm = beat.bpm ? String(beat.bpm) : "";
    const demo = { ...page.demo, bed };
    setLyrics((current) => ({ ...current, demo }));
    try {
      await fnSave({
        data: {
          id: song.id,
          title,
          musicalKey: `${nextKey} ${mode}`,
          bpm: nextBpm ? Number(nextBpm) : null,
          status,
          dateStamp,
          dateCircleDay: day === null ? null : String(day),
          lyrics: { ...lyrics, demo },
          scratchpad,
        },
      });
    } catch (error) {
      setLyrics((current) => ({ ...current, demo: page.demo }));
      throw error;
    }
    setKeyName(nextKey);
    setBpm(nextBpm);
    await onRefresh();
    toast.success(`“${beat.title || "Beat"}” is the reference lane. Record your voice on its own lane.`);
  };

  const changeDemo = async (next: SongDemo) => {
    if (!page.canEdit) throw new Error("Only an editor can change the demo.");
    setLyrics((current) => ({ ...current, demo: next }));
    await persist({ ...lyrics, demo: next });
  };

  const setBlock = (id: string, text: string) =>
    setLyrics((current) => ({
      blocks: current.blocks.map((b) => (b.id === id ? { ...b, text } : b)),
    }));
  const insertBlock = (type: LyricBlock["type"]) =>
    setLyrics((current) => ({ blocks: [...current.blocks, newBlock(type)] }));
  const removeBlock = (id: string) =>
    setLyrics((current) => ({
      blocks:
        current.blocks.length > 1 ? current.blocks.filter((b) => b.id !== id) : current.blocks,
    }));

  const root = normalizeRoot(keyName);
  const rhymes = useMemo(
    () =>
      rhymesFor(
        rhymeWord,
        lyrics.blocks.flatMap((b) => b.text.toLowerCase().match(/[a-z']+/g) ?? []),
      ),
    [rhymeWord, lyrics],
  );

  const remind = async (dueAt: string, label: string) => {
    await fnReminder({ data: { songId: song.id, reminderAt: dueAt } });
    reminders?.add({
      title: `Revisit & polish “${title || "Untitled"}”`,
      note: `${label} · CTA Studio`,
      dueAt,
      destination: "general",
      contextType: "custom",
      contextId: song.id,
      href: `/workspace?tab=journal&journal=1&entry=${song.id}`,
    });
    setRemindOpen(false);
    toast.success(`Reminder set for ${new Date(dueAt).toLocaleDateString()}.`);
  };

  /**
   * SPLITS & DEAL ROOM (founder, 2026-12-13): the Writers card and the Producer deal card were two boxes at the side of
   * the page. They are one card at the bottom now, with a Split Sheet tab and a Deal Room tab, and the Menu's "Invite
   * co-writer" and "Deals" open the same two. The shares, the invite and the deal flow are unchanged.
   */
  // The quick beat bar's menu, the file picker it opens, and the one text a Drive or loop choice needs.
  const [beatMenuOpen, setBeatMenuOpen] = useState(false);
  // A touch anywhere outside the bar's menu closes it (founder, 2026-12-13): the bar sits over the lyrics, so an open
  // menu must not stay in the way of a line.
  useEffect(() => {
    if (!beatMenuOpen) return;
    const close = (event: PointerEvent) => {
      const node = event.target as HTMLElement | null;
      if (node?.closest?.("[data-beat-bar-menu]")) return;
      setBeatMenuOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [beatMenuOpen]);
  const [pianoLoopOpen, setPianoLoopOpen] = useState(false);
  const beatFileRef = useRef<HTMLInputElement | null>(null);
  /**
   * A file chosen in the bar (or in Google Drive) becomes the demo's bed the same way the demo card made a bed before
   * (founder, 2026-12-13): the page's own copy of the demo is written first, then the chosen beat is the bed.
   */
  const pickBeatFile = async (file: File) => {
    if (!page.canEdit) {
      toast.error("Only an editor can change the beat.");
      return;
    }
    // The studio owns the upload (its signed URL already lives there), so the bar just hands the file over.
    setDemoPick(file);
  };
  const [demoPick, setDemoPick] = useState<File | null>(null);
  const beatBar = (
    <div className="relative rounded-2xl border border-border bg-card p-2" data-beat-bar-menu>
      <div className="flex flex-wrap items-center gap-1.5">
        {/* The primary action keeps its whole label on a phone (founder, 2026-12-13): it is the one tap that matters,
            so the second button wraps under it instead of squeezing it. */}
        <Button
          size="sm"
          onClick={() => setBeatStoreOpen(true)}
          disabled={!page.canEdit}
          className="h-9 w-full shrink-0 rounded-full bg-[#004AAD] px-3 text-xs font-bold text-white hover:bg-[#004AAD]/90 sm:w-auto"
        >
          <Music className="h-4 w-4" /> Pick a CTA Beat
        </Button>
        <div className="relative w-full sm:w-auto">
          <Button
            size="sm"
            variant="outline"
            aria-haspopup="menu"
            aria-expanded={beatMenuOpen}
            disabled={!page.canEdit}
            onClick={() => setBeatMenuOpen((open) => !open)}
            className="h-9 w-full justify-start rounded-full px-3 text-xs sm:w-auto"
          >
            <Plus className="h-3.5 w-3.5" /> Upload / Drive / Piano Loop
            <ChevronDown className="h-3.5 w-3.5" />
          </Button>
          {beatMenuOpen ? (
            <div
              role="menu"
              className="absolute left-0 top-10 z-30 w-60 rounded-xl border border-border bg-popover p-1 text-sm shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted/50"
                onClick={() => {
                  setBeatMenuOpen(false);
                  beatFileRef.current?.click();
                }}
              >
                <Upload className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Upload a beat
                  <span className="block text-[10px] text-muted-foreground">An MP3 or WAV file, up to 50 MB.</span>
                </span>
              </button>
              {/* Google Drive keeps its own button and its own sign-in window (founder, 2026-12-09): it is the row
                  that opens Google's picker, and the chosen file takes the same path an uploaded beat takes. */}
              <div className="px-2 py-1">
                <DrivePickButton
                  label="From Google Drive"
                  size="sm"
                  disabled={!page.canEdit}
                  onFiles={(picked) => {
                    setBeatMenuOpen(false);
                    if (picked[0]) void pickBeatFile(picked[0]);
                  }}
                />
              </div>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted/50"
                onClick={() => {
                  setBeatMenuOpen(false);
                  setPianoLoopOpen(true);
                }}
              >
                <Repeat className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Use the piano loop
                  <span className="block text-[10px] text-muted-foreground">
                    The piano's own key, tempo and chord loop.
                  </span>
                </span>
              </button>
            </div>
          ) : null}
        </div>
        {page.demo.bed ? (
          <span className="min-w-0 truncate rounded-full border border-border px-2 py-1 text-[10px] text-muted-foreground">
            Bed · {page.demo.bed.label}
          </span>
        ) : (
          <span className="min-w-0 truncate px-1 text-[10px] text-muted-foreground">
            No beat yet — pick one, then record below.
          </span>
        )}
      </div>
      <input
        ref={beatFileRef}
        type="file"
        accept={BEAT_FILE_ACCEPT}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // The File is read before the input is cleared: Safari drops a blob whose input was reset in the same tick.
          window.setTimeout(() => {
            event.target.value = "";
          }, 0);
          if (file) void pickBeatFile(file);
        }}
      />
    </div>
  );

  const [splitTab, setSplitTab] = useState<"splits" | "deal">("splits");
  // The Quick Beat & Loop Bar's piano loop: the piano's own key, tempo and chord loop set the bed (founder, 2026-12-13).
  const [pianoLoopPick, setPianoLoopPick] = useState("");
  const [pianoLoopMinutes, setPianoLoopMinutes] = useState(2);
  const pianoLoopDialog = (
    <Dialog open={pianoLoopOpen} onOpenChange={setPianoLoopOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Use the piano loop</DialogTitle>
          <DialogDescription>
            The loop plays in {keyName} {mode}
            {bpm ? ` at ${bpm} BPM` : ""}, the key and tempo the Reference Piano shows. Pick an idea the piano saved.
          </DialogDescription>
        </DialogHeader>
        {pianoIdeas.length ? (
          <div className="space-y-3">
            <select
              value={pianoLoopPick || (pianoIdeas[0]?.id ?? "")}
              onChange={(e) => setPianoLoopPick(e.target.value)}
              aria-label="Piano idea for the loop"
              className={field}
            >
              {pianoIdeas.map((idea) => (
                <option key={idea.id} value={idea.id}>
                  {idea.name} · {idea.notes.length} notes
                </option>
              ))}
            </select>
            <div>
              <Label>Loop length (minutes)</Label>
              <Input
                type="number"
                min={1}
                max={MAX_PIANO_LOOP_MINUTES}
                value={pianoLoopMinutes}
                onChange={(e) =>
                  setPianoLoopMinutes(Math.min(MAX_PIANO_LOOP_MINUTES, Math.max(1, Number(e.target.value) || 1)))
                }
                className="mt-1"
              />
            </div>
            <Button
              className="w-full"
              onClick={() => {
                const idea = pianoIdeas.find((item) => item.id === (pianoLoopPick || pianoIdeas[0]?.id));
                if (!idea) return;
                void changeDemo({
                  ...page.demo,
                  stems: page.demo.stems.map(({ url: _url, ...stem }) => stem),
                  bed: { kind: "piano", label: `${idea.name} loop`, ideaId: idea.id, loopMinutes: pianoLoopMinutes },
                })
                  .then(() => {
                    setPianoLoopOpen(false);
                    toast.success(`“${idea.name}” loops under this page. Record below.`);
                  })
                  .catch((error: unknown) =>
                    toast.error(error instanceof Error ? error.message : "Couldn't set that loop."),
                  );
              }}
            >
              <Repeat className="h-4 w-4" /> Use this loop
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Save a piano idea under the keys first — the loop is the idea the Reference Piano recorded.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );

  const splitsDealCard = (
    <div id="splits-deal-room" className={`${card} scroll-mt-24`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 font-bold">
          <Handshake className="h-4 w-4" /> Splits &amp; Deal Room
        </h4>
        <div className="flex items-center gap-1 rounded-full border border-border p-0.5" role="group" aria-label="Splits and deal sections">
          {(
            [
              ["splits", "Split Sheet"],
              ["deal", "Deal Room"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={splitTab === value}
              onClick={() => setSplitTab(value)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                splitTab === value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {splitTab === "splits" ? (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Users className="h-4 w-4" /> Writers
              {page.collaborators.length ? (
                <span className="text-[11px] font-normal text-muted-foreground">
                  {Math.round(page.collaborators.reduce((n, c) => n + c.proposedShare, 0) * 10) / 10}% of{" "}
                  {SHARE_TOTAL}% given
                </span>
              ) : null}
            </p>
            {page.isOwner ? (
              <Button size="sm" variant="ghost" aria-label="Invite a co-writer" onClick={() => setInviteOpen(true)}>
                <Plus className="h-3 w-3" /> Invite
              </Button>
            ) : null}
          </div>
          <ul className="mt-2 space-y-2 text-sm">
            {page.collaborators.length === 0 ? (
              <li className="text-muted-foreground">No co-writers yet.</li>
            ) : (
              page.collaborators.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.legalName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.email} · {c.proposedShare}% ·{" "}
                      {c.permission === "edit" ? "can edit" : "comment only"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {c.status === "accepted" ? "Accepted" : "Invite pending"}
                    </p>
                    {page.isOwner ? (
                      <div className="mt-1 flex items-center gap-1">
                        <Input
                          type="number"
                          min={0}
                          max={SHARE_TOTAL}
                          step={1}
                          aria-label={`${c.legalName} share`}
                          value={shareDrafts[c.id] ?? String(c.proposedShare)}
                          onChange={(e) =>
                            setShareDrafts((drafts) => ({ ...drafts, [c.id]: e.target.value }))
                          }
                          className="h-7 w-16 px-2 text-xs"
                        />
                        <span className="text-[11px] text-muted-foreground">%</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          aria-label={`Save ${c.legalName}'s share`}
                          disabled={
                            (shareDrafts[c.id] ?? String(c.proposedShare)) === String(c.proposedShare)
                          }
                          onClick={() => void saveShare(c.id, c.proposedShare)}
                        >
                          Save
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  {page.isOwner ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Remove collaborator"
                      onClick={() =>
                        void fnRemoveCollaborator({ data: { collaboratorId: c.id } }).then(onRefresh)
                      }
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  ) : null}
                </li>
              ))
            )}
          </ul>
          <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => void askSplit()}>
            <FileMusic className="h-4 w-4" /> Split sheet
          </Button>
        </div>
      ) : page.deal ? (
        <div className="mt-3">
          <DealSummary deal={page.deal} />
        </div>
      ) : page.isOwner ? (
        <div className="mt-3">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Headphones className="h-4 w-4" /> Producer deal room
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Offer a license, share only what you choose, and keep the payment in escrow until the stems
            are approved.
          </p>
          <Button size="sm" className="mt-3 w-full" onClick={() => setDealOpen(true)}>
            Open a deal
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No deal room yet.</p>
      )}
    </div>
  );

  const askSplit = async () => {
    try {
      const result = await fnSplit({ data: { songId: song.id } });
      setSplit(result);
      setSplitOpen(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read the writer shares.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button size="sm" variant="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" /> The index
        </Button>
        {/* The page's own actions live under one hamburger (founder, 2026-12-10), so the entry opens on its words. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" aria-label="Page actions">
              <Menu className="h-4 w-4" /> Menu
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onSelect={() => setHistoryOpen(true)}>
              <History className="h-4 w-4" /> Version history
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setRemindOpen(true)}>
              <Sparkles className="h-4 w-4" /> Revisit & polish
            </DropdownMenuItem>
            {page.isOwner ? (
              <DropdownMenuItem
                onSelect={() => {
                  setSplitTab("splits");
                  setInviteOpen(true);
                }}
              >
                <Users className="h-4 w-4" /> Invite co-writer
              </DropdownMenuItem>
            ) : null}
            {/* Deals opens the same Deal Room tab at the bottom of the page (founder, 2026-12-13). */}
            <DropdownMenuItem
              onSelect={() => {
                setSplitTab("deal");
                document.getElementById("splits-deal-room")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              <Headphones className="h-4 w-4" /> Deals
            </DropdownMenuItem>
            {/* Lyrics tools folds out of this same menu (founder, 2026-12-13): blocks, typewriter, notes, scratchpad, export. */}
            <DropdownMenuSeparator />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                  <Type className="h-4 w-4" /> <span className="flex-1">Lyrics tools</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </DropdownMenuItem>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Add a block
                </DropdownMenuLabel>
                {BLOCK_TYPES.map((t) => (
                  <DropdownMenuItem key={t} disabled={!page.canEdit} onSelect={() => insertBlock(t)}>
                    <Plus className="h-3.5 w-3.5" /> {t}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setTypewriter((v) => !v)}>
                  <span className="flex-1">Typewriter</span>
                  {typewriter ? <Check className="h-3.5 w-3.5" /> : null}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setNotesOpen(true)}>
                  <StickyNote className="h-3.5 w-3.5" /> Notes ({page.comments.length})
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setScratchOpen(true)}>
                  <Sparkles className="h-3.5 w-3.5" /> Scratchpad
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void exportLyrics()}>
                  <Download className="h-3.5 w-3.5" /> Export lyrics (PDF)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* The page header (founder, 2026-12-09, restyled 2026-12-10): it wears the member's own journal — the cover's
          paper, ink and stitching, with the same ruled inner line — and it folds to its title row. The old "Page header ·
          You own this page · N collaborators" line and the day-tracker hint are gone; ownership lives with the menu. */}
      <div
        className="relative overflow-hidden rounded-2xl border-2 px-3 py-2.5"
        style={{ background: theme.paper, color: theme.ink, borderColor: theme.stitch }}
      >
        <div
          className="pointer-events-none absolute inset-1.5 rounded-xl border border-dashed opacity-50"
          style={{ borderColor: theme.stitch }}
        />
        <div className="relative flex items-center gap-2">
          {/* The compact bar and the open card each name the page once: the fold shows the key and tempo pill summary
              (founder, 2026-12-13), and the title field is only in the open card. */}
          {headerFolded ? (
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden" style={{ color: theme.ink }}>
              <p className="min-w-0 truncate text-sm font-bold">{title.trim() || "Untitled"}</p>
              <span
                className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                style={{ borderColor: theme.stitch, color: theme.ink }}
              >
                {[`${keyName} ${mode}`, bpm ? `${bpm} BPM` : "Tempo --"].join(" · ")}
              </span>
            </div>
          ) : null}
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={!page.canEdit}
            placeholder="Untitled"
            maxLength={120}
            aria-label="Song title"
            hidden={headerFolded}
            className="h-9 min-w-0 flex-1 border-0 bg-transparent px-0 text-xl font-black shadow-none placeholder:text-current placeholder:opacity-60 focus-visible:ring-0"
            style={{ color: theme.ink }}
          />
          {/* The compact bar keeps only the chevron (founder, 2026-12-13): Save and Delete live in the open card, so
              the bar stays one line of title and key. */}
          <button
            type="button"
            aria-label={headerFolded ? "Show the page details" : "Hide the page details"}
            aria-expanded={!headerFolded}
            title={headerFolded ? "Show the page details" : "Hide the page details"}
            onClick={() => setHeaderFolded(!headerFolded)}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border"
            style={{ borderColor: theme.stitch, color: theme.ink }}
          >
            {headerFolded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
        <div hidden={headerFolded}>
          {/* The fields sit in a tidy grid (founder, 2026-12-13): two even columns, two even rows, and the Save and
              Delete pills share the last row, so nothing hangs off one end. All controls are 32px tall and their text
              is left aligned, the same way in every box. */}
          <div
            className="mt-2 grid grid-cols-2 gap-1.5 text-xs"
            role="group"
            aria-label="Song details"
            style={{ color: theme.ink }}
          >
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              disabled={!page.canEdit}
              aria-label="Song type"
              className={DETAIL_FIELD}
              style={{ borderColor: theme.stitch, background: "transparent", color: theme.ink }}
            >
              {SONG_STATUSES.map((s) => (
                <option key={s.id} value={s.id} className="text-black">
                  {s.label}
                </option>
              ))}
            </select>
            <Input
              type="date"
              value={dateStamp}
              onChange={(e) => setDateStamp(e.target.value)}
              disabled={!page.canEdit}
              aria-label="Date"
              className={DETAIL_FIELD}
              style={{ borderColor: theme.stitch, color: theme.ink }}
            />
            <select
              value={keyName}
              onChange={(e) => setKeyName(normalizeRoot(e.target.value))}
              disabled={!page.canEdit}
              aria-label="Key"
              className={DETAIL_FIELD}
              style={{ borderColor: theme.stitch, background: "transparent", color: theme.ink }}
            >
              {ROOT_NOTES.map((n) => (
                <option key={n} value={n} className="text-black">
                  {n}
                </option>
              ))}
            </select>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ScaleMode)}
              disabled={!page.canEdit}
              aria-label="Scale"
              className={DETAIL_FIELD}
              style={{ borderColor: theme.stitch, background: "transparent", color: theme.ink }}
            >
              {SCALE_MODES.map((m) => (
                <option key={m} value={m} className="text-black">
                  {m}
                </option>
              ))}
            </select>
            <Input
              value={bpm}
              onChange={(e) => setBpm(e.target.value.replace(/\D/g, "").slice(0, 3))}
              placeholder="TEMPO"
              disabled={!page.canEdit}
              aria-label="Tempo"
              className={DETAIL_FIELD}
              style={{ borderColor: theme.stitch, color: theme.ink }}
            />
            {/* Save keeps its whole label in the grid's last cell (founder, 2026-12-13): 8px padding, 12px text and the
                check are enough, so "Save page" never cuts to "Save pa…"; only a very narrow phone shortens it to "Save". */}
            <div className="flex items-center gap-1.5">
              {page.canEdit ? (
                <button
                  type="button"
                  onClick={() => void save()}
                  disabled={saving}
                  aria-label="Save page"
                  className={`${PILL} h-8 min-w-0 flex-1 justify-center gap-1 whitespace-nowrap px-2 text-xs font-bold`}
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}{" "}
                  <span>Save<span className="max-[380px]:hidden"> page</span></span>
                </button>
              ) : (
                <span
                  className="h-8 min-w-0 flex-1 rounded-md border px-2 text-center text-[11px] leading-8"
                  style={{ borderColor: theme.stitch }}
                >
                  Read-only
                </span>
              )}
              {page.isOwner ? (
                <button
                  type="button"
                  aria-label="Delete this page"
                  title="Delete this page"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-md border"
                  style={{ borderColor: theme.stitch, color: theme.ink }}
                  onClick={() => {
                    if (window.confirm("Remove this page and its version history?"))
                      void fnDeleteSong({ data: { songId: song.id } }).then(onDeleted);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>
          {/* The seven day circles are gone from the card (founder, 2026-12-13). The circled day a page already kept
              is still read and saved with it, and every edit still stamps its own version. */}
        </div>
      </div>

      <div className="relative min-w-0 space-y-4">
          {/* The decals live on the lyric page itself, not in a box beside it (founder, 2026-12-07). */}
          <JournalStickerLayer
            overlay={false}
            emptyHint=""
            readOnly={!page.canEdit}
            hideBar
            drawerOpen={pageStickerDrawer}
            onDrawerOpenChange={setPageStickerDrawer}
            stickers={page.stickers.map((s) => ({
              id: s.id,
              stickerAsset: s.stickerAsset,
              posX: s.posX,
              posY: s.posY,
              rotation: s.rotation,
              scale: s.scale,
            }))}
            onSave={async (next) => {
              await fnStickerSave({
                data: {
                  id: next.id,
                  stickerAsset: next.stickerAsset,
                  targetLocation: "page",
                  songId: song.id,
                  posX: next.posX,
                  posY: next.posY,
                  rotation: next.rotation,
                  scale: next.scale,
                },
              });
              await onRefresh();
            }}
            onDelete={async (id) => {
              await fnStickerDelete({ data: { id } });
              await onRefresh();
            }}
          />
          {/* No tools button beside the heading any more: the blocks, typewriter, notes, scratchpad and export live
              under Lyrics tools in the top-right Menu (founder, 2026-12-13), so the words start at the heading. */}
      {/* QUICK BEAT & LOOP BAR (founder, 2026-12-13): the four tall cards that sat under the demo are one row here, right
          above the lyrics. Pick a CTA Beat opens the in-house catalog; the second button folds the local upload, Google
          Drive and the active piano loop into one menu. The work itself is unchanged, and the demo plays it below. */}
      {beatBar}

          <h3 className="text-lg font-bold">Lyrics</h3>

          {lyrics.blocks.map((block) => {
            const lines = syllableLines(block.text);
            const dimmed = typewriter && focusBlock !== block.id;
            return (
              <div
                key={block.id}
                className={`rounded-xl border border-border bg-card p-3 transition-opacity ${dimmed ? "opacity-40" : "opacity-100"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {block.type}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-muted-foreground">
                      {lines.reduce((n, l) => n + l.syllables, 0)} syllables
                    </span>
                    {page.canEdit && lyrics.blocks.length > 1 ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Remove this block"
                        onClick={() => removeBlock(block.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    ) : null}
                  </div>
                </div>
                <div className="mt-2 flex gap-2">
                  <Textarea
                    value={block.text}
                    onChange={(e) => setBlock(block.id, e.target.value)}
                    onFocus={() => setFocusBlock(block.id)}
                    onBlur={() => setFocusBlock(null)}
                    readOnly={!page.canEdit}
                    rows={Math.max(7, block.text.split("\n").length + 1)}
                    placeholder={`Write the ${block.type.toLowerCase()}…`}
                    className="min-h-40 flex-1 resize-y border-0 bg-transparent px-0 text-base leading-7 shadow-none focus-visible:ring-0"
                  />
                  <div className="hidden w-8 shrink-0 pt-3 text-right font-mono text-[10px] leading-7 text-muted-foreground sm:block">
                    {lines.map((line, i) => (
                      <div key={i}>{line.text.trim() ? line.syllables : ""}</div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

          {/* The sticker drawer lives under the lyrics (founder, 2026-12-10), so it never covers a line. */}
          {page.canEdit ? (
            <Button
              size="sm"
              variant="outline"
              className="w-fit"
              onClick={() => setPageStickerDrawer(true)}
            >
              <Sparkles className="h-3 w-3" /> Stickers
            </Button>
          ) : null}

      {/* AUDIO & DEMO STUDIO (founder, 2026-12-13): the voice memos and the multi-track demo live in one card under the
          lyrics, so a writer records a quick memo or a take over the beat in the same place. */}
      <section className="space-y-3">
        <JournalRecorder
          songId={song.id}
          memos={page.memos}
          canEdit={page.canEdit}
          onChanged={() => void onRefresh()}
          />

        <JournalDemo
          songId={song.id}
          songTitle={song.title}
          demo={page.demo}
          ideas={pianoIdeas}
          canEdit={page.canEdit}
          onPersist={changeDemo}
        pendingFile={demoPick}
        onPendingFileUsed={() => setDemoPick(null)}
          onPickBeat={() => setBeatStoreOpen(true)}
          onPickKeyTempo={(key, bpm) => {
            // The beat's own key and tempo fill the page header, and the writer can still change both (founder, 2026-12-09).
            if (key) setKeyName(normalizeRoot(key));
            if (bpm) setBpm(String(bpm));
          }}
          onLicenseStatus={(status) => {
            // The demo has the beat in front of it, so it writes the license onto the page, with the demo exactly as it is
            // (founder, 2026-12-09): the Journal's own copy follows on the next save, and a licensed beat is never written
            // back as a draft.
            if (page.demo.bed?.kind !== "beat" || page.demo.songLicenseStatus === status) return;
            void fnSave({
              data: {
                id: song.id,
                title,
                musicalKey: `${keyName} ${mode}`,
                bpm: bpm ? Number(bpm) : null,
                status,
                dateStamp,
                dateCircleDay: day === null ? null : String(day),
                lyrics: {
                  ...lyrics,
                  demo: {
                    ...page.demo,
                    bed: { ...page.demo.bed, licenseStatus: status },
                  },
                },
                scratchpad,
              },
            }).catch(() => toast.error("Couldn't record this beat's license on the page."));
          }}

        />
      </section>

      {/* REFERENCE PIANO (founder, 2026-12-13): it sits under the studio, and its key, tempo and loop are the studio's
          own, so no control repeats. */}
      <div className="relative z-20 -mx-1 rounded-2xl border border-border bg-background/95 p-2 shadow-lg backdrop-blur sm:sticky sm:top-0">
        <JournalPiano
          root={root}
          mode={mode}
          genre={genre}
          ideas={pianoIdeas}
          canEdit={page.canEdit}
          bpm={bpm}
          onBpmChange={setBpm}
          onRootChange={(n) => {
            setKeyName(n);
          }}
          onModeChange={setMode}
          onGenreChange={setGenre}
          onSaveIdea={(idea) => changePianoIdeas([...pianoIdeas, idea])}
          onDeleteIdea={(id) => changePianoIdeas(pianoIdeas.filter((idea) => idea.id !== id))}
        />
      </div>

      {/* SPLITS & DEAL ROOM (founder, 2026-12-13): the writers and the producer deal sit in one card at the bottom,
          with a tab for each. Invite co-writer and Deals in the Menu open the same two. */}
      {splitsDealCard}

      {pianoLoopDialog}
      <VersionHistory open={historyOpen} onOpenChange={setHistoryOpen} versions={page.versions} />
      <ReminderDialog open={remindOpen} onOpenChange={setRemindOpen} onPick={remind} />
      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onInvite={async (values) => {
          const result = await fnInvite({ data: { songId: song.id, ...values } });
          setInviteOpen(false);
          await onRefresh();
          try {
            await navigator.clipboard.writeText(result.inviteUrl);
            toast.success(
              result.emailed
                ? "Invite sent. The link is copied too."
                : "Invite created. Copy the link and send it to them.",
            );
          } catch {
            toast.success("Invite created. Copy the link from the writer list.");
          }
        }}
      />
      <NotesDialog
        open={notesOpen}
        onOpenChange={setNotesOpen}
        page={page}
        onPost={async (blockIndex, text) => {
          await fnComment({ data: { songId: song.id, blockIndex, text } });
          await onRefresh();
          toast.success("Note added.");
        }}
      />
      <ScratchpadDialog
        open={scratchOpen}
        onOpenChange={setScratchOpen}
        value={scratchpad}
        onChange={setScratchpad}
        rhymes={rhymes}
        word={rhymeWord}
        onWord={setRhymeWord}
      />
      <SplitDialog
        open={splitOpen}
        onOpenChange={setSplitOpen}
        split={split}
        onUpgrade={() => {
          setSplitOpen(false);
          onUpgrade();
        }}
      />
      <StartDealDialog
        open={dealOpen}
        onOpenChange={setDealOpen}
        songId={song.id}
        onStarted={(url) => {
          setDealOpen(false);
          void navigator.clipboard.writeText(url).catch(() => {});
          toast.success("Deal room opened. The invite link is copied.");
          void onRefresh();
        }}
      />
      </div>
    </div>
  );
}

function VersionHistory({
  open,
  onOpenChange,
  versions,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  versions: SongPage["versions"];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Version history</DialogTitle>
          <DialogDescription>
            Every lyric change is kept with its author and time. This is your AI Protection
            evidence.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {versions.length === 0 ? (
            <li className="text-sm text-muted-foreground">No versions yet.</li>
          ) : (
            versions.map((v) => (
              <li
                key={v.id}
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"
              >
                <span>{v.authorName}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(v.createdAt).toLocaleString()}
                </span>
              </li>
            ))
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

function ReminderDialog({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPick: (iso: string, label: string) => Promise<void>;
}) {
  const [custom, setCustom] = useState("");
  const preset = (days: number, label: string) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(10, 0, 0, 0);
    void onPick(d.toISOString(), label);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Revisit & polish</DialogTitle>
          <DialogDescription>
            This lands in your workspace reminders and the due strip.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => preset(2, "In 48 hours")}>
            In 48 hours
          </Button>
          <Button variant="outline" onClick={() => preset(7, "In 7 days")}>
            In 7 days
          </Button>
        </div>
        <div className="mt-3">
          <Label>Or a session date</Label>
          <Input
            type="datetime-local"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            className="mt-1"
          />
          <Button
            className="mt-2 w-full"
            disabled={!custom}
            onClick={() => custom && void onPick(new Date(custom).toISOString(), "Custom session")}
          >
            Set the reminder
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function InviteDialog({
  open,
  onOpenChange,
  onInvite,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onInvite: (v: {
    legalName: string;
    email: string;
    share: number;
    permission: "edit" | "comment_only";
  }) => Promise<void>;
}) {
  const [legalName, setLegalName] = useState("");
  const [email, setEmail] = useState("");
  const [share, setShare] = useState("50");
  const [permission, setPermission] = useState<"edit" | "comment_only">("edit");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a co-writer</DialogTitle>
          <DialogDescription>
            They get a free account, this one song, and exactly the share and permission you set.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Legal name</Label>
            <Input value={legalName} onChange={(e) => setLegalName(e.target.value)} />
          </div>
          <div>
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Label>Their share (%)</Label>
            <Input
              inputMode="numeric"
              value={share}
              onChange={(e) => setShare(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div>
            <Label>Permission</Label>
            <select
              value={permission}
              onChange={(e) => setPermission(e.target.value as "edit" | "comment_only")}
              className={field}
            >
              <option value="edit">Can edit lyrics</option>
              <option value="comment_only">View & comment only</option>
            </select>
          </div>
          <Button
            className="w-full"
            disabled={busy || !legalName.trim() || !email.trim()}
            onClick={() => {
              setBusy(true);
              void onInvite({ legalName, email, share: Number(share) || 0, permission }).finally(
                () => setBusy(false),
              );
            }}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}{" "}
            Send the invite
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function NotesDialog({
  open,
  onOpenChange,
  page,
  onPost,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  page: SongPage;
  onPost: (blockIndex: number, text: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [block, setBlock] = useState("0");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Margin notes</DialogTitle>
          <DialogDescription>
            Comments stay with the block they are about, so a co-writer knows exactly what you mean.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {page.comments.length === 0 ? (
            <li className="text-sm text-muted-foreground">No notes yet.</li>
          ) : (
            page.comments.map((c) => (
              <li key={c.id} className="rounded-lg border border-border p-2 text-sm">
                <p className="font-semibold">
                  {c.authorName}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    · block {c.blockIndex + 1}
                  </span>
                </p>
                <p className="mt-1 whitespace-pre-wrap">{c.text}</p>
              </li>
            ))
          )}
        </ul>
        <div className="mt-3 space-y-2">
          <select value={block} onChange={(e) => setBlock(e.target.value)} className={field}>
            {page.song.lyrics.blocks.map((b, i) => (
              <option key={b.id} value={i}>
                {i + 1}. {b.type}
              </option>
            ))}
          </select>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="What are you hearing here?"
          />
          <Button
            className="w-full"
            disabled={!text.trim()}
            onClick={() => void onPost(Number(block), text).then(() => setText(""))}
          >
            Post the note
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ScratchpadDialog({
  open,
  onOpenChange,
  value,
  onChange,
  rhymes,
  word,
  onWord,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  value: string;
  onChange: (v: string) => void;
  rhymes: { perfect: string[]; slant: string[] };
  word: string;
  onWord: (v: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Rhyme & concept scratchpad</DialogTitle>
          <DialogDescription>
            Punchlines, metaphors and the lines that did not make it — kept beside the song.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={9}
          placeholder="Discarded lines, images, titles…"
        />
        <div className="mt-4">
          <Label>Rhymes for a word</Label>
          <Input
            value={word}
            onChange={(e) => onWord(e.target.value)}
            placeholder="love"
            className="mt-1"
          />
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase text-muted-foreground">Perfect</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {rhymes.perfect.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="rounded-full border border-border px-2 py-0.5 text-xs"
                    onClick={() => onChange(`${value}${value ? "\n" : ""}${r}`)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-muted-foreground">Slant</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {rhymes.slant.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="rounded-full border border-border px-2 py-0.5 text-xs"
                    onClick={() => onChange(`${value}${value ? "\n" : ""}${r}`)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SplitDialog({
  open,
  onOpenChange,
  split,
  onUpgrade,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  split: {
    allowed: boolean;
    songTitle?: string;
    writers: { name: string; email: string; share: number; role: string }[];
  } | null;
  onUpgrade: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Split sheet</DialogTitle>
          <DialogDescription>
            The writers and shares on this page, ready for the signed document.
          </DialogDescription>
        </DialogHeader>
        {!split ? null : !split.allowed ? (
          <div className="space-y-3">
            <p className="text-sm">
              Split-sheet signatures are included with <b>Catalog & Collaborate</b>. Upgrade to seal
              the deal so every writer can sign.
            </p>
            <Button className="w-full" onClick={onUpgrade}>
              <Lock className="h-4 w-4" /> See the plans
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {split.songTitle}
            </p>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {split.writers.map((w) => (
                <li
                  key={`${w.email}-${w.role}`}
                  className="flex items-center justify-between gap-3 p-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">{w.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {w.email} · {w.role}
                    </p>
                  </div>
                  <span className="font-mono font-bold">{w.share}%</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              These are the shares of record. Open Split Sheets in the workspace to generate and
              send the signature request.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ deals

function DealSummary({ deal }: { deal: DealView }) {
  return (
    <div className={card}>
      <h4 className="flex items-center gap-2 font-bold">
        <Headphones className="h-4 w-4" /> Producer deal
      </h4>
      <p className="mt-1 text-sm">{deal.statusLabel}</p>
      <p className="text-xs text-muted-foreground">
        {deal.licenseLabel} · {formatCents(deal.offerCents)} · {deal.producerName}
      </p>
    </div>
  );
}

function StartDealDialog({
  open,
  onOpenChange,
  songId,
  onStarted,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  songId: string;
  onStarted: (url: string) => void;
}) {
  const fn = useServerFn(startProducerDeal);
  const [email, setEmail] = useState("");
  const [license, setLicense] = useState("non_exclusive");
  const [offer, setOffer] = useState("500");
  const [shareLyrics, setShareLyrics] = useState(true);
  const [shareMemo, setShareMemo] = useState(false);
  const [shareKeyBpm, setShareKeyBpm] = useState(true);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Open a producer deal</DialogTitle>
          <DialogDescription>
            The producer gets a private room, only what you share, and no payment until the stems
            are approved.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Producer email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>License</Label>
              <select
                value={license}
                onChange={(e) => setLicense(e.target.value)}
                className={field}
              >
                <option value="non_exclusive">Non-exclusive</option>
                <option value="limited_non_exclusive">Limited non-exclusive</option>
                <option value="exclusive">Exclusive</option>
              </select>
            </div>
            <div>
              <Label>Offer (USD)</Label>
              <Input
                inputMode="decimal"
                value={offer}
                onChange={(e) => setOffer(e.target.value.replace(/[^\d.]/g, ""))}
              />
            </div>
          </div>
          <div className="space-y-1 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shareLyrics}
                onChange={(e) => setShareLyrics(e.target.checked)}
              />{" "}
              Share the lyrics
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shareMemo}
                onChange={(e) => setShareMemo(e.target.checked)}
              />{" "}
              Share a voice memo
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shareKeyBpm}
                onChange={(e) => setShareKeyBpm(e.target.checked)}
              />{" "}
              Share key & BPM
            </label>
          </div>
          <Button
            className="w-full"
            disabled={busy || !email.trim()}
            onClick={() => {
              setBusy(true);
              void fn({
                data: {
                  songId,
                  producerEmail: email.trim(),
                  licenseType: license as "non_exclusive" | "limited_non_exclusive" | "exclusive",
                  offerCents: Math.round(Number(offer || 0) * 100),
                  shareLyrics,
                  shareMemo,
                  shareKeyBpm,
                },
              })
                .then((r) => onStarted(r.inviteUrl))
                .catch((e) =>
                  toast.error(e instanceof Error ? e.message : "Couldn't open the room."),
                )
                .finally(() => setBusy(false));
            }}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <DollarSign className="h-4 w-4" />
            )}{" "}
            Open the deal room
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Stripe's own guide to setting up a Connect account, opened from the bank-account dialog. */
export const STRIPE_CONNECT_SETUP_URL = "https://docs.stripe.com/connect/express-accounts";

function PayoutCard({ collapsible = false }: { collapsible?: boolean }) {
  return collapsible ? <PayoutBar /> : <PayoutBody collapsible={false} />;
}

function PayoutBar() {
  const fnStatus = useServerFn(getJournalPayoutStatus);
  const [summary, setSummary] = useState<PayoutSummary | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    void fnStatus()
      .then(setSummary)
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!summary) return null;
  const meta = PAYOUT_STATE[summary.state];
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-white">
          <DollarSign className="h-4 w-4 text-white/60" /> Producer Payouts
          <span className="whitespace-nowrap rounded-full border border-white/20 px-2 py-0.5 text-[10px] font-bold text-white/70">
            {meta.label}
          </span>
        </span>
        <span className="flex items-center gap-2 text-xs text-white/70">
          <span>
            Owed <b className="text-white">{formatCents(summary.pendingCents)}</b> · Paid out{" "}
            <b className="text-white">{formatCents(summary.paidCents)}</b>
          </span>
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open ? (
        <div className="space-y-2 border-t border-white/10 px-3 py-2">
          <p className="text-xs text-muted-foreground">{meta.note}</p>
          <PayoutButtons summary={summary} onSummary={setSummary} />
        </div>
      ) : null}
    </div>
  );
}

/** The two Stripe buttons, shared by the bar and the full card so the Connect call lives in one place. */
function PayoutButtons({
  summary,
  onSummary,
}: {
  summary: PayoutSummary;
  onSummary: (s: PayoutSummary) => void;
}) {
  const fnStart = useServerFn(startJournalPayoutOnboarding);
  const fnRefresh = useServerFn(refreshJournalPayoutStatus);
  const [busy, setBusy] = useState(false);
  const connect = async () => {
    setBusy(true);
    try {
      const { url } = await fnStart();
      window.location.assign(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't open the payout setup.");
      setBusy(false);
    }
  };
  const refresh = async () => {
    setBusy(true);
    try {
      onSummary(await fnRefresh());
      toast.success("Payout status checked.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't check the payout setup.");
    } finally {
      setBusy(false);
    }
  };
  const needsSetup = summary.state !== "ready";
  return (
    <div className="flex flex-wrap gap-2">
      {needsSetup ? (
        <Button size="sm" disabled={busy} onClick={() => void connect()}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <DollarSign className="h-4 w-4" />
          )}{" "}
          {summary.state === "onboarding" || summary.state === "restricted"
            ? "Finish payout setup"
            : "Connect a bank account"}
        </Button>
      ) : null}
      {summary.detailsSubmitted ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void refresh()}>
          Refresh status
        </Button>
      ) : null}
    </div>
  );
}

/**
 * The action menu behind a listing's "⋮" (founder, 2026-12-12). It slides up from the bottom on a phone and sits under
 * the row on a wider screen. It only collects taps; each one calls the handler the hub already used.
 */
function BeatHubActionMenu({
  beat,
  busy,
  onEdit,
  onTogglePublic,
  onCopyLink,
  onDelete,
  onClose,
}: {
  beat: BeatView;
  busy: boolean;
  onEdit: () => void;
  onTogglePublic: () => void;
  onCopyLink: () => void;
  onDelete: () => void;
  /** Closes the menu itself, for a tap outside or Escape. */
  onClose: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  // A tap anywhere outside the menu closes it (founder, 2026-12-12): on a desktop it sits over the next rows, and it used
  // to stay open until its own "⋮" was tapped again.
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = menuRef.current;
      const target = e.target as HTMLElement | null;
      if (!el || !target) return;
      if (el.contains(target) || target.closest('[aria-label^="Actions for"]')) return;
      onClose();
    };
    // The phone's false sheet closes on its own too.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const row = (label: ReactNode, onClick: () => void, disabled = false) => (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-white/85 hover:bg-white/[0.07] disabled:opacity-50"
    >
      {label}
    </button>
  );
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/60 sm:hidden" aria-hidden />
      <div
        ref={menuRef}
        className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border border-white/10 bg-[#111] p-2 pb-5 shadow-xl sm:static sm:z-auto sm:mb-2 sm:mt-1 sm:rounded-xl sm:pb-2">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/25 sm:hidden" />
        {row("Edit Beat & Files", onEdit)}
        {row(`Public Page · ${beat.isPublic ? "On" : "Off"}`, onTogglePublic, busy)}
        {row("Copy Direct Link", onCopyLink, !beat.shareUrl)}
        {beat.shareUrl
          ? row(
              <a href={beat.shareUrl} target="_blank" rel="noreferrer">
                Open Full Store Page
              </a>,
              () => {
                window.open(beat.shareUrl, "_blank", "noreferrer");
              },
            )
          : null}
        {row(
          "Submit for Sync",
          () => {
            window.location.assign(`/sync/submit?beat=${encodeURIComponent(beat.slug)}`);
          },
        )}
        <div className="my-1 h-px bg-white/10" />
        {row(
          confirmDelete ? "Delete Beat · tap again to confirm" : "Delete Beat",
          () => {
            if (!confirmDelete) {
              setConfirmDelete(true);
              return;
            }
            onDelete();
          },
          busy,
        )}
      </div>
    </>
  );
}

/**
 * The catalog by genre for Browse & Create (founder, 2026-12-12): the known genres in the listing's own order, then any
 * other genre after them, and a beat with no genre last.
 */
function beatsByGenre(beats: BeatView[]): [string, BeatView[]][] {
  const groups = new Map<string, BeatView[]>();
  for (const b of beats) {
    const genre = (b.genre ?? "").trim() || "Other";
    const rows = groups.get(genre) ?? [];
    rows.push(b);
    groups.set(genre, rows);
  }
  const known: string[] = BEAT_GENRES.filter((g) => groups.has(g));
  const knownSet = new Set<string>(BEAT_GENRES);
  const rest = [...groups.keys()].filter((g) => g !== "Other" && !knownSet.has(g)).sort();
  const order = [...known, ...rest, ...(groups.has("Other") ? ["Other"] : [])];
  return order.map((g) => [g, groups.get(g) ?? []]);
}

/** The producer's own name, for the shelf link: the first listing says it. */
function beatProducerName(beats: BeatView[]): string {
  return beats.find((b) => b.isMine)?.producerName ?? "";
}

function PayoutBody({ collapsible }: { collapsible: boolean }) {
  const fnStatus = useServerFn(getJournalPayoutStatus);
  const [summary, setSummary] = useState<PayoutSummary | null>(null);
  useEffect(() => {
    void fnStatus()
      .then(setSummary)
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!summary) return null;
  const meta = PAYOUT_STATE[summary.state];
  return (
    <div className={card}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold">Producer payouts</h3>
          <p className="text-sm text-muted-foreground">{meta.note}</p>
        </div>
        <span className="rounded-full border border-border px-2 py-0.5 text-xs">{meta.label}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <span>
          Owed to you: <b>{formatCents(summary.pendingCents)}</b>
        </span>
        <span className="text-muted-foreground">
          Paid out: <b>{formatCents(summary.paidCents)}</b>
        </span>
      </div>
      <div className="mt-3">
        <PayoutButtons summary={summary} onSummary={setSummary} />
      </div>
    </div>
  );
}

function DealHub({
  userId,
  onOpenSong,
}: {
  userId: string;
  onOpenSong: (id: string) => Promise<void>;
}) {
  const fn = useServerFn(listProducerDeals);
  const [deals, setDeals] = useState<DealView[]>([]);
  const [open, setOpen] = useState<DealView | null>(null);
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true);
    try {
      const rows = await fn();
      setDeals(rows);
      const requested = new URLSearchParams(window.location.search).get("deal");
      if (requested) setOpen(rows.find((d) => d.id === requested) ?? null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't load the deal rooms.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (loading)
    return (
      <div className="p-8 text-center text-muted-foreground">
        <Loader2 className="mx-auto h-5 w-5 animate-spin" />
      </div>
    );
  const isProducer = deals.some((d) => d.producerId === userId);
  return (
    <div className="space-y-4">
      {isProducer ? <PayoutCard /> : null}
      <div className={card}>
        <h3 className="font-bold">Your producer deal rooms</h3>
        <p className="text-sm text-muted-foreground">
          Offers, counters and escrow, all on the song's own page. {userId ? "" : ""}
        </p>
      </div>
      {deals.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No deal rooms yet. Open one from a song's page.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {deals.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setOpen(d)}
              className="rounded-xl border border-border bg-card p-4 text-left transition hover:border-[#FFD700]/60"
            >
              <p className="font-semibold">{d.songTitle}</p>
              <p className="text-sm text-muted-foreground">
                {d.isSongwriter ? d.producerName : d.songwriterName}
              </p>
              <p className="mt-2 text-xs">
                <span className="rounded-full border border-border px-2 py-0.5">
                  {d.statusLabel}
                </span>{" "}
                <span className="ml-1">
                  {formatCents(d.offerCents)} · {d.licenseLabel}
                </span>
              </p>
            </button>
          ))}
        </div>
      )}
      {open ? (
        <DealRoom
          deal={open}
          onClose={() => setOpen(null)}
          onChanged={async () => {
            await load();
            const refreshed = (await fn()).find((d) => d.id === open.id);
            if (refreshed) setOpen(refreshed);
          }}
          onOpenSong={onOpenSong}
        />
      ) : null}
    </div>
  );
}

function DealRoom({
  deal,
  onClose,
  onChanged,
  onOpenSong,
}: {
  deal: DealView;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onOpenSong: (id: string) => Promise<void>;
}) {
  const fn = useServerFn(sendProducerDealAction);
  const fnCheckout = useServerFn(startDealCheckout);
  const fnStem = useServerFn(createDealStemUpload);
  const fnStems = useServerFn(recordDealStems);
  const fnPayout = useServerFn(retryJournalPayout);
  const [note, setNote] = useState("");
  const [counter, setCounter] = useState("");
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const act = async (
    action: "accept" | "decline" | "note" | "approved",
    extra: { amountCents?: number; note?: string } = {},
  ) => {
    setBusy(true);
    try {
      await fn({
        data: {
          dealId: deal.id,
          action,
          note: extra.note ?? "",
          amountCents: extra.amountCents ?? null,
        },
      });
      setNote("");
      await onChanged();
      toast.success("The room is updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't move the deal.");
    } finally {
      setBusy(false);
    }
  };
  const submitStems = async () => {
    if (!files.length) return;
    setBusy(true);
    try {
      const keys: string[] = [];
      for (const file of files) {
        const target = await fnStem({
          data: { dealId: deal.id, name: file.name, size: file.size, type: file.type },
        });
        const { error } = await supabase.storage
          .from(PRODUCER_BEAT_BUCKET)
          .uploadToSignedUrl(target.path, target.token, file, { contentType: file.type });
        if (error) throw new Error("A stem didn't finish uploading. Try again.");
        keys.push(target.path);
      }
      await fnStems({ data: { dealId: deal.id, keys } });
      setFiles([]);
      await onChanged();
      toast.success("Stems delivered. The songwriter can approve the release.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't deliver the stems.");
    } finally {
      setBusy(false);
    }
  };
  const canAccept = deal.status === "pending" || deal.status === "countered";
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-border bg-card p-4 sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">{deal.songTitle}</h3>
            <p className="text-sm text-muted-foreground">
              {deal.songwriterName} × {deal.producerName}
            </p>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
        <p className="mt-2 text-sm">
          <span className="rounded-full border border-border px-2 py-0.5 text-xs">
            {deal.statusLabel}
          </span>{" "}
          <span className="ml-2 font-semibold">{formatCents(deal.offerCents)}</span> ·{" "}
          {deal.licenseLabel}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void onOpenSong(deal.songId)}>
            Open the song
          </Button>
          {deal.shareLyrics && deal.lyrics ? (
            <span className="rounded-full border border-border px-2 py-1 text-xs">
              Lyrics shared
            </span>
          ) : null}
          {deal.shareMemo && deal.memoUrl ? (
            <audio controls src={deal.memoUrl} className="h-9 max-w-full" />
          ) : null}
          {deal.shareKeyBpm && (deal.musicalKey || deal.bpm) ? (
            <span className="rounded-full border border-border px-2 py-1 text-xs">
              {deal.musicalKey} {deal.bpm ? `· ${deal.bpm} BPM` : ""}
            </span>
          ) : null}
        </div>

        {deal.lyrics ? (
          <div className="mt-3 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 text-sm">
            {deal.lyrics.blocks.map((b) => `${b.type}\n${b.text}`).join("\n\n")}
          </div>
        ) : null}

        <div className="mt-4 space-y-2">
          {deal.messages.map((m) => (
            <div key={m.id} className="rounded-lg border border-border p-2 text-sm">
              <p className="text-xs text-muted-foreground">
                {m.senderName} · {new Date(m.createdAt).toLocaleString()} ·{" "}
                {m.action.replace(/_/g, " ")}
              </p>
              {m.amountCents ? <p className="font-semibold">{formatCents(m.amountCents)}</p> : null}
              {m.note ? <p className="whitespace-pre-wrap">{m.note}</p> : null}
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-2">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="A note for the room…"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !note.trim()}
              onClick={() => void act("note")}
            >
              Send note
            </Button>
            {canAccept &&
            deal.proposedById !== (deal.isSongwriter ? deal.songwriterId : deal.producerId) ? (
              <Button size="sm" disabled={busy} onClick={() => void act("accept")}>
                Accept the offer
              </Button>
            ) : null}
            {canAccept ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void act("decline")}
              >
                Decline
              </Button>
            ) : null}
          </div>
          {canAccept ? (
            <div className="flex flex-wrap gap-2">
              <Input
                inputMode="decimal"
                value={counter}
                onChange={(e) => setCounter(e.target.value)}
                placeholder="Counter offer in USD"
                className="max-w-48"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !counter}
                onClick={() => {
                  setBusy(true);
                  void fn({
                    data: {
                      dealId: deal.id,
                      action: "counter_offer",
                      amountCents: Math.round(Number(counter) * 100),
                      licenseType: deal.licenseType as
                        "non_exclusive" | "limited_non_exclusive" | "exclusive",
                      note,
                    },
                  })
                    .then(async () => {
                      setCounter("");
                      await onChanged();
                    })
                    .catch((e) => toast.error(e instanceof Error ? e.message : "Couldn't counter."))
                    .finally(() => setBusy(false));
                }}
              >
                Counter
              </Button>
            </div>
          ) : null}
        </div>

        {deal.status === "accepted_awaiting_payment" && deal.isSongwriter ? (
          <Button
            className="mt-4 w-full"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void fnCheckout({ data: { dealId: deal.id } })
                .then((r) => {
                  window.location.assign(r.url);
                })
                .catch((e) => {
                  toast.error(e instanceof Error ? e.message : "Checkout couldn't open.");
                  setBusy(false);
                });
            }}
          >
            Fund the escrow · {formatCents(deal.offerCents)}
          </Button>
        ) : null}

        {deal.status === "escrow_funded" && deal.isProducer ? (
          <div className="mt-4 rounded-lg border border-border p-3">
            <p className="text-sm font-semibold">Deliver the stems</p>
            <p className="text-xs text-muted-foreground">
              WAVs, trackout or a ZIP. The songwriter approves them to release the escrow.
            </p>
            <Input
              type="file"
              multiple
              accept=".zip,.wav,.mp3,audio/*"
              className="mt-2"
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
            <Button
              size="sm"
              className="mt-2"
              disabled={busy || !files.length}
              onClick={() => void submitStems()}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{" "}
              Upload {files.length || ""} file{files.length === 1 ? "" : "s"}
            </Button>
          </div>
        ) : null}

        {deal.status === "stems_uploaded" && deal.isSongwriter ? (
          <Button className="mt-4 w-full" disabled={busy} onClick={() => void act("approved")}>
            <Check className="h-4 w-4" /> Approve the stems & release escrow
          </Button>
        ) : null}

        {deal.stems.length ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {deal.stems.length} stem file{deal.stems.length === 1 ? "" : "s"} delivered.
          </p>
        ) : null}

        {deal.isProducer && deal.status === "completed" ? (
          <div className="mt-4 rounded-lg border border-border p-3 text-sm">
            <p className="font-semibold">
              Your payout: {formatCents(deal.payoutCents)} · {deal.payoutStatusLabel}
            </p>
            <p className="text-xs text-muted-foreground">
              The agreed amount less the platform fee. Stripe sends it to the bank account you
              connected.
            </p>
            {deal.payoutStatus !== "paid" ? (
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void fnPayout({ data: { dealId: deal.id } })
                    .then(async (r) => {
                      await onChanged();
                      toast.success(
                        r.result === "paid"
                          ? "Payout sent to your account."
                          : r.result === "waiting"
                            ? "Earned and waiting: connect a payout account to receive it."
                            : "There is nothing to send for this deal yet.",
                      );
                    })
                    .catch((e) =>
                      toast.error(e instanceof Error ? e.message : "Couldn't send the payout."),
                    )
                    .finally(() => setBusy(false));
                }}
              >
                Send the payout again
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ beat store

/**
 * BEAT STORE, over the demo (founder, 2026-12-09): the same Beat Hub catalog as compact rows with a genre search. A
 * beat's Record button makes it the demo's reference lane; nothing here buys a license.
 */
function BeatStoreOverlay({
  onClose,
  onRecord,
}: {
  onClose: () => void;
  onRecord: (beat: StoreRowBeat) => void;
}) {
  const fn = useServerFn(listBeatStore);
  const [beats, setBeats] = useState<BeatView[]>([]);
  useEffect(() => {
    void fn()
      // Beats alone (founder, 2026-12-12): merch and packs are not the beat store's business.
      .then((data) =>
        setBeats(data.beats.filter((b) => b.isPublished && (b.itemType ?? "beat") === "beat")),
      )
      .catch(() => toast.error("Couldn't load the beat store."));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="BEAT STORE">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-white/10 bg-[#0B0B0B] p-4 text-white sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-black uppercase tracking-[0.2em] text-white">Beat Store</h3>
          <button type="button" onClick={onClose} className="rounded-lg border border-white/15 px-2 py-1 text-xs text-white/70">
            Close
          </button>
        </div>
        <BeatStoreSurface
          beats={beats.map(beatRowOf)}
          title="BEAT STORE"
          subtitle="Record a beat as the reference lane, then sing over it."
          signedIn
          onRecord={onRecord}
          emptyNote="No beats are listed yet."
        />
      </div>
    </div>
  );
}

/** A Beat Hub listing as the compact row reads it: the four tiers, the files, and the store it sits on. */
function beatRowOf(b: BeatView): StoreRowBeat {
  return {
    id: b.id,
    slug: b.slug,
    title: b.title,
    producerName: b.producerName,
    itemType: b.itemType ?? "beat",
    musicalKey: b.musicalKey,
    bpm: b.bpm,
    genre: b.genre,
    coverUrl: b.coverUrl,
    nonExclusiveCents: b.nonExclusiveCents,
    trackoutCents: b.trackoutCents,
    exclusiveCents: b.exclusiveCents,
    previewUrl: b.previewUrl,
    requireBuyerProIpi: b.requireBuyerProIpi,
    availableFiles: { mp3: b.hasMp3, wav: b.hasWav, trackout: b.hasTrackout },
    producerId: b.producerId,
    storeOwnerType: b.storeOwnerType,
    ownerSlug: b.ownerSlug || producerSlug(b.producerName),
  };
}

/**
 * The bed a store beat makes on a page, built in one place so the Record link, the picker and the demo always write the
 * same fields (founder, 2026-12-09).
 */
function bedOfBeat(beat: StoreRowBeat): DemoBed {
  return {
    kind: "beat",
    label: beat.title || "Beat",
    key: "",
    beatId: beat.id,
    ...(beat.producerId ? { producerId: beat.producerId } : {}),
    storeOwnerType: beat.storeOwnerType ?? "independent",
    bpm: beat.bpm ?? null,
    musicalKey: beat.musicalKey,
    ...(beat.previewUrl ? { previewUrl: beat.previewUrl } : {}),
    licenseStatus: "unlicensed_draft",
  };
}

const journalRecordable = (b: StoreRowBeat) => !b.isExclusiveSold;

/**
 * The Beat Hub header's name and picture, in the workspace header's own style (founder, 2026-12-09): the artist's stage
 * name, with the profile avatar beside it, so the tab always says whose store this is.
 */
function ArtistTitle({ name, avatar }: { name: string; avatar?: string }) {
  return (
    <p className="mx-auto flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2 text-center text-2xl font-extrabold leading-none tracking-tight sm:text-3xl md:text-4xl">
      <ArtistAvatar src={avatar} className="h-[1.3em] w-[1.3em] shrink-0" />
      <span className="min-w-0 break-words">{name || "Your Studio"}</span>
    </p>
  );
}

function BeatHub({
  userId,
  focusBeatId,
  beatMode,
  setBeatMode,
  listAsked,
  onListAsked,
}: {
  userId: string;
  focusBeatId?: string | null;
  beatMode: HubMode;
  setBeatMode: (mode: HubMode) => void;
  /** "+ List a Beat" from the header tab's menu: the same gate the page's own button used to open. */
  listAsked: boolean;
  onListAsked: () => void;
}) {
  const fn = useServerFn(listBeatStore);
  const fnDelete = useServerFn(deleteProducerBeat);
  const fnPublic = useServerFn(setProducerBeatPublic);
  const [beats, setBeats] = useState<BeatView[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [buy, setBuy] = useState<BeatView | null>(null);
  const [listing, setListing] = useState(false);
  // Artist or producer (founder, 2026-12-12): the hub opens as the artist's catalog, and the producer's own shelf is a tap
  // away. The mode lives in the Studio, because the Studio menu offers both shelves.
  const mode = beatMode;
  const setMode = setBeatMode;
  // The one beat whose "⋮" menu is open.
  const [menuBeatId, setMenuBeatId] = useState<string | null>(null);
  // Editing an existing listing reuses the same form, prefilled (founder, 2026-12-07).
  const [editing, setEditing] = useState<BeatView | null>(null);
  // Offers buyers made on the producer's beats (founder, 2026-12-07): the producer answers them here, and an accepted
  // one sends the buyer to the ordinary checkout at the amount they named.
  const fnOffers = useServerFn(listMyBeatOffers);
  const fnAcceptOffer = useServerFn(acceptBeatLicenseOffer);
  const fnDeclineOffer = useServerFn(declineBeatLicenseOffer);
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [offerBusy, setOfferBusy] = useState<string | null>(null);
  // Listing a beat needs a Beat Store access pass (founder, 2026-12-08). A free account can still browse and buy, so the
  // gate sits on "List a beat" alone and offers the three passes instead of a plan wall.
  const fnAccess = useServerFn(beatStoreAccess);
  const [hasPass, setHasPass] = useState(false);
  const [passOpen, setPassOpen] = useState(false);
  // One sticky player for the whole hub (founder, 2026-12-09): the rows only ask it to play.
  const hubPlayer = useStorePlayer();
  const load = async () => {
    const data = await fn();
    // Beat Hub is beats alone (founder, 2026-12-12): merch and packs never reach Beat Hub.
    setBeats(data.beats.filter((b) => (b.itemType ?? "beat") === "beat"));
    setOrders(data.orders);
    setOffers(await fnOffers());
    try {
      setHasPass((await fnAccess()).hasPass);
    } catch {
      setHasPass(false);
    }
  };
  useEffect(() => {
    void load().catch((e) =>
      toast.error(e instanceof Error ? e.message : "Couldn't load the store."),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // "+ List a Beat" (founder, 2026-12-12): the pass check runs once the store is read, so a member with a pass gets the
  // form and one without gets the passes, exactly as the page's own button did.
  useEffect(() => {
    if (!listAsked) return;
    onListAsked();
    if (hasPass) setListing(true);
    else setPassOpen(true);
  }, [listAsked]); // eslint-disable-line react-hooks/exhaustive-deps

  // Coming back from a pass checkout (founder, 2026-12-09): the payment webhook can land a moment after the redirect, so
  // the page says what happened, clears its own parameter, and re-reads the pass until it shows. Without this the buyer
  // read a bare journal and the "pass needed" dialog they had just paid past.
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("beatPass");
    if (result !== "success" && result !== "cancelled") return;
    url.searchParams.delete("beatPass");
    window.history.replaceState({}, "", url.toString());
    if (result === "cancelled") {
      toast("Pass checkout cancelled. Nothing was charged.");
      return;
    }
    toast.success("Pass paid. Your beat shelf is open.");
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      void fnAccess()
        .then((r) => {
          if (!r.hasPass) return;
          setHasPass(true);
          window.clearInterval(timer);
        })
        .catch(() => undefined);
      if (tries >= 6) window.clearInterval(timer);
    }, 2000);
    return () => window.clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Landing from a beat's own page: find that card, open its license sheet (never on your own listing) and bring it
  // into view, so the tap the visitor just made does not drop them at the top of a store they have never seen.
  const jumpedTo = useRef(false);
  useEffect(() => {
    if (!focusBeatId || !beats.length) return;
    const hit = beats.find((b) => b.id === focusBeatId);
    if (!hit) return;
    if (!jumpedTo.current) {
      jumpedTo.current = true;
      if (!hit.isMine) setBuy(hit);
    }
    // Cover art and the header settle after the first paint and can push the card back out of view, so the jump is
    // taken twice: once as the list lands and once after the layout has stopped moving.
    const jump = () =>
      document
        .getElementById(`beat-${hit.id}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    const timers = [120, 700].map((ms) => window.setTimeout(jump, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [beats, focusBeatId]);

  /** One tap publishes a beat to its own page; the link is the same one it always has. */
  const togglePublic = async (beat: BeatView) => {
    setBusyId(beat.id);
    try {
      await fnPublic({ data: { id: beat.id, isPublic: !beat.isPublic } });
      await load();
      toast.success(beat.isPublic ? "That beat's public page is off." : "Its own page is live.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change that.");
    } finally {
      setBusyId(null);
    }
  };

  /**
   * Accepting charges the buyer's saved card; the producer stays on this page either way (founder, 2026-12-07). A card
   * that could not be charged hands the buyer a checkout link by email — it is never the producer's link to open.
   */
  const acceptOffer = async (id: string) => {
    setOfferBusy(id);
    try {
      const result = await fnAcceptOffer({ data: { id } });
      toast.success(
        result.status === "paid"
          ? "Offer accepted and paid. The buyer has the licence and a receipt."
          : "Offer accepted. The buyer has been emailed a secure payment link.",
      );
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't accept that offer.");
    } finally {
      setOfferBusy(null);
    }
  };

  const declineOffer = async (id: string) => {
    setOfferBusy(id);
    try {
      await fnDeclineOffer({ data: { id } });
      await load();
      toast.success("Offer declined.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't decline that offer.");
    } finally {
      setOfferBusy(null);
    }
  };

  /** CTA Roster Beats: the rows the label's signed producers listed (founder, 2026-12-12), beats only. */
  /** Label Store: the rows the label's signed producers listed (founder, 2026-12-12), beats only. */
  const rosterBeats = useMemo(() => beats.filter((b) => b.storeOwnerType === "cta_label"), [beats]);
  /** The same rows in the shelf's own shape, so the player's Next and Previous walk this shelf alone. */
  const rosterRows = useMemo(() => rosterBeats.map(beatRowOf), [rosterBeats]);
  const copyShareLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied.");
    } catch {
      toast.error(`Copy this link: ${url}`);
    }
  };
  return (
    <div className="space-y-4">
      {/* No shelf pills and no title row (founder, 2026-12-12): the header tab's CTA Studio menu picks the room, the
          shelf and "+ List a Beat", so the store opens on its beats alone. */}
      {offers.length && mode !== "browse" ? (
        <div className={card}>
          <h4 className="flex items-center gap-2 font-bold">
            <Mail className="h-4 w-4" /> Offers on your beats
          </h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Accepting sends the buyer to checkout at the amount they offered. Nothing is charged
            until they pay.
          </p>
          <ul className="mt-2 divide-y divide-border text-sm">
            {[...offers]
              .sort(
                (a, b) =>
                  Number(b.status === "pending") - Number(a.status === "pending") ||
                  b.created_at.localeCompare(a.created_at),
              )
              .map((o) => (
                <li key={o.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {o.beatTitle} · {o.license_tier.replace(/_/g, " ")} ·{" "}
                      {formatCents(o.amount_cents)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {o.buyer_legal_name} · {new Date(o.created_at).toLocaleDateString()} ·{" "}
                      {offerStatusLabel(o.status as BeatOfferStatus)}
                    </p>
                    {o.message ? (
                      <p className="mt-1 text-xs italic text-muted-foreground">“{o.message}”</p>
                    ) : null}
                  </div>
                  {o.status === "pending" ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={offerBusy === o.id}
                        onClick={() => void acceptOffer(o.id)}
                      >
                        {offerBusy === o.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Check className="h-3 w-3" />
                        )}{" "}
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={offerBusy === o.id}
                        onClick={() => void declineOffer(o.id)}
                      >
                        Decline
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
          </ul>
        </div>
      ) : null}
      {mode === "roster" ? (
        // CTA Roster Beats, the landing view of Pick a Beat (founder, 2026-12-12): the label's signed producers only.
        <p className="text-sm leading-relaxed text-muted-foreground">
          Get beats directly from Came Through Audio&rsquo;s signed producers.
        </p>
      ) : mode === "browse" ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Grouped by genre. CTA Roster Beats come first.
        </p>
      ) : (
        // The producer's shelf header (founder, 2026-12-12): the store link to copy, then the payouts bar.
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
          <span className="min-w-0 break-all text-sm text-white/70">
            camethroughaudio.com{producerStorePath(producerSlug(beatProducerName(beats)))}
          </span>
          <button
            type="button"
            className={PILL}
            onClick={() =>
              void copyShareLink(`https://camethroughaudio.com${producerStorePath(producerSlug(beatProducerName(beats)))}`)
            }
          >
            <Link2 className="h-4 w-4" /> Copy Store Link
          </button>
        </div>
      )}
      {mode === "mine" ?
        beats.some((b) => b.isMine) ? (
          <PayoutCard collapsible />
        ) : null
      : null}
      {mode === "mine" && beats.filter((b) => b.isMine).length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          You have not listed a beat yet. Open the header&rsquo;s CTA Studio menu and tap “+ List a Beat”
          to start.
        </p>
      ) : null}
      {mode === "roster" && rosterBeats.length === 0 ? null : mode === "browse" && beats.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No beats listed yet.
        </p>
      ) : null}
      {mode === "roster" ? (
        // CTA Roster Beats (founder, 2026-12-12): the label's signed producers' beats alone. One License button on every
        // row, and the same Record link the store uses, so a buyer can go straight into the Studio's demo.
        rosterBeats.length ? (
          <ul className="space-y-2">
            {rosterBeats.map((b) => (
              <li key={b.id} id={`beat-${b.id}`}>
                <ul>
                  <BeatRow
                    beat={beatRowOf(b)}
                    beats={rosterRows}
                    index={rosterRows.findIndex((r) => r.id === b.id)}
                    player={hubPlayer}
                    onLicense={() => setBuy(b)}
                    onRecord={() => {
                      window.location.assign(
                        `/workspace?tab=journal&record_beat=${encodeURIComponent(b.slug)}`,
                      );
                    }}
                  />
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            The roster&rsquo;s first beats are on their way.
          </p>
        )
      ) : mode === "browse" ? (
        // Browse & Create (founder, 2026-12-12): the whole catalog by genre, and one License button on every row,
        // including the producer's own beats, so a producer records on their own beat as an artist.
        <div className="space-y-3">
          {beatsByGenre(rosterFirst(beats)).map(([genre, rows]) => (
            <div key={genre} className="space-y-2">
              <h4 className="text-sm font-bold text-white/80">{genre}</h4>
              <ul className="space-y-2">
                {rows.map((b) => (
                  <li key={b.id} id={`beat-${b.id}`}>
                    <ul>
                      <BeatRow
                        beat={beatRowOf(b)}
                        beats={beats.map(beatRowOf)}
                        index={beats.indexOf(b)}
                        player={hubPlayer}
                        onLicense={() => setBuy(b)}
                        onRecord={() => {
                          window.location.assign(
                            `/workspace?tab=journal&record_beat=${encodeURIComponent(b.slug)}`,
                          );
                        }}
                      />
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        // My Beat Store: the producer's own listings, each with its "⋮" menu.
        <div className="space-y-2">
          <ul className="space-y-2">
            {beats.filter((b) => b.isMine).map((b) => (
              <li key={b.id} id={`beat-${b.id}`}>
                <ul>
                  <BeatRow
                    beat={beatRowOf(b)}
                    beats={beats.map(beatRowOf)}
                    index={beats.indexOf(b)}
                    player={hubPlayer}
                    onMore={() => setMenuBeatId((v) => (v === b.id ? null : b.id))}
                    menuOpen={menuBeatId === b.id}
                    menu={
                      <BeatHubActionMenu
                        beat={b}
                        busy={busyId === b.id}
                        onEdit={() => {
                          setMenuBeatId(null);
                          setEditing(b);
                        }}
                        onTogglePublic={() => {
                          setMenuBeatId(null);
                          void togglePublic(b);
                        }}
                        onCopyLink={() => {
                          setMenuBeatId(null);
                          void copyShareLink(b.shareUrl);
                        }}
                        onDelete={() => {
                          setMenuBeatId(null);
                          void fnDelete({ data: { id: b.id } }).then(load);
                        }}
                        onClose={() => setMenuBeatId(null)}
                      />
                    }
                  />
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
      {orders.length ? (
        <div className={card}>
          <h4 className="font-bold">Your orders</h4>
          <ul className="mt-2 divide-y divide-border text-sm">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {o.beatTitle} · {o.tier.replace(/_/g, " ")}
                </span>
                <span className="text-xs text-muted-foreground">
                  {o.paidAt
                    ? `Paid ${new Date(o.paidAt).toLocaleDateString()}`
                    : "Awaiting payment"}{" "}
                  · {formatCents(o.amountCents)}
                  {!o.buyerIsMe && o.paidAt
                    ? ` · ${o.payoutStatus === "paid" ? "paid out" : "payout pending"}`
                    : ""}
                </span>
                {o.buyerIsMe && o.paidAt ? <BeatDownloadsButton orderId={o.id} /> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {/* The bar for the rows above (founder, 2026-12-09): it draws itself only once a row plays. */}
      {hubPlayer.bars}
      {buy ? <BuyBeatDialog beat={buy} onClose={() => setBuy(null)} /> : null}
      {listing ? (
        <ListBeatDialog
          onClose={() => setListing(false)}
          onListed={async () => {
            setListing(false);
            await load();
          }}
        />
      ) : null}
      {editing ? (
        <ListBeatDialog
          beat={editing}
          onClose={() => setEditing(null)}
          onListed={async () => {
            setEditing(null);
            await load();
          }}
        />
      ) : null}
      {passOpen ? (
        <BeatStorePassDialog
          onClose={() => setPassOpen(false)}
          onBought={async () => {
            setPassOpen(false);
            await load();
          }}
        />
      ) : null}
      {userId ? null : null}
    </div>
  );
}

/**
 * The Beat Store pass picker (founder, 2026-12-08). A free member who taps "List a beat" needs one of the three passes
 * first; the amount, the interval and the buyer are all decided on the server from the Stripe lookup key.
 */
function BeatStorePassDialog({
  onClose,
  onBought,
}: {
  onClose: () => void;
  onBought: () => Promise<void>;
}) {
  const fn = useServerFn(startBeatStoreCheckout);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async (lookupKey: string) => {
    setError(null);
    setBusy(lookupKey);
    try {
      const { url } = await fn({ data: { lookupKey } });
      window.location.assign(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open that checkout.");
      setBusy(null);
      await onBought().catch(() => undefined);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Get a Beat Store pass</DialogTitle>
          <DialogDescription>
            Your account is free. A Came Through Audio Beat Store pass lets you list beats for sale in
            your own storefront. Buyers pay you directly, and Came Through Audio takes no cut of your
            beat sales.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {BEAT_STORE_PASSES.map((pass) => (
            <button
              key={pass.lookupKey}
              type="button"
              disabled={!!busy}
              onClick={() => void start(pass.lookupKey)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-border px-3 py-3 text-left transition hover:border-primary"
            >
              <span>
                <span className="block font-semibold">{pass.label}</span>
                <span className="block text-xs text-muted-foreground">{pass.cadence}</span>
              </span>
              <span className="flex items-center gap-2 font-black text-primary">
                {busy === pass.lookupKey ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {pass.price}
              </span>
            </button>
          ))}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <p className="pt-1 text-[11px] text-muted-foreground">
            The pass is for listing beats. Buying a beat needs no pass.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A paid order's files, as short-lived links the server signs only for its buyer (founder, 2026-12-07). Nothing is
 * fetched until the buyer asks, so opening the journal never signs a dozen storage URLs.
 */
function BeatDownloadsButton({ orderId }: { orderId: string }) {
  const fn = useServerFn(getBeatDownloads);
  const [files, setFiles] = useState<
    { kind: string; label: string; detail: string; url: string }[] | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void fn({ data: { orderId } })
            .then((r) => {
              setFiles(r.files);
              setNote(
                r.files.length
                  ? null
                  : "The producer hasn't uploaded the files for this licence yet.",
              );
            })
            .catch((e) =>
              toast.error(e instanceof Error ? e.message : "Couldn't load the downloads."),
            )
            .finally(() => setBusy(false));
        }}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Download
      </Button>
      {files?.map((f) => (
        <a
          key={f.kind}
          href={f.url}
          target="_blank"
          rel="noreferrer"
          title={f.detail}
          className="text-xs font-semibold text-primary underline decoration-primary/40 underline-offset-2"
        >
          {f.label}
        </a>
      ))}
      {note ? <span className="text-[11px] text-muted-foreground">{note}</span> : null}
    </span>
  );
}

function BuyBeatDialog({ beat, onClose }: { beat: BeatView; onClose: () => void }) {
  const fn = useServerFn(buyProducerBeat);
  const [tier, setTier] = useState<BeatTier>("non_exclusive");
  const [legalName, setLegalName] = useState("");
  const [pro, setPro] = useState("");
  const [ipi, setIpi] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>License “{beat.title}”</DialogTitle>
          {beat.producerName ? (
            <p className="text-xs text-muted-foreground">
              <span className="opacity-70">Prod. by</span> <span className="font-semibold">{beat.producerName}</span>
            </p>
          ) : null}
          <DialogDescription>
            {beat.requireBuyerProIpi
              ? "This producer requires your PRO and IPI before the license is issued."
              : "The license is issued in your legal name."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>License</Label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as BeatTier)}
              className={field}
            >
              <option value="non_exclusive">
                Non-Exclusive · {formatCents(beat.nonExclusiveCents)}
              </option>
              <option value="limited_exclusive">
                Limited Exclusive · {formatCents(beat.trackoutCents)}
              </option>
              <option value="exclusive">Exclusive · {formatCents(beat.exclusiveCents)}</option>
            </select>
          </div>
          <div>
            <Label>Legal name</Label>
            <Input value={legalName} onChange={(e) => setLegalName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>PRO</Label>
              <Input value={pro} onChange={(e) => setPro(e.target.value)} placeholder="BMI" />
            </div>
            <div>
              <Label>IPI</Label>
              <Input value={ipi} onChange={(e) => setIpi(e.target.value)} />
            </div>
          </div>
          <Button
            className="w-full"
            disabled={busy || !legalName.trim()}
            onClick={() => {
              setBusy(true);
              void fn({ data: { beatId: beat.id, tier, legalName, pro, ipi } })
                .then((r) => window.location.assign(r.url))
                .catch((e) => {
                  toast.error(e instanceof Error ? e.message : "Checkout couldn't open.");
                  setBusy(false);
                });
            }}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <DollarSign className="h-4 w-4" />
            )}{" "}
            Continue to checkout ·{" "}
            {formatCents(
              beatPrice(
                {
                  non_exclusive_price_cents: beat.nonExclusiveCents,
                  trackout_price_cents: beat.trackoutCents,
                  exclusive_price_cents: beat.exclusiveCents,
                },
                tier,
              ),
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const dollars = (cents: number | undefined) => ((cents ?? 0) / 100).toFixed(2);

function ListBeatDialog({
  beat,
  onClose,
  onListed,
}: {
  /** The listing being edited; absent for a new beat. */
  beat?: BeatView;
  onClose: () => void;
  onListed: () => Promise<void>;
}) {
  const editing = !!beat;
  // "C minor" and "" both land on a key the dropdown can show.
  const storedKey = (beat?.musicalKey ?? "C").trim().split(/\s+/)[0] ?? "C";
  const fnUpload = useServerFn(createBeatPreviewUpload);
  const fnSave = useServerFn(saveProducerBeat);
  const [title, setTitle] = useState(beat?.title ?? "");
  const [key, setKey] = useState<string>(
    BEAT_KEYS.includes(storedKey as (typeof BEAT_KEYS)[number]) ? storedKey : "C",
  );
  const [bpm, setBpm] = useState(beat?.bpm ? String(beat.bpm) : "");
  const [genre, setGenre] = useState(beat?.genre ?? "");
  const [lease, setLease] = useState<string>(
    beat ? dollars(beat.nonExclusiveCents) : BEAT_PRICE_DEFAULTS.lease,
  );
  // $99 is the founder's trackout default for a producer who uploads trackouts (2026-12-07); it is the Limited Exclusive
  // price now. Limited Non-Exclusive starts unsold at $0.
  const [trackout, setTrackout] = useState<string>(beat ? dollars(beat.trackoutCents) : "99.99");
  const [limitedNonExclusive, setLimitedNonExclusive] = useState<string>("0");
  const [exclusive, setExclusive] = useState<string>(
    beat ? dollars(beat.exclusiveCents) : BEAT_PRICE_DEFAULTS.exclusive,
  );
  const [tagged, setTagged] = useState(beat?.taggedPreview ?? true);
  const [requiresIpi, setRequiresIpi] = useState(beat?.requireBuyerProIpi ?? true);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  // A producer can sell a master already in My Catalog instead of uploading a second copy by hand.
  const [source, setSource] = useState<"upload" | "catalog">("upload");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  // A sticker picked as the cover instead of an upload, or "" for none (founder, 2026-12-09).
  const [coverSticker, setCoverSticker] = useState(() => stickerCoverOf(beat?.coverUrl) ?? "");
  // An edit that opened with a cover and had it cleared: saving removes it. Left alone, the cover stays.
  const [coverHad, setCoverHad] = useState(!!beat?.coverUrl);
  const coverCleared = coverHad && !coverFile && !coverSticker;
  const clearCover = () => {
    setCoverHad(false);
    setCoverSticker("");
    setCoverFile(null);
  };
  const [isPublic, setIsPublic] = useState(beat?.isPublic ?? true);
  const fnCover = useServerFn(createBeatCoverUpload);
  const fnFileUpload = useServerFn(createBeatFileUpload);
  const fnFileSave = useServerFn(saveBeatFileKey);
  // The files a licence delivers. They go up after the listing itself exists, because the upload path is the beat's.
  const [masterMp3, setMasterMp3] = useState<File | null>(null);
  const [masterWav, setMasterWav] = useState<File | null>(null);
  const [trackoutZip, setTrackoutZip] = useState<File | null>(null);
  const [catalogId, setCatalogId] = useState("");
  const [masters, setMasters] = useState<CatalogTrack[]>([]);
  const [loadingMasters, setLoadingMasters] = useState(true);

  useEffect(() => {
    let alive = true;
    void listTracks()
      .then((rows) => {
        if (alive) setMasters(rows.filter((t) => !!t.metadata.audioPath));
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingMasters(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const fromCatalog = masters.find((t) => t.id === catalogId);
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit this beat" : "List a beat"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Change the words, the prices or the page. The preview audio stays as it is."
              : "Preview audio stays private; buyers hear a signed stream, never a download."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <Label>Key</Label>
              {/* The twelve written keys, not a free-typed spelling (founder, 2026-12-07). */}
              <select
                aria-label="Key"
                className={field}
                value={key}
                onChange={(e) => setKey(e.target.value)}
              >
                {BEAT_KEYS.map((note) => (
                  <option key={note} value={note}>
                    {note}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>BPM</Label>
              <Input
                inputMode="numeric"
                value={bpm}
                onChange={(e) => setBpm(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div>
              <Label>Genre</Label>
              {/* A suggestion list under a text input: pick one, or type a genre the list does not name. */}
              <Input
                aria-label="Genre"
                list="beat-genres"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Hip Hop"
              />
              <datalist id="beat-genres">
                {BEAT_GENRES.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
          </div>
          {/* The four tiers (founder, 2026-12-09). $0 means the tier is not sold on this beat. One column on every
              screen (founder, 2026-12-09, second pass): a two-column grid let the longer tier names wrap to two lines and
              the "$" fell under its label, so the four inputs did not line up on a phone. One list keeps every label on
              one line and every box the same width. */}
          <div className="grid grid-cols-1 gap-2">
            {(
              [
                { key: "lease", label: "Non-Exclusive $", value: lease, set: setLease },
                {
                  key: "limited-non",
                  label: "Limited Non-Exclusive $",
                  value: limitedNonExclusive,
                  set: setLimitedNonExclusive,
                },
                { key: "limited-ex", label: "Limited Exclusive $", value: trackout, set: setTrackout },
                { key: "exclusive", label: "Exclusive $", value: exclusive, set: setExclusive },
              ] as const
            ).map((tier) => (
              <div key={tier.key}>
                <Label htmlFor={`beat-tier-${tier.key}`} className="whitespace-nowrap">
                  {tier.label}
                </Label>
                <Input
                  id={`beat-tier-${tier.key}`}
                  inputMode="decimal"
                  value={tier.value}
                  onChange={(e) => tier.set(e.target.value)}
                />
              </div>
            ))}
          </div>
          {!editing ? (
            <div className="space-y-2 rounded-lg border border-border p-2.5">
              {/* One column, like the prices above: `sm:` would split them again inside a narrow dialog. */}
              <div className="grid grid-cols-1 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={source === "upload" ? "default" : "outline"}
                  aria-pressed={source === "upload"}
                  className="w-full"
                  onClick={() => setSource("upload")}
                >
                  Upload a file
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={source === "catalog" ? "default" : "outline"}
                  className="w-full"
                  aria-pressed={source === "catalog"}
                  disabled={loadingMasters || masters.length === 0}
                  onClick={() => setSource("catalog")}
                >
                  Use a catalog instrumental
                </Button>
              </div>
              {source === "upload" ? (
                <Input
                  type="file"
                  accept={BEAT_FILE_ACCEPT}
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              ) : masters.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  No song in My Catalog has a master file yet. Add one under Embed Metadata, then
                  list it here.
                </p>
              ) : (
                <>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label="Catalog instrumental"
                    value={catalogId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setCatalogId(id);
                      const track = masters.find((t) => t.id === id);
                      if (track && !title.trim()) setTitle(track.title);
                    }}
                  >
                    <option value="">Pick an instrumental from My Catalog</option>
                    {masters.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title || "Untitled"}
                        {t.metadata.instrumental ? " · instrumental" : ""}
                        {t.artist ? ` · ${t.artist}` : ""}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-muted-foreground">
                    Its master is copied into your beat store preview. The catalog entry is
                    untouched.
                  </p>
                </>
              )}
            </div>
          ) : (
            <p className="rounded-lg border border-border p-2.5 text-[11px] text-muted-foreground">
              The preview audio stays as it is. Only a new cover, picked below, is uploaded.
            </p>
          )}
          <div className="space-y-2 rounded-lg border border-border p-2.5">
            <Label>What a licence delivers</Label>
            <p className="text-[11px] text-muted-foreground">
              Non-Exclusive delivers the MP3. Limited Non-Exclusive delivers the WAV alone. Limited
              Exclusive and Exclusive deliver the WAV and the trackout ZIP. Every file keeps one
              producer tag. Buyers get them from their paid order, never before.
            </p>
            {(
              [
                {
                  key: "mp3",
                  label: "Master MP3",
                  file: masterMp3,
                  set: setMasterMp3,
                  accept: "audio/mpeg,.mp3",
                  has: beat?.hasMp3,
                  drive: "audio/mpeg",
                },
                {
                  key: "wav",
                  label: "Master WAV",
                  file: masterWav,
                  set: setMasterWav,
                  accept: "audio/wav,audio/x-wav,.wav",
                  has: beat?.hasWav,
                  drive: "audio/wav,audio/x-wav",
                },
                {
                  key: "trackout",
                  label: "Trackouts (ZIP)",
                  file: trackoutZip,
                  set: setTrackoutZip,
                  accept: "application/zip,.zip",
                  has: beat?.hasTrackout,
                  drive: "application/zip,application/x-zip-compressed",
                },
              ] as const
            ).map((row) => (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold">{row.label}</span>
                  <span className="text-muted-foreground">
                    {row.has ? "Uploaded" : "Not uploaded yet"}
                  </span>
                </div>
                <Input
                  type="file"
                  aria-label={row.label}
                  accept={row.accept}
                  onChange={(e) => row.set(e.target.files?.[0] ?? null)}
                />
                {/* The master or the trackout ZIP usually sits in Drive already (founder, 2026-12-09). */}
                <DrivePickButton
                  size="sm"
                  label={`${row.label} from Google Drive`}
                  mimes={row.drive}
                  onFiles={(picked) => {
                    const picked0 = picked[0];
                    if (picked0) row.set(picked0);
                  }}
                />
              </div>
            ))}
            <p className="text-[11px] text-muted-foreground">
              MP3 or WAV up to 200 MB, the trackout ZIP up to 500 MB. Leave one empty to keep the
              file already on the beat.
            </p>
          </div>
          <BeatCoverPicker
            file={coverFile}
            sticker={coverSticker}
            onFile={(f) => {
              setCoverFile(f);
              setCoverHad(!!f);
            }}
            onSticker={(art) => {
              setCoverSticker(art);
              setCoverHad(!!art);
            }}
            onClear={editing ? clearCover : undefined}
          />
          {editing && coverHad && (
            <p className="text-[11px] text-muted-foreground">
              Leave it as it is to keep the current cover.
            </p>
          )}
          <div className="space-y-1 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
              />{" "}
              Give this beat its own public page
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={tagged}
                onChange={(e) => setTagged(e.target.checked)}
              />{" "}
              Preview is tagged
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={requiresIpi}
                onChange={(e) => setRequiresIpi(e.target.checked)}
              />{" "}
              Require buyer PRO & IPI
            </label>
          </div>
          <Button
            className="w-full"
            disabled={
              busy || !title.trim() || (!editing && (source === "upload" ? !file : !fromCatalog))
            }
            onClick={() => {
              setBusy(true);
              void (async () => {
                // An edit keeps the stored preview: the server leaves preview_r2_key alone when it is empty.
                let previewKey = "";
                if (!editing) {
                  let audio: Blob;
                  let name: string;
                  let type: string;
                  if (source === "catalog") {
                    if (!fromCatalog?.metadata.audioPath)
                      throw new Error("Pick an instrumental from My Catalog.");
                    const { data, error: readError } = await supabase.storage
                      .from(CATALOG_BUCKET)
                      .download(fromCatalog.metadata.audioPath);
                    if (readError || !data)
                      throw new Error("That master couldn't be read. Try again in a moment.");
                    const ext = fromCatalog.metadata.audioPath.split(".").pop() || "mp3";
                    audio = data;
                    name = `${fromCatalog.title || "beat"}.${ext}`;
                    type = data.type || (ext === "wav" ? "audio/wav" : "audio/mpeg");
                  } else {
                    if (!file) return;
                    audio = file;
                    name = file.name;
                    type = file.type || "audio/mpeg";
                  }
                  const target = await fnUpload({
                    data: { name, size: audio.size, type },
                  });
                  const { error } = await supabase.storage
                    .from(PRODUCER_BEAT_BUCKET)
                    .uploadToSignedUrl(target.path, target.token, audio, {
                      contentType: type,
                    });
                  if (error) throw new Error("The preview didn't finish uploading. Try again.");
                  previewKey = target.path;
                }
                // A sticker is saved as its own art path; an upload is saved as its key in the bucket.
                let coverKey: string | undefined = coverSticker ? stickerCoverValue(coverSticker) : undefined;
                if (coverFile) {
                  const cover = await fnCover({
                    data: {
                      name: coverFile.name,
                      size: coverFile.size,
                      type: coverFile.type || "image/jpeg",
                    },
                  });
                  const { error: coverError } = await supabase.storage
                    .from(PRODUCER_BEAT_BUCKET)
                    .uploadToSignedUrl(cover.path, cover.token, coverFile, {
                      contentType: coverFile.type || "image/jpeg",
                    });
                  if (coverError) throw new Error("The cover didn't finish uploading. Try again.");
                  coverKey = cover.path;
                }
                const saved = await fnSave({
                  data: {
                    ...(editing && beat ? { id: beat.id } : {}),
                    title,
                    musicalKey: key,
                    bpm: bpm ? Number(bpm) : null,
                    genre,
                    previewKey,
                    taggedPreview: tagged,
                    nonExclusiveCents: Math.round(Number(lease || 0) * 100),
                    limitedNonExclusiveCents: Math.round(Number(limitedNonExclusive || 0) * 100),
                    limitedExclusiveCents: Math.round(Number(trackout || 0) * 100),
                    trackoutCents: Math.round(Number(trackout || 0) * 100),
                    exclusiveCents: Math.round(Number(exclusive || 0) * 100),
                    requireBuyerProIpi: requiresIpi,
                    isPublished: true,
                    ...(coverKey ? { coverKey } : {}),
                    // Clearing the picture and the sticker removes the cover; leaving both alone keeps it.
                    ...(editing && coverCleared ? { coverKey: "" } : {}),
                    isPublic,
                  },
                });
                const uploadDeliverable = async (
                  kind: "mp3" | "wav" | "trackout",
                  chosen: File | null,
                ) => {
                  if (!chosen) return;
                  const fallback =
                    kind === "trackout"
                      ? "application/zip"
                      : kind === "wav"
                        ? "audio/wav"
                        : "audio/mpeg";
                  const target = await fnFileUpload({
                    data: {
                      beatId: saved.id,
                      kind,
                      name: chosen.name,
                      size: chosen.size,
                      type: chosen.type || fallback,
                    },
                  });
                  const { error } = await supabase.storage
                    .from(PRODUCER_BEAT_BUCKET)
                    .uploadToSignedUrl(target.path, target.token, chosen, {
                      contentType: chosen.type || fallback,
                    });
                  if (error)
                    throw new Error("A deliverable file didn't finish uploading. Try again.");
                  await fnFileSave({ data: { beatId: saved.id, kind, key: target.path } });
                };
                await uploadDeliverable("mp3", masterMp3);
                await uploadDeliverable("wav", masterWav);
                await uploadDeliverable("trackout", trackoutZip);
                await onListed();
                toast.success(editing ? "Beat updated." : "Beat listed.");
              })().catch((e) => {
                toast.error(
                  e instanceof Error
                    ? e.message
                    : editing
                      ? "Couldn't save the beat."
                      : "Couldn't list the beat.",
                );
                setBusy(false);
              });
            }}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : editing ? (
              <Check className="h-4 w-4" />
            ) : (
              <Upload className="h-4 w-4" />
            )}{" "}
            {editing ? "Save changes" : "List the beat"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
