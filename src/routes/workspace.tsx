import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getStaffRole } from "@/lib/admin.functions";
import {
  ShieldCheck,
  FileAudio,
  Disc3,
  Activity,
  FileSignature,
  ScrollText,
  GraduationCap,
  LogOut,
  Moon,
  Sun,
  UserRound,
  Gem,
  Users,
  Calculator,
  Smartphone,
  PenLine,
  LifeBuoy,
  ChevronDown,
  Star,
  ArrowRight,
  Music,
  LayoutGrid,
  Store,
  BookOpen,
  Headphones,
  Plus,
  Sparkles,
  Globe,
} from "lucide-react";
import { IosInstallHelp, useInstallApp } from "@/components/InstallApp";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useArtistName } from "@/hooks/useArtistName";
import { WorkspaceRemindersProvider } from "@/hooks/useWorkspaceReminders";
import { WorkspaceReminderHeaderActions } from "@/components/WorkspaceReminderHeaderActions";
import { HeaderFold } from "@/components/WorkspaceHeaderStack";
import { RemindersBell } from "@/components/RemindersBell";
import { WorkspaceReminderStrip } from "@/components/WorkspaceReminderStrip";
import { useReminderSpotlight } from "@/hooks/useFocusHighlight";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TabViewTracker } from "@/components/ActivityTracker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { MetadataUploader, type CatalogFocus } from "@/components/MetadataUploader";
import { AIProtectionHub } from "@/components/AIProtectionHub";
import { SplitSheets } from "@/components/SplitSheets";
import { Contracts } from "@/components/Contracts";
import { StudioRoom } from "@/components/Journal";
import { FreeStartChooser, type FreeStartPick } from "@/components/FreeStartChooser";
import { TourFrame, TourLauncher, WorkspaceTour } from "@/components/WorkspaceTour";
import { TOUR_EVENT } from "@/components/HelpChat";
import { readTourMemory, tourFields, tourWanted, type TourMode, type TourRun } from "@/lib/workspace-tour";
import { BrandLogo } from "@/components/BrandLogo";
import type { CatalogTrack } from "@/lib/catalog";
import { ArtistAvatar, ArtistOnboarding } from "@/components/ArtistOnboarding";
import {
  badgePrefs,
  loadOnboarding,
  loadSeatArtistDefaults,
  syncFromCloud,
  type Onboarding,
} from "@/lib/artist-profile";
import { RoyaltyUtilitySuite } from "@/components/RoyaltyUtilitySuite";
import { ExpertAssistance } from "@/components/ExpertAssistance";
import { RoyaltyHealthCheck, type HealthStart } from "@/components/RoyaltyHealthCheck";
import { AuditBar, type AuditBackLink } from "@/components/AuditBar";
import {
  AUDIT_EVENT,
  blankAudit,
  endAudit,
  readAudit,
  recordStop,
  saveAudit,
  type AuditSong,
  type AuditTrail,
} from "@/lib/audit-mode";
import { catalogHref } from "@/lib/catalog-links";
import { PrestigeBadgeCapsule } from "@/components/PrestigeBadgeCapsule";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import { toast } from "sonner";
import { sendTrialEndingReminder } from "@/lib/collab-trial.functions";
import { useBilling, type Purchase } from "@/hooks/useBilling";
import { openCheckout, getPaymentsEnvironment } from "@/lib/checkout";
import { listSeatState, seatArtistsFor } from "@/lib/seats";
import { AddArtistDialog } from "@/components/ArtistSeats";
import {
  PRICE_TIER,
  TIER_LABEL,
  hasTier,
  planIntentFromSearch,
  showsProfilePicture,
  rememberPlanIntent,
  takePlanIntent,
  upgradeNote,
  type Tier,
} from "@/lib/plans";
import { PlanComparison, planAction } from "@/components/PlanComparison";
import {
  readWorkingAs,
  rememberWorkingAs,
  workTierFor,
  workingProfiles,
  type WorkingProfile,
} from "@/lib/profile-switch";
import { BadgeWatcher } from "@/components/Badges";
import { Confetti } from "@/components/Confetti";
import { celebrateReturn } from "@/lib/celebrate";
import { rememberReturn } from "@/lib/password";
import { BadgeViewer } from "@/components/BadgeViewer";
import type { ShareInfo } from "@/components/BadgeCelebration";
import { isBadgeImage, badgeForArt, type BadgeTab } from "@/lib/badges";
import { FREE_PROFILE_PICTURE } from "@/components/ArtistOnboarding";
import { adoptCrownAvatar } from "@/lib/artist-profile";
import { UpgradeLock } from "@/components/UpgradeLock";
import { EagleStatusBadge } from "@/components/EagleStatusBadge";
import { eagleStatus } from "@/lib/eagle-status";
import { CatalogLapseBanner } from "@/components/CatalogLapseBanner";
import { EmailConfirmBanner } from "@/components/EmailConfirmBanner";
import { InactivityBanner } from "@/components/InactivityBanner";
import { PlanPendingBanner } from "@/components/PlanPendingBanner";
import { PdfTools } from "@/components/PdfTools";
import { SupportCenter } from "@/components/SupportCenter";
import { inGrace, isPaused } from "@/lib/retention";
import type { GuideLink } from "@/lib/guides";

export const Route = createFileRoute("/workspace")({
  head: () => ({
    meta: [
      { title: "Workspace — Came Through Audio" },
      {
        name: "description",
        content:
          "Your Came Through Audio workspace: catalog, royalty health, splits and contracts.",
      },
      { property: "og:title", content: "Workspace — Came Through Audio" },
      {
        property: "og:description",
        content: "Manage your music business from one secure dashboard.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  // `plan` names a plan picked before the account existed: the workspace opens its checkout, so the purchase survives the
  // email round trip (and a link opened on another device, where the browser never held the pick).
  // A Differences deep link (`?tab=catalog&songId=…&focusField=isrc&agencyIsrc=…&action=adopt`) is kept whole here, so the
  // song, the field and the suggested code all survive the router.
  validateSearch: (
    s: Record<string, unknown>,
  ): {
    tab?: string | undefined;
    checkout?: "success" | undefined;
    bought?: string | undefined;
    view?: "expert" | undefined;
    plan?: string | undefined;
    ticket?: string | undefined;
    panel?: string | undefined;
    society?: string | undefined;
    songId?: string | undefined;
    focusField?: string | undefined;
    agencyIsrc?: string | undefined;
    agencyVersion?: string | undefined;
    agencyVersions?: string | undefined;
    action?: string | undefined;
    trail?: string | undefined;
    song?: string | undefined;
    report?: string | undefined;
    // The Journal's own hub, and the one beat a shared beat page sends a member to.
    journal?: string | undefined;
    beat?: string | undefined;
    // A tab the page opened on its own (the free doors, the notes above): the server would redirect it away, so it is
    // kept as a value nothing reads.
    new?: string | undefined;
    entry?: string | undefined;
    // A public store row's Record link (`?record_beat=<public slug>`), which lands in the Studio's demo.
    record_beat?: string | undefined;
    welcome?: string | undefined;
  } => {
    const str = (key: string) => (typeof s[key] === "string" ? (s[key] as string) : undefined);
    // `?journal=1` arrives as a number, and a value that is not read here is dropped on the way in (a page load would
    // redirect it away). Anything is kept, as its text.
    const any = (key: string) =>
      s[key] === undefined || s[key] === null || typeof s[key] === "object"
        ? undefined
        : String(s[key]);
    return {
      tab: str("tab"),
      checkout: s["checkout"] === "success" ? "success" : undefined,
      // Which product sent them back; only that product's own flow may open on arrival.
      bought: str("bought"),
      view: s["view"] === "expert" ? "expert" : undefined,
      plan: planIntentFromSearch(s["plan"]) ?? undefined,
      ticket: str("ticket"),
      // The Differences panel's own entry point, and the catalog handoff that follows a row.
      panel: str("panel"),
      society: str("society"),
      songId: str("songId"),
      focusField: str("focusField"),
      agencyIsrc: str("agencyIsrc"),
      agencyVersion: str("agencyVersion"),
      agencyVersions: str("agencyVersions"),
      action: str("action"),
      // Audit Mode: the hop that carries a fix, the song a return lands on, and the report a return reopens.
      trail: str("trail"),
      song: str("song"),
      report: str("report"),
      journal: any("journal"),
      beat: str("beat"),
      new: any("new"),
      entry: any("entry"),
      record_beat: str("record_beat"),
      // Set by the seat invite after it is accepted; opens the onboarding walkthrough once.
      welcome: str("welcome"),
    };
  },
  component: Workspace,
});

const tabs = [
  // Order (founder, 2026-10-25): the Hub sits right after My Catalog (they work together), Split Sheets right before Contracts.
  // The Songwriter's Journal is its own tab, fourth and before Split Sheets (founder, 2026-12-07): it was inside
  // Contracts & Blueprints, where a free member had to find it before they could write anything down. It is named
  // CTA Studio (founder, 2026-12-09).
  { id: "embed", label: "Embed Metadata", icon: FileAudio },
  { id: "catalog", label: "My Catalog", icon: Disc3 },
  { id: "health", label: "Royalties and Registrations", icon: Activity },
  { id: "journal", label: "CTA Studio", icon: Star },
  { id: "protect", label: "AI Protection Hub", icon: ShieldCheck },
  { id: "splits", label: "Split Sheets", icon: FileSignature },
  { id: "learn", label: "Contracts & Blueprints", icon: GraduationCap },
  { id: "pdf", label: "PDF Fill & Sign", icon: PenLine },
  // Their own tickets last (founder, 2026-11-08): a reply email links straight here.
  { id: "support", label: "Support", icon: LifeBuoy },
];

/** Which tab's badges the capsule beside the artist name walks, so it always speaks about the work on screen. */
const TAB_BADGES: Record<string, BadgeTab> = {
  embed: "embed",
  catalog: "catalog",
  health: "health",
  journal: "learn",
  protect: "protect",
  splits: "splits",
  learn: "learn",
  pdf: "learn",
  support: "account",
};

function Workspace() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();
  // Which room of CTA Studio is open; Beat Hub draws its own header (founder, 2026-12-09).
  const [studioHub, setStudioHub] = useState<"journal" | "deals" | "beats">(() =>
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("journal") === "beats"
      ? "beats"
      : "journal",
  );
  const [tab, setTab] = useState(() => {
    const asked = search.tab ?? "embed";
    // A link that still says `journal` (the name the Journal had inside Contracts & Blueprints) opens the Journal, the
    // tab it lives on now, whatever tab the link also names. A link that names no tab (`?journal=beats`, Beat Hub's own
    // address) keeps the tab it opens, or every tab would depend on a value that can come and go with the address
    // (founder, 2026-12-10: a leftover `?journal=beats` sent every tab back to CTA Studio on a reload).
    const legacyJournal =
      typeof window !== "undefined" &&
      !!new URLSearchParams(window.location.search).get("journal") &&
      !!search.tab &&
      asked !== "journal";
    const recordBeat =
      typeof window !== "undefined" &&
      !!new URLSearchParams(window.location.search).get("record_beat");
    if (recordBeat) return "journal";
    if (legacyJournal) return "journal";
    return asked;
  });

  /**
   * Opening a tab writes its name in the address, so a reload and the browser's Back open the same tab instead of the one
   * the address was left on (founder, 2026-12-10). The first render leaves the address alone, so a link is not rewritten
   * before it is read. A full-page hop (the tour's first stop after another page) starts again on the first render.
   */
  const tabWritten = useRef(false);
  useEffect(() => {
    if (!tabWritten.current) {
      tabWritten.current = true;
      return;
    }
    const url = new URL(window.location.href);
    if (url.searchParams.get("tab") === tab) return;
    // Only the tab: the other values belong to the link that opened the page and are followed again on a reload.
    for (const key of [
      "songId",
      "focusField",
      "agencyIsrc",
      "agencyVersion",
      "agencyVersions",
      "action",
      "song",
      "report",
      "trail",
      "ticket",
      "view",
      "panel",
      "society",
      "beat",
      "record_beat",
      "welcome",
      "plan",
      "journal",
      "new",
      "entry",
    ])
      url.searchParams.delete(key);
    url.searchParams.set("tab", tab);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  });
  const [splitTrackId, setSplitTrackId] = useState<string>();
  const [catalogKey, setCatalogKey] = useState(0);
  const [protectTrack, setProtectTrack] = useState<CatalogTrack>();
  const [catalogFix, setCatalogFix] = useState<CatalogFocus>();
  // A difference's "Fix in Catalog" link: open My Catalog on that song, at that field, with the agency's code to hand.
  useEffect(() => {
    if (search.tab !== "catalog" || !search.songId || !search.focusField) return;
    setTab("catalog");
    setCatalogFix({
      trackId: search.songId,
      field: search.focusField,
      ...(search.agencyIsrc ? { agencyIsrc: search.agencyIsrc } : {}),
      ...(search.agencyVersion ? { agencyVersion: search.agencyVersion } : {}),
      ...(search.agencyVersions
        ? {
            agencyVersions: search.agencyVersions
              .split("|")
              .map((v) => v.trim())
              .filter(Boolean),
          }
        : {}),
      ...(search.action ? { action: search.action } : {}),
    });
  }, [
    search.tab,
    search.songId,
    search.focusField,
    search.agencyIsrc,
    search.agencyVersion,
    search.agencyVersions,
    search.action,
  ]);
  // Audit Mode (founder, 2026-11-14): one finding worked across the report, a song's checklist and My Catalog.
  const [audit, setAudit] = useState<AuditTrail | null>(() => readAudit());
  useEffect(() => {
    const sync = () => setAudit(readAudit());
    window.addEventListener(AUDIT_EVENT, sync);
    return () => window.removeEventListener(AUDIT_EVENT, sync);
  }, []);
  // A return from a fix opens the song the trail was on, in the Hub's checklist, so the list is where they left it.
  // Landing on a song also moves the trail's pointer, so "Next song" advances instead of offering the same one again.
  useEffect(() => {
    if (!search.song) return;
    setTab("health");
    const base = readAudit();
    if (base) {
      const moved = recordStop(
        base,
        "checklist",
        `/workspace?tab=health&song=${search.song}&trail=yes`,
        search.song,
      );
      // A different song (Next song) drops the old song's step line rather than naming the wrong one.
      saveAudit(
        base.songId && base.songId !== search.song ? { ...moved, detail: undefined } : moved,
      );
    }
  }, [search.song]);
  // The fix link that carries an audit keeps the trail across the reload it makes.
  useEffect(() => {
    if (search.trail !== "yes" || !search.songId) return;
    const base = readAudit() ?? blankAudit();
    saveAudit(
      recordStop(
        base,
        "catalog",
        `${window.location.pathname}${window.location.search}${window.location.hash}`,
        search.songId,
      ),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** A report or checklist hop records the stop it leaves, so the audit bar can bring the member back to it. */
  function auditFrom(
    from: "report" | "checklist",
    trackId: string,
    queue?: AuditSong[],
    detail?: string,
  ) {
    const base = readAudit() ?? blankAudit();
    const href =
      from === "report"
        ? "/workspace?tab=health&report=yes&trail=yes"
        : `/workspace?tab=health&song=${trackId}&trail=yes`;
    let trail = recordStop(base, from, href, trackId);
    if (queue?.length) trail = { ...trail, queue };
    if (detail) trail = { ...trail, detail };
    saveAudit(trail);
    setAudit(trail);
    // The address follows the hop, so a reload lands on the same stop instead of the tab the visit started on.
    window.history.replaceState(window.history.state, "", href);
  }
  /** A fix: My Catalog opens on that song and field, and the trail remembers the hop that got here. */
  function fixInCatalog(trackId: string, field: string) {
    setCatalogFix({ trackId, field });
    setTab("catalog");
    // Only a hop an audit already owns joins the trail; an ordinary fix from My Catalog or Expert Help starts nothing.
    const base = readAudit();
    if (!base) return;
    const href = catalogHref({ trackId, field, audit: true });
    saveAudit(recordStop(base, "catalog", href, trackId));
    window.history.replaceState(window.history.state, "", href.replace(/#.*$/, ""));
  }
  /** Ends the audit: the bar goes, the trail is dropped, and the address keeps only the tab. */
  function closeAudit() {
    endAudit();
    setAudit(null);
    const url = new URL(window.location.href);
    for (const key of [
      "trail",
      "song",
      "songId",
      "focusField",
      "agencyIsrc",
      "agencyVersion",
      "agencyVersions",
      "action",
      "report",
    ])
      url.searchParams.delete(key);
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }
  // Esc ends an audit from anywhere in the workspace, unless a dialog or a field is using the key.
  useEffect(() => {
    if (!audit) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      if (document.querySelector('[role="dialog"]')) return;
      closeAudit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [audit]);
  /** The bar's second row: the list the fix came from, shown only while My Catalog is open in the audit. */
  const auditBack: AuditBackLink | undefined =
    audit && tab === "catalog"
      ? audit.hrefs.checklist
        ? {
            href: audit.hrefs.checklist,
            label: "Back to the song checklist",
            detail: audit.detail ?? "Continue where you left off",
          }
        : audit.hrefs.report
          ? {
              href: audit.hrefs.report,
              label: "Back to the report",
              detail: "The finding you're working",
            }
          : undefined
      : undefined;
  // A Royalty Health Check started from My Catalog: opens the Hub on that song's (or release's, or the catalog's) check-in.
  const [healthStart, setHealthStart] = useState<HealthStart>();
  /** My Catalog's "Continue Expert Registration" opens Royalty Health → Expert Help. */
  const [openExpert, setOpenExpert] = useState(false);
  /** The Royalties tab's menu picks one of its three tools (founder, 2026-12-12), so the pick lives here. The page says
   * which tool it drew, so the menu's highlight follows a tap on the page as well as a tap in the menu. */
  const [healthView, setHealthView] = useState<"check" | "expert" | "utility">("check");
  // Used once: leaving the tab clears it, so coming back opens the Hub itself.
  useEffect(() => {
    if (tab !== "health") {
      setHealthStart(undefined);
      setOpenExpert(false);
    }
  }, [tab]);
  const {
    tier: realTier,
    purchases,
    loaded: billingLoaded,
    lapse,
    pauses,
    sub,
    plan,
    reload: reloadBilling,
  } = useBilling(user?.id);
  // Back from paying for seats: open the invite form, so the artist's email is asked for right away (2026-11-04) — once
  // per visit, never again after it is closed (founder, 2026-11-07).
  const [seatsOpen, setSeatsOpen] = useState(false);
  // The artists on this account's live seats, and which one is being worked as. Declared here because the seat prompt
  // below fills the list as soon as the page settles.
  const [seatArtists, setSeatArtists] = useState<
    { userId: string; name: string; tier: Exclude<Tier, "free"> }[]
  >([]);
  // The Studio's room and shelf, and My Beat Store's "+ List a beat": the tab's menu holds them now (founder,
  // 2026-12-12), so its dropdown can open any room, shelf or the listing form in one tap.
  const [studioRoom, setStudioRoom] = useState<"journal" | "deals" | "beats">("journal");
  const [studioMode, setStudioMode] = useState<"roster" | "browse" | "mine">("roster");
  const [listBeatTick, setListBeatTick] = useState(0);
  /** The chevron whose menu is open, or none. The menus are uncontrolled, so this only mirrors them for the swipe shut. */
  const [openMenu, setOpenMenu] = useState<"health" | "journal" | null>(null);
  /** Opens one room of CTA Studio and closes the header's menu. */
  const goStudio = (hub: "journal" | "deals" | "beats", mode?: "roster" | "browse" | "mine") => {
    setStudioHub(hub);
    setStudioRoom(hub);
    if (mode) setStudioMode(mode);
    setTab("journal");
    setOpenMenu(null);
  };
  /** Closes a tab menu when Radix closes it (outside tap, Escape, a picked item). The chevron closes itself, so a close
   * that arrives without the menu being open changes nothing. */
  function closeMenu(open: boolean, id: "health" | "journal") {
    setOpenMenu(open ? id : null);
  }

  /** How far a finger may slide sideways and still count as a tap on a tab instead of a scroll of the strip. */
  const SWIPE_GUARD = 8;
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  /** A tap that followed a sideways drag is dropped, so a scroll never opens a tab or a menu. */
  const dragged = useRef(false);
  const onStripTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    swipeStart.current = t ? { x: t.clientX, y: t.clientY } : null;
    dragged.current = false;
  };
  const onStripTouchMove = (e: React.TouchEvent) => {
    const t = e.touches[0];
    const start = swipeStart.current;
    if (!t || !start) return;
    if (Math.abs(t.clientX - start.x) > SWIPE_GUARD || Math.abs(t.clientY - start.y) > SWIPE_GUARD) {
      dragged.current = true;
      // Scrolling the strip shuts any menu it left open (founder, 2026-12-12).
      if (openMenu) setOpenMenu(null);
    }
  };
  const guardClick = (run: () => void) => (e: React.MouseEvent) => {
    if (dragged.current) {
      e.preventDefault();
      dragged.current = false;
      return;
    }
    run();
  };

  const [actingId, setActingId] = useState<string | null>(null);
  const seatPrompted = useRef(false);
  useEffect(() => {
    // Only a seat purchase opens the seat invite. A certificate, contract or branding return must never land here in
    // another product's add-on popup (founder, 2026-11-19).
    if (
      !user ||
      seatPrompted.current ||
      new URLSearchParams(window.location.search).get("bought") !== "seat"
    )
      return;
    seatPrompted.current = true;
    listSeatState()
      .then((s) => {
        if (s.seats.some((seat) => seat.owner_id === user.id && seat.status === "unclaimed"))
          setSeatsOpen(true);
      })
      .catch(() => {});
  }, [user]);
  // The artists this account can work as: everyone who accepted a seat that is still paid for.
  useEffect(() => {
    if (!user) return;
    listSeatState()
      .then((s) => setSeatArtists(seatArtistsFor(s.seats, user.id)))
      .catch(() => setSeatArtists([]));
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // A reload lands back on the artist being worked on, and only while that seat is still one of theirs.
  useEffect(() => {
    if (!user || !seatArtists.length) return;
    const remembered = readWorkingAs(
      workingProfiles({ userId: user.id, name: "", tier }, seatArtists),
    );
    if (remembered) setActingId(remembered);
  }, [seatArtists.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [previewTier, setPreviewTier] = useState<Tier | "real">("real");
  // A welcome burst only after 30 days away (founder, 2026-11-06): a routine visit gets none, and finishing a
  // blueprint checklist keeps its own celebration. Never for someone who turned celebrations off or asked for reduced motion.
  const [welcomeBurst, setWelcomeBurst] = useState(false);
  // The test-mode tier preview is for super admins only, so testers can't hand themselves a paid plan in the UI.
  const staff = useQuery({
    queryKey: ["staff-role", user?.id],
    queryFn: () => getStaffRole(),
    enabled: !!user && getPaymentsEnvironment() === "sandbox",
  });
  const canPreview = staff.data?.role === "super_admin";
  const tier: Tier = canPreview && previewTier !== "real" ? previewTier : realTier;
  // Free accounts may only sign invited split sheets (/sign/$token). Generating one starts at Plus; collecting
  // collaborator e-signatures, agency exports and The Financial Lab need Collaborate. The database enforces both.
  // Free accounts use the Royalty Inspector with their own song details; embedding and the catalog start at Plus.
  // Working as an artist on one of this account's seats (founder, 2026-11-08): the switch is the same login, and the
  // workspace works at the seat's own tier, so an owner never borrows their plan's tools inside someone else's account.
  const actingSeat = seatArtists.find((a) => a.userId === actingId) ?? null;
  const actingAs: WorkingProfile | null = actingSeat ? { ...actingSeat, seat: true } : null;
  // A paused account stays Free even inside a seat (founder, 2026-11-21): the switch can read and download that
  // catalog, but it never borrows the seat's paid tools while the account's own plan is paused.
  const pausedNow = isPaused(pauses);
  const workTier: Tier = workTierFor(actingAs, tier, pausedNow);
  // Every catalog read and write inside the two working tabs follows this id, never the browser's own account.
  const catalogOwner = actingSeat?.userId ?? user?.id ?? "";
  const canCatalog = hasTier(workTier, "plus");
  const canSplit = hasTier(workTier, "plus");
  const canCollect = hasTier(workTier, "collaborate");
  // After a plan ends (30 days before emptying) or while paused, the catalog stays viewable and downloadable.
  const catalogReadOnly = !canCatalog && (inGrace(lapse) || pausedNow);
  const [onboard, setOnboard] = useState<Onboarding | null>(null);
  const names = useArtistName(user, onboard?.stageName);
  const name = names.display;
  // You, then each artist on a live seat: exactly the list the switcher shows.
  const profiles = workingProfiles(
    { userId: user?.id ?? "", name: name || "You", tier },
    seatArtists,
  );
  const [seatDefaultsFor, setSeatDefaultsFor] = useState<{ userId: string; name: string } | null>(
    null,
  );
  /**
   * Switching remounts both working tabs, so the editor opens on the selected artist's saved defaults instead of the
   * last one's. Their defaults are read first: nothing is ever written by the switch itself.
   */
  const workAs = async (p: WorkingProfile) => {
    if (p.seat) await loadSeatArtistDefaults(p.userId).catch(() => {});
    setActingId(p.seat ? p.userId : null);
    rememberWorkingAs(p.seat ? p.userId : null);
    setEmbedKey((k) => k + 1);
    setCatalogKey((k) => k + 1);
  };
  const [onboardSynced, setOnboardSynced] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  // Arriving from a seat invite opens the walkthrough even for an artist who finished setup before: the seat is a new
  // artist identity, and accepting the invite should introduce it (founder, 2026-11-30). The parameter is stripped on
  // arrival so a reload never reopens it.
  const [seatWelcome, setSeatWelcome] = useState(false);
  const welcomePrompted = useRef(false);
  useEffect(() => {
    if (!user || !onboardSynced || welcomePrompted.current || search.welcome !== "seat") return;
    welcomePrompted.current = true;
    setSeatWelcome(true);
    setProfileOpen(true);
    const url = new URL(window.location.href);
    url.searchParams.delete("welcome");
    window.history.replaceState(null, "", url);
  }, [user, onboardSynced, search.welcome]);
  const [embedKey, setEmbedKey] = useState(0);
  // The Health visit stays mounted once it is opened, so a check-in in progress survives a tab switch. Until it is
  // opened it stays unmounted, so its live agency lookups don't run for someone who never visits it.
  const [healthMounted, setHealthMounted] = useState(tab === "health");
  useEffect(() => {
    if (tab === "health") setHealthMounted(true);
  }, [tab]);
  const [viewAvatar, setViewAvatar] = useState(false);
  // The Catalog Management status eagle opens full size, with its own share card, like the profile badge above.
  const [viewEagle, setViewEagle] = useState(false);
  // Song share cards reported by Embed and My Catalog; every other tab shares the profile card.
  const [tabShare, setTabShare] = useState<
    Record<string, Partial<ShareInfo> & Pick<ShareInfo, "ctx">>
  >({});
  const share = tabShare[tab] ?? { ctx: "profile" as const };
  useEffect(() => {
    if (!user) return;
    const local = loadOnboarding(user.id);
    setOnboard(local);
    let live = true;
    syncFromCloud(user.id).then((o) => {
      if (!live) return;
      // Only the default actually changing remounts the two working tabs. An auth event (a token refresh, another
      // window signing in) used to look like a profile change and wipe an embed session or a visit in progress.
      if (JSON.stringify(o ?? null) !== JSON.stringify(local ?? null)) setEmbedKey((k) => k + 1);
      setOnboard(o);
      setOnboardSynced(true);
    });
    return () => {
      live = false;
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The setup walkthrough (embed defaults, catalog profile) opens for every plan on the first visit that has no saved
  // setup, Free included (founder, 2026-12-09). The Genesis Crown is claimed on its last step, so a Free account that
  // never saw the walkthrough held no badge at all and had no way to claim one.
  // `onboard === undefined` means the read has not come back yet: the walkthrough waits for the answer (founder,
  // 2026-12-10 — it used to open on that undefined and then hide for an account whose setup was already saved).
  useEffect(() => {
    if (billingLoaded && onboardSynced && onboard !== undefined && !onboard?.done)
      setProfileOpen(true);
  }, [billingLoaded, onboardSynced, onboard]);
  // A Free account wears the Genesis Crown (founder, 2026-12-11): every screen that draws its picture shows the crown,
  // and the saved record is given the crown once the page settles, so the choice is the account's from then on. It waits
  // for a saved record (a new account gets the crown as it saves its setup) and for the billing read, so a paid member is
  // never overwritten while their plan is still loading.
  const crownAdopted = useRef(false);
  useEffect(() => {
    if (!user || !billingLoaded || !onboardSynced || crownAdopted.current) return;
    if (showsProfilePicture(realTier, false) || !onboard) return;
    crownAdopted.current = true;
    if (!onboard.avatar) adoptCrownAvatar(user.id, FREE_PROFILE_PICTURE);
  }, [user, billingLoaded, onboardSynced, realTier, onboard]);
  /** The picture every avatar in the workspace draws: a Free account's crown, or the member's own choice. */
  const pictureFor = (saved: string | undefined) =>
    showsProfilePicture(realTier, false) ? saved : saved || FREE_PROFILE_PICTURE;
  const upgrade = () => document.getElementById("plans-trigger")?.click();
  const openQuickCheck = () => {
    setTab("health");
    setTimeout(
      () => document.getElementById("quick-check")?.scrollIntoView({ behavior: "smooth" }),
      50,
    );
  };
  /** The Journal tab, optionally on a blank page. The address follows it, so a reload lands in the same place. */
  const goJournal = (newSong = false) => {
    window.history.replaceState(null, "", newSong ? "?tab=journal&new=1" : "?tab=journal");
    setTab("journal");
  };
  /**
   * A free member's first choice (founder, 2026-12-07): three doors that are actually free, opened only by a click.
   * Asked once per account — the flag is this browser's, like the rest of the workspace's first-run memory.
   */
  const [freeStart, setFreeStart] = useState(false);
  const freeStartAsked = useRef(false);
  useEffect(() => {
    if (!user || !billingLoaded || !onboardSynced || freeStartAsked.current) return;
    if (hasTier(realTier, "plus")) {
      freeStartAsked.current = true;
      return;
    }
    // The setup walkthrough comes first (founder, 2026-12-09): the Genesis Crown is claimed on its last step, so the free
    // doors never open on top of it or before it.
    if (!onboard || !onboard.done) return;
    // Never stack it over a seat welcome that is already asking for an answer.
    if (profileOpen || seatsOpen || seatWelcome) return;
    // A member who opened their Journal or a shared song has already picked a door: the welcome must never drop over
    // the work they are reading (founder, 2026-12-07, found with an invited co-writer on a shared page).
    const params = new URLSearchParams(window.location.search);
    if (params.get("entry") || params.get("tab") === "journal") {
      freeStartAsked.current = true;
      try {
        localStorage.setItem(`cta.freeStart.${user.id}`, "done");
      } catch {
        /* storage blocked: the prompt simply comes back next visit instead of failing */
      }
      return;
    }
    freeStartAsked.current = true;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(`cta.freeStart.${user.id}`);
    } catch {
      // Storage blocked: the prompt simply comes back next visit instead of failing.
      return;
    }
    if (!seen) setFreeStart(true);
  }, [
    user,
    billingLoaded,
    onboardSynced,
    onboard?.done,
    realTier,
    profileOpen,
    seatsOpen,
    seatWelcome,
  ]);
  // The first-time tour (founder, 2026-12-10): the launcher opens once, after the setup walkthrough and, for a Free
  // member, after the first-door chooser has been answered and its area opened. The answer is kept with the account
  // (user_metadata), so it never opens by itself on another device. It can be replayed from the top bar and the Help Desk.
  const [tourLauncher, setTourLauncher] = useState(false);
  /** "here" is one stop on the tab the member is already on, started from a Help Desk guide. */
  const [tour, setTour] = useState<{ mode: TourRun; tab?: string } | null>(null);
  /**
   * Which start this is. A tour started while one is already open (the Account menu on top of it, the Help Desk, or the
   * other mode) keeps `tour` truthy, so the tour's own "open" never changed and it stayed on the old stop and did not
   * draw again (founder, 2026-12-10). Every start raises this, so the tour opens on its own first card.
   */
  const [tourRun, setTourRun] = useState(0);
  const tourAsked = useRef(false);
  /** Starting, replaying or switching a tour: the answer is kept with the account, so no device asks again. */
  const startTour = (how: TourMode) => {
    setTourLauncher(false);
    setTour({ mode: how });
    setTourRun((n) => n + 1);
    if (user) {
      void supabase.auth
        .updateUser({ data: tourFields({ mode: how, dismissedAt: new Date().toISOString() }) })
        .catch(() => undefined);
    }
  };
  // The Help Desk's "Tour" buttons hand the tour over through one event, so the desk needs no second copy of the tour.
  useEffect(() => {
    const onTour = (e: Event) => {
      const how = (e as CustomEvent<string>).detail;
      if (how === "quick" || how === "full") startTour(how);
    };
    window.addEventListener(TOUR_EVENT, onTour);
    return () => window.removeEventListener(TOUR_EVENT, onTour);
    // The event calls this render's `startTour`, which closes over that render's `tour`: an old listener would close an
    // older value. Re-listening on each render keeps the one handler that is live (founder, 2026-12-10).
  });
  const tourClosed = (how: "done" | "skip") => {
    const mode = tour?.mode === "full" || tour?.mode === "quick" ? tour.mode : null;
    setTour(null);
    if (!user) return;
    void supabase.auth
      .updateUser({
        data: tourFields(
          how === "done"
            ? { mode, completedAt: new Date().toISOString() }
            : { dismissedAt: new Date().toISOString() },
        ),
      })
      .catch(() => undefined);
  };
  const chooseFreeStart = (where: FreeStartPick) => {
    if (user) {
      try {
        localStorage.setItem(`cta.freeStart.${user.id}`, "done");
      } catch {
        /* storage blocked: nothing to remember, the prompt simply comes back */
      }
      // The tour follows the free doors, never opens on top of them: the member is told about the tour after landing.
      setTourLauncher(true);
    }
    setFreeStart(false);
    if (where === "health") {
      openQuickCheck();
      return;
    }
    if (where === "splits") {
      setTab("splits");
      return;
    }
    goJournal(where === "journal-new");
  };
  // After a free member's Royalty Health Check finishes, the Journal is where the next step lives (founder,
  // 2026-12-07). Once per visit, so a second check does not pull them away from the report a second time.
  const freeReportRouted = useRef(false);
  const routeFreeReportToJournal = () => {
    if (hasTier(realTier, "plus") || freeReportRouted.current) return;
    freeReportRouted.current = true;
    goJournal();
    toast.info("Your report is saved in My reports. CTA Studio is free — it's open for you now.");
  };
  // The tour's turn: once the setup walkthrough is done and no other welcome is asking for an answer. A Free member's
  // chooser starts the tour itself (see chooseFreeStart), so the tour never stacks over either one.
  useEffect(() => {
    if (!user || !billingLoaded || !onboardSynced || tourAsked.current) return;
    if (!onboard || !onboard.done || freeStart || profileOpen || seatsOpen || seatWelcome) return;
    if (!hasTier(realTier, "plus")) {
      // A Free member's chooser comes first: the tour waits until it has been answered and its area opened.
      let seen: string | null = null;
      try {
        seen = localStorage.getItem(`cta.freeStart.${user.id}`);
      } catch {
        /* storage blocked: the chooser asks again next visit, and the tour follows it then */
      }
      if (!seen) return;
    }
    tourAsked.current = true;
    if (!tourWanted(readTourMemory(user.user_metadata as Record<string, unknown>))) return;
    const t = window.setTimeout(() => setTourLauncher(true), 400);
    return () => window.clearTimeout(t);
  }, [
    user,
    billingLoaded,
    onboardSynced,
    onboard,
    freeStart,
    profileOpen,
    seatsOpen,
    seatWelcome,
    realTier,
  ]);
  const studio = useStudioMode();
  const app = useInstallApp();
  // A reminder's Open deep link lands on this card and lights it, the same spotlight a diagnostic fix uses. Wait for
  // the account and the tab to exist, so the retry window starts when the card can actually render.
  useReminderSpotlight(!!user && !loading && (tab === "splits" || tab === "learn"));
  // Free accounts open on the Royalties and Registrations (Royalty Inspector) instead of the locked Embed tab.
  // A checkout return is never redirected: the webhook can still be in flight, so a brand-new Plus member would be
  // read as Free and moved off the tab they just bought (founder, 2026-11-08).
  useEffect(() => {
    if (billingLoaded && !search.tab && !search.checkout && !hasTier(realTier, "plus"))
      setTab((t) => (t === "embed" ? "health" : t));
  }, [billingLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // A plan picked before or during sign-up goes straight to that plan's checkout once billing has loaded. The plan
  // arrives two ways: named in the URL (the sign-up's confirmation link) or left in this browser (founder, 2026-11-06).
  // Until Stripe actually opens, it stays on screen as a banner, so nobody is left in a free workspace wondering where
  // the purchase went.
  const [pendingPlan, setPendingPlan] = useState<string | null>(() =>
    planIntentFromSearch(search.plan),
  );
  // One automatic attempt per plan per visit; the banner is the retry, so a closed checkout doesn't reopen itself.
  const [triedPlan, setTriedPlan] = useState<string | null>(null);
  useEffect(() => {
    if (!user || !billingLoaded) return;
    // Back from Stripe is the purchase itself: never reopen its checkout here. The webhook lands seconds later, so the
    // tier still reads Free at this moment and a second session for the same plan would charge them twice.
    if (search.checkout === "success") {
      takePlanIntent();
      setPendingPlan(null);
      return;
    }
    const priceId = planIntentFromSearch(search.plan) ?? takePlanIntent();
    if (!priceId || hasTier(realTier, PRICE_TIER[priceId]!)) {
      setPendingPlan(null);
      return;
    }
    setPendingPlan(priceId);
    if (triedPlan === priceId) return;
    setTriedPlan(priceId);
    toast.info(`Opening checkout for ${TIER_LABEL[PRICE_TIER[priceId]!]}…`);
    openCheckout({ kind: "plan", priceId })
      .then(() => {
        takePlanIntent();
        setPendingPlan(null);
      })
      .catch((e) => {
        // Keep the pick whatever went wrong: the banner, the next visit and the upgrade button all resume the purchase
        // instead of leaving them in a free workspace with it forgotten (founder, 2026-11-05).
        rememberPlanIntent(priceId);
        setPendingPlan(priceId);
        toast.error(
          e instanceof Error
            ? e.message
            : "Checkout could not open. Use the button at the top to try again.",
        );
      });
  }, [user, billingLoaded, realTier]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user) return;
    if (badgePrefs(loadOnboarding(user.id)).celebrations === "off") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (!celebrateReturn()) return;
    setWelcomeBurst(true);
    const t = setTimeout(() => setWelcomeBurst(false), 2800);
    return () => clearTimeout(t);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Signed out: the dedicated log-in page, not the homepage. A returning member lands on their own form with their
  // email already filled in (founder, 2026-11-05), instead of being bounced back to the sign-up box.
  // Where they were going is saved first (founder, 2026-11-10): a ticket email opens `?tab=support&ticket=…`, and without
  // this the login round trip dropped it, so "Open your ticket" landed on Embed Metadata instead of their own thread.
  // Any workspace URL with a query is kept whole, so a tab, a ticket and a checkout return all survive signing in.
  useEffect(() => {
    if (loading || user) return;
    const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (window.location.search) rememberReturn(here);
    navigate({ to: "/login", replace: true });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    sendTrialEndingReminder({
      data: { environment: getPaymentsEnvironment(), origin: window.location.origin },
    })
      .then((r) => {
        if (r.sent)
          toast.info(
            `Your free Collaborate trial ends in ${r.daysLeft} day(s). We emailed you the details.`,
          );
      })
      .catch(() => {});
  }, [user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink text-ink-muted">
        Loading…
      </div>
    );
  }

  // One place decides which eagle the account shows (Soaring 1–4, Keep Soaring 4–8, I Soar The Highest 8+), so the
  // header badge and its share card can never disagree.
  const eagle = eagleStatus({
    onManagement: tier === "management",
    startedAt: sub?.current_period_start ?? null,
  });

  return (
    <WorkspaceRemindersProvider
      userId={user.id}
      cloud={user.user_metadata?.["workspace_reminders"]}
    >
      <div className="min-h-screen bg-background">
        {welcomeBurst && (
          <div className="pointer-events-none fixed inset-0 z-[85]">
            <Confetti />
          </div>
        )}
        <PaymentTestModeBanner
          previewTier={previewTier}
          onPreviewTier={canPreview ? setPreviewTier : undefined}
        />
        {/* The header stays at the top when the page scrolls, on phones too (founder, 2026-12-12). The TESTER MODE
            banner is sticky above it, so the header parks below the banner's measured height (`--cta-banner-h`, set by
            LaunchBanner) and never hides behind it. With no banner the variable is 0px and the header sits at the top. */}
        <div className="sticky top-[var(--cta-banner-h,0px)] z-40 bg-ink shadow-[0_10px_24px_-18px_rgba(0,0,0,0.85)]">
        <header className="border-b border-ink-border bg-ink text-ink-foreground">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4 max-md:gap-2 max-md:px-4">
            <div className="flex min-w-0 items-center gap-3 max-md:gap-2">
              <BrandLogo showName={false} />
              <div className="min-w-0">
                <div className="text-xs uppercase tracking-widest text-ink-muted">
                  Came Through Audio
                </div>
                {/* On a 320px phone the wordmark, the status eagle and the menu leave this about 100px, which cut the
                    artist's name to "Karma …". Phones wrap it onto a second line instead; from sm up it stays one
                    line with an ellipsis. */}
                <div className="text-xl font-bold sm:truncate">{name}</div>
              </div>
              {/* Catalog Management status eagle: at the far right of the header's left group, after the wordmark and
                the artist name. Soaring (months 1–4) → Keep Soaring (4–8) → I Soar The Highest (8+), or grayed out
                until the account is on the plan (founder art, 2026-11-03). */}
              <button
                type="button"
                aria-label={`View your Catalog Management status: ${eagle.label}`}
                onClick={() => setViewEagle(true)}
                className="ml-1 shrink-0 self-center rounded-full transition hover:ring-2 hover:ring-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <EagleStatusBadge size={52} status={eagle} />
              </button>
            </div>
            {/* Phones: everything sits in one menu on the profile picture, so the header never runs off the screen. */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="h-auto shrink-0 rounded-full p-1 hover:bg-ink-border sm:hidden"
                  aria-label="Account menu"
                >
                  <ArtistAvatar src={pictureFor(onboard?.avatar)} className="h-9 w-9" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal text-muted-foreground">
                  {TIER_LABEL[tier]}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {profiles.length > 1 && (
                  <>
                    {profiles.map((p) => (
                      <DropdownMenuItem
                        key={p.userId}
                        onSelect={() => void workAs(p)}
                        className="justify-between gap-3"
                      >
                        <span className="truncate">{p.seat ? p.name : "You"}</span>
                        <span className="text-xs font-semibold text-muted-foreground">
                          {TIER_LABEL[pausedNow ? "free" : p.tier]}
                        </span>
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem onSelect={() => navigate({ to: "/profile" })}>
                  <UserRound />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={upgrade}>
                  <Gem />
                  View Plans
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={studio.toggle}>
                  {studio.on ? <Sun /> : <Moon />}
                  {studio.on ? "Light mode" : "Studio Mode"}
                </DropdownMenuItem>
                {app.canInstall && (
                  <DropdownMenuItem onSelect={() => void app.install()}>
                    <Smartphone />
                    Install the app
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {/* Replay the first-time tour any time, in either mode (founder, 2026-12-10). */}
                <DropdownMenuLabel className="font-normal text-xs text-muted-foreground">
                  Workspace tour
                </DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => startTour("quick")}>
                  <ArrowRight />
                  Quick tour
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => startTour("full")}>
                  <ArrowRight />
                  Full tour
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={async () => {
                    await supabase.auth.signOut();
                    navigate({ to: "/" });
                  }}
                >
                  <LogOut />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="hidden items-center gap-3 sm:flex">
              {/* Working as an artist on a seat: the same shape as switching accounts in Instagram or TikTok (founder, 2026-11-08). */}
              {profiles.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      className="gap-2 text-ink-foreground hover:bg-ink-border hover:text-ink-foreground"
                      aria-label="Switch the artist you are working as"
                    >
                      <Users className="h-4 w-4" />
                      {actingAs ? actingAs.name : "You"}
                      <ChevronDown className="h-4 w-4 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <DropdownMenuLabel className="font-normal text-muted-foreground">
                      Working as
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {profiles.map((p) => (
                      <DropdownMenuItem
                        key={p.userId}
                        onSelect={() => void workAs(p)}
                        className="justify-between gap-3"
                      >
                        <span className="truncate">{p.seat ? p.name : "You"}</span>
                        <span className="text-xs font-semibold text-muted-foreground">
                          {TIER_LABEL[pausedNow ? "free" : p.tier]}
                        </span>
                      </DropdownMenuItem>
                    ))}
                    {actingAs && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() =>
                            setSeatDefaultsFor({ userId: actingAs.userId, name: actingAs.name })
                          }
                        >
                          <UserRound />
                          Edit their defaults
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Badge variant="outline" className="border-ink-border text-ink-foreground">
                {TIER_LABEL[tier]}
              </Badge>
              {/* The reminders bell (founder, 2026-12-09): the header stack folds away on most tabs, so the top bar keeps
                  the way to My Reminders and to a new reminder. */}
              <RemindersBell />
              <Button
                variant="ghost"
                className="gap-2 text-ink-foreground hover:bg-ink-border hover:text-ink-foreground"
                onClick={() => navigate({ to: "/profile" })}
              >
                <ArtistAvatar src={pictureFor(onboard?.avatar)} className="h-7 w-7" />
                Profile
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={studio.on ? "Switch to light mode" : "Switch to Studio Mode (dark)"}
                title={studio.on ? "Light mode" : "Studio Mode"}
                className="text-ink-muted hover:bg-ink-border hover:text-ink-foreground"
                onClick={studio.toggle}
              >
                {studio.on ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
              {app.canInstall && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Install the app"
                  title="Install the app"
                  className="text-ink-muted hover:bg-ink-border hover:text-ink-foreground"
                  onClick={() => void app.install()}
                >
                  <Smartphone className="h-4 w-4" />
                </Button>
              )}
              <PlansDialog tier={tier} note={plan ? upgradeNote(plan.orderedAt) : undefined} />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Log out"
                className="text-ink-muted hover:bg-ink-border hover:text-ink-foreground"
                onClick={async () => {
                  await supabase.auth.signOut();
                  navigate({ to: "/" });
                }}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </header>
        </div>
        <IosInstallHelp open={app.iosHelp} onOpenChange={app.setIosHelp} />

        <AddArtistDialog
          open={seatsOpen}
          onOpenChange={setSeatsOpen}
          canAddArtist={realTier !== "free"}
        />
        <ArtistOnboarding
          userId={user.id}
          open={profileOpen}
          onOpenChange={(o) => {
            setProfileOpen(o);
            if (!o) setSeatWelcome(false);
          }}
          firstRun={!onboard?.done}
          welcome={seatWelcome}
          canAddArtist={realTier !== "free"}
          canEmbed={canCatalog}
          canPickPicture={showsProfilePicture(realTier, !!actingAs)}
          onSaved={(o) => {
            setOnboard(o);
            setSeatWelcome(false);
            setEmbedKey((k) => k + 1);
            setTab(canCatalog ? "embed" : "health");
          }}
        />
        {/* The same defaults editor, on a seat artist's account, reachable from the switcher without leaving the workspace. */}
        {seatDefaultsFor && (
          <ArtistOnboarding
            userId={seatDefaultsFor.userId}
            seatArtist={{ name: seatDefaultsFor.name }}
            open
            firstRun={false}
            /* A seat artist's picture belongs to the owner's paid seat, so it is still theirs to pick. */
            canPickPicture
            onOpenChange={(o) => {
              if (!o) setSeatDefaultsFor(null);
            }}
            onSaved={() => {
              setSeatDefaultsFor(null);
              setEmbedKey((k) => k + 1);
              setCatalogKey((k) => k + 1);
            }}
          />
        )}
        <BadgeWatcher userId={user.id} artist={names.artist} eagle={tier === "management"} />
        {/* A free member's first door: three free places, opened by their own click (founder, 2026-12-07). */}
        <FreeStartChooser open={freeStart} onOpenChange={setFreeStart} onPick={chooseFreeStart} />
        {/* The first-time tour: a launcher once, then the tour itself, never before the doors above have had their say. */}
        <TourLauncher
          open={tourLauncher}
          tier={tier}
          onStart={startTour}
          onSkip={() => {
            setTourLauncher(false);
            void supabase.auth
              .updateUser({ data: tourFields({ dismissedAt: new Date().toISOString() }) })
              .catch(() => undefined);
          }}
        />
        <WorkspaceTour
          key={tourRun}
          open={!!tour}
          mode={tour?.mode ?? "quick"}
          here={tour?.mode === "here" ? tour.tab : undefined}
          // `tier` is the plan this screen runs at: a super admin previewing Free meets the Free tour, with locked tabs
          // previewed rather than opened, exactly as a real Free member meets it (founder, 2026-12-10).
          tier={tier}
          setTab={setTab}
          onClose={tourClosed}
          onSwitchMode={(m) => setTour({ mode: m })}
        />
        <main className="mx-auto max-w-7xl px-6 py-8 max-md:px-4 max-md:py-6">
          {audit && (tab === "catalog" || tab === "health") && (
            <AuditBar
              trail={audit}
              onEnd={closeAudit}
              back={auditBack}
              active={
                tab === "catalog" ? "catalog" : search.report === "yes" ? "report" : "checklist"
              }
            />
          )}
          {pendingPlan && <PlanPendingBanner priceId={pendingPlan} />}
          {!user.email_confirmed_at && <EmailConfirmBanner email={user.email} />}
          <CatalogLapseBanner
            sub={sub}
            lapse={lapse}
            pauses={pauses}
            onRenew={upgrade}
            onChanged={() => void reloadBilling()}
          />
          <InactivityBanner userId={user.id} paid={realTier !== "free"} />
          {/* Which artist the two working tabs are on, so a saved song can never land in the wrong catalog by mistake. */}
          {actingAs && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-accent/30 p-3 text-sm">
              <span>
                Working in <b>{actingAs.name}</b>&rsquo;s catalog at {TIER_LABEL[workTier]}. Embed
                Metadata and My Catalog save to their account; everything else in the workspace is
                still yours.
              </span>
              <Button variant="outline" size="sm" onClick={() => void workAs(profiles[0]!)}>
                Back to mine
              </Button>
            </div>
          )}
          {/* The tab panel holds the tour, so the tour's card takes the panel's own light or dark colours. The frame is
              a column that may shrink: without it the tab strip's min-content width (1485px) spread to the column, the
              strip was never narrower than its own content on a phone and so never scrolled (founder, 2026-12-11). */}
          <div className="min-w-0">
          <TourFrame>
            {/* The value carries CTA Studio's room and shelf too, so the menu's item and the tab's own strip always agree. */}
            <Tabs
              value={
                tab === "journal"
                  ? studioRoom === "beats"
                    ? `journal-beats-${studioMode}`
                    : `journal-${studioRoom}`
                  : tab
              }
              onValueChange={(v) => {
                const m = /^journal-(?:beats-(browse|mine)|journal|deals)$/.exec(v);
                if (!m) {
                  setTab(v);
                  return;
                }
                if (v.startsWith("journal-beats-")) {
                  goStudio("beats", m[1] === "mine" ? "mine" : "browse");
                  return;
                }
                goStudio(v.endsWith("deals") ? "deals" : "journal");
              }}
            >
              {/* Records which product tab this account opened, for Admin → Platform Insights. Silent on failure. */}
              <TabViewTracker
                module={tabs.find((t) => t.id === tab)?.label}
                tier={realTier}
                ready={billingLoaded}
              />
              {/* One numbered row that scrolls sideways on every width (founder, 2026-12-12). Two of the tabs are
              drop-downs: they open their own rooms under the tab and close, instead of drawing a second row of pills
              on the page. The other tabs keep the same trigger and the same panel. */}
              {/* A phone scrolls this strip sideways under the finger: the browser owns the pan (`touch-action: pan-x`),
              momentum keeps it going (momentum-scrolling), and the bar is hidden. A drag never opens a tab (guardClick),
              and it shuts a menu the strip left open. The menus are portalled, so this scroll cannot cut them. */}
              <TabsList
                onTouchStart={onStripTouchStart}
                onTouchMove={onStripTouchMove}
                onTouchEnd={() => {
                  swipeStart.current = null;
                }}
                className="flex h-auto w-full flex-nowrap justify-start gap-1 overflow-x-auto overflow-y-hidden bg-muted p-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden [touch-action:pan-x] [webkit-overflow-scrolling:touch] overscroll-x-contain max-md:snap-x max-md:snap-mandatory max-md:scroll-px-1"
              >
                {tabs.map(({ id, label, icon: Icon }, i) => {
                  const menu = id === "health" || id === "journal";
                  // A single tap on the tab's title or icon opens the tab's default view and nothing else (founder,
                  // 2026-12-12). Only the chevron beside the title opens the menu.
                  const trigger = (
                    <TabsTrigger
                      key={id}
                      value={id}
                      onClick={guardClick(() => setOpenMenu(null))}
                      className={`shrink-0 gap-1.5 py-2.5 pl-3 font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground max-md:snap-start ${menu ? "pr-1.5" : "pr-3"}`}
                    >
                      <span className="text-xs opacity-70">{i + 1}.</span>
                      <Icon className="h-4 w-4" /> {label}
                    </TabsTrigger>
                  );
                  // The arrow is its own 44px button beside the tab, inside the same pill: its tap never reaches the tab.
                  const pill = menu ? (
                    <div
                      key={id}
                      className={`flex shrink-0 items-center rounded-md ${tab === id ? "bg-primary text-primary-foreground" : ""}`}
                    >
                      {trigger}
                      {/* An uncontrolled menu (founder, 2026-12-12): Radix opens and closes it from the chevron alone, and
                          says so in `openMenu`, which the strip uses to shut it on a sideways swipe. */}
                      <DropdownMenu modal={false} onOpenChange={(open) => closeMenu(open, id)}>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`${label} menu`}
                            aria-haspopup="menu"
                            aria-expanded={openMenu === id}
                            onClick={(e) => {
                              // The tab beside it must not also switch (founder, 2026-12-12). A tap that ended a sideways
                              // drag never opens the menu.
                              e.stopPropagation();
                              if (dragged.current) {
                                dragged.current = false;
                                e.preventDefault();
                              }
                            }}
                            className="grid h-11 w-9 shrink-0 place-items-center rounded-md pr-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:text-[#FFD700]"
                          >
                            <ChevronDown className={`h-4 w-4 transition-transform ${openMenu === id ? "rotate-180" : ""}`} />
                          </button>
                        </DropdownMenuTrigger>
                          {/* One menu, two shapes (founder, 2026-12-12): Royalties lists its three tools, CTA Studio lists
                              its rooms and Pick a Beat items. Both sit inside this DropdownMenu, so the portal has its
                              menu. */}
                          {id === "health" ? (
                          <DropdownMenuContent
                            align="start"
                            sideOffset={6}
                            className="w-64 rounded-xl border-white/10 bg-[#0b0b0b] text-white"
                          >
                          <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-[0.14em] text-white/45">
                          Royalties and Registrations
                          </DropdownMenuLabel>
                          <DropdownMenuSeparator className="bg-white/10" />
                          {(
                          [
                          { view: "check", label: "Royalties", detail: "Royalty Health Hub", Icon: Activity },
                          { view: "expert", label: "Expert Help", detail: "Done-for-you registration", Icon: Users },
                          { view: "utility", label: "The Financial Lab", detail: "Royalty, budget and merch tools", Icon: Calculator },
                          ] as const
                          ).map((row) => (
                          <DropdownMenuItem
                          key={row.view}
                          onSelect={() => {
                          setOpenMenu(null);
                          setHealthView(row.view);
                          setOpenExpert(row.view === "expert");
                          setTab("health");
                          }}
                            className={`gap-3 py-2.5 ${healthView === row.view && tab === "health" ? "bg-[#004AAD] text-white focus:bg-[#004AAD] focus:text-white" : "focus:bg-white/10 focus:text-white"}`}
                          >
                          <row.Icon className="h-4 w-4 shrink-0 opacity-70" />
                          <span className="min-w-0">
                          <span className="block text-sm font-semibold">{row.label}</span>
                          <span className="block text-[11px] opacity-60">{row.detail}</span>
                          </span>
                          </DropdownMenuItem>
                          ))}
                          </DropdownMenuContent>
                          /** The CTA Studio tab's menu: its rooms, then Pick a Beat with CTA Roster Beats first. */
                        ) : (
                        <DropdownMenuContent
                          align="start"
                          sideOffset={6}
                          className="w-72 rounded-xl border-white/10 bg-[#0b0b0b] text-white"
                        >
                        <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-[0.14em] text-white/45">
                        CTA Studio
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator className="bg-white/10" />
                        <DropdownMenuItem
                        onSelect={() => {
                        setOpenMenu(null);
                        goStudio("journal");
                        }}
                          className={`gap-3 py-2.5 ${studioRoom === "journal" && tab === "journal" ? "bg-[#004AAD] text-white focus:bg-[#004AAD] focus:text-white" : "focus:bg-white/10 focus:text-white"}`}
                        >
                        <BookOpen className="h-4 w-4 shrink-0 opacity-70" />
                        <span className="min-w-0">
                        <span className="block text-sm font-semibold">Journal</span>
                        <span className="block text-[11px] opacity-60">Songwriter&rsquo;s Journal</span>
                        </span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                        onSelect={() => {
                        setOpenMenu(null);
                        goStudio("deals");
                        }}
                          className={`gap-3 py-2.5 ${studioRoom === "deals" && tab === "journal" ? "bg-[#004AAD] text-white focus:bg-[#004AAD] focus:text-white" : "focus:bg-white/10 focus:text-white"}`}
                        >
                        <Headphones className="h-4 w-4 shrink-0 opacity-70" />
                        <span className="min-w-0">
                        <span className="block text-sm font-semibold">Producer Deals</span>
                        <span className="block text-[11px] opacity-60">Offers and deal rooms</span>
                        </span>
                        </DropdownMenuItem>
                        {/* Pick a Beat, with its shelves under it, all inside this one menu. */}
                        <DropdownMenuSeparator className="bg-white/10" />
                        <DropdownMenuLabel className="flex items-center gap-2 text-xs font-bold text-white/70">
                        <Music className="h-3.5 w-3.5" /> Pick a Beat
                        </DropdownMenuLabel>
                        {/* CTA Roster Beats first (founder, 2026-12-12): the label's signed producers are the shelf a buyer
                        should land on, and every other shelf sits under it. */}
                        <DropdownMenuItem
                        onSelect={() => {
                        setOpenMenu(null);
                        goStudio("beats", "roster");
                        }}
                          className={`gap-2 py-2 pl-8 ${studioRoom === "beats" && studioMode === "roster" && tab === "journal" ? "bg-[#004AAD] text-white focus:bg-[#004AAD] focus:text-white" : "focus:bg-white/10 focus:text-white"}`}
                        >
                        <Star className="h-4 w-4 shrink-0 text-[#FFD700]" /> CTA Roster Beats
                        </DropdownMenuItem>
                        {(
                        [
                        { mode: "browse" as const, label: "All Beats (By Genre)", Icon: LayoutGrid },
                        { mode: "mine" as const, label: "My Beat Store", Icon: Store },
                        ]
                        ).map((row) => (
                        <DropdownMenuItem
                        key={row.mode}
                        onSelect={() => {
                        setOpenMenu(null);
                        goStudio("beats", row.mode);
                        }}
                          className={`pl-8 gap-2 py-2 ${studioRoom === "beats" && studioMode === row.mode && tab === "journal" ? "bg-[#004AAD] text-white focus:bg-[#004AAD] focus:text-white" : "focus:bg-white/10 focus:text-white"}`}
                        >
                        <row.Icon className="h-4 w-4 shrink-0 opacity-70" /> {row.label}
                        </DropdownMenuItem>
                        ))}
                        {/* One plus, drawn once: the icon carries the sign, so the word does not repeat it. */}
                        <DropdownMenuItem
                        onSelect={() => {
                        setOpenMenu(null);
                        goStudio("beats", "browse");
                        setListBeatTick((n) => n + 1);
                        }}
                          className="pl-8 gap-2 py-2 focus:bg-white/10 focus:text-white"
                        >
                        <Plus className="h-4 w-4 shrink-0 text-[#FFD700]" /> List a Beat
                        </DropdownMenuItem>
                        <DropdownMenuItem
                        onSelect={() => {
                        setOpenMenu(null);
                        navigate({ to: "/sync" as never });
                        }}
                          className="pl-8 gap-2 py-2 focus:bg-white/10 focus:text-white"
                        >
                        <Globe className="h-4 w-4 shrink-0 opacity-70" /> Sync Licensing
                        </DropdownMenuItem>
                          </DropdownMenuContent>
                          )}
                      </DropdownMenu>
                    </div>
                  ) : (
                    trigger
                  );
                  if (menu) return pill;
                  return trigger;
                })}
              </TabsList>

              {/* The two tab menus (founder, 2026-12-12). Each opens from the chevron beside its tab only, and the menu is
              drawn in a portal over the page, so the tab strip's sideways scroll never cuts it off. */}

              {/* Same row on every tab: the artist name centered, the tab's own badge capsule pinned top right
              (founder, 2026-10-25: back to the card, not the round medal; 2026-11-21: the capsule walks this tab's
              badges). Fixed side columns and height keep it in the same spot on every tab. The side columns are wide
              enough for the capsule's disc, label and Studio button together (21rem); below 1280px the capsule takes
              the row under the name instead, because a squeezed column left its label 45px wide and every word broke
              one letter per line. */}
              {/* The artist name and picture stay on every tab's header, CTA Studio included (founder, 2026-12-09); the
                badge capsule, the reminders and the strip fold away with "Hide header". */}
              {tab === "journal" && studioHub === "beats" ? null : (
                <HeaderFold
                  tab={tab}
                  title={
                    // Centred under the tabs (founder, 2026-12-10): the name and picture sit in the middle of the row, at
                    // every width, instead of starting at the left edge.
                    <h1 className="mx-auto flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2 text-center text-2xl font-extrabold leading-none tracking-tight sm:text-3xl md:text-4xl">
                      {/* Avatar matches the name's height so badges can be enjoyed up close; click for full size. A member
                          with no picture still gets the same round badge, as every other header does. */}
                      <button
                        type="button"
                        aria-label="View your profile badge"
                        onClick={() => setViewAvatar(true)}
                        className="shrink-0 rounded-full transition hover:ring-2 hover:ring-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ArtistAvatar
                          src={pictureFor(onboard?.avatar)}
                          className="h-[1.3em] w-[1.3em]"
                        />
                      </button>
                      <span className="min-w-0 break-words">{name}</span>
                    </h1>
                  }
                  /* Beside the artist's name: the custom reminder and the drawer with every scheduled one (founder, 2026-11-19). */
                  reminders={<WorkspaceReminderHeaderActions />}
                  /* Badges are awarded from Catalog Plus up (founder, 2026-12-09), so a Free account has no capsule. */
                  capsule={
                    hasTier(tier, "plus") ? (
                      <PrestigeBadgeCapsule
                        userId={user.id}
                        tab={TAB_BADGES[tab] ?? "catalog"}
                        compact
                      />
                    ) : null
                  }
                  /* Full-width, directly under the artist-name header; it stays until opened, snoozed or completed. */
                  below={<WorkspaceReminderStrip />}
                />
              )}
              <BadgeViewer
                src={viewAvatar ? pictureFor(onboard?.avatar) : undefined}
                round={!isBadgeImage(pictureFor(onboard?.avatar))}
                onClose={() => setViewAvatar(false)}
                about={(() => {
                  const b = badgeForArt(pictureFor(onboard?.avatar));
                  return b ? { description: b.description, times: 1 } : undefined;
                })()}
                share={{ ...share, artist: share.artist || names.artist || name }}
              />
              {/* The status eagle's share card: the same art the header shows, shared as a card under the artist's name. */}
              <BadgeViewer
                src={viewEagle ? eagle.art : undefined}
                name={eagle.label}
                round={false}
                onClose={() => setViewEagle(false)}
                about={{
                  description: eagle.locked
                    ? eagle.detail
                    : `${eagle.label}. ${eagle.stage.detail}`,
                  times: 1,
                }}
                share={{ ...share, artist: share.artist || names.artist || name }}
              />

              <TabsContent value="embed" forceMount className="data-[state=inactive]:hidden">
                {canCatalog ? (
                  <MetadataUploader
                    key={`embed-${catalogOwner}-${embedKey}`}
                    userId={catalogOwner}
                    mode="embed"
                    canWav={hasTier(workTier, "management")}
                    onShareInfo={(i) => setTabShare((m) => ({ ...m, embed: i }))}
                    onSubmitted={() => setCatalogKey((k) => k + 1)}
                  />
                ) : (
                  <PlusLock
                    title="Embed Metadata starts with Catalog Plus"
                    onQuickCheck={openQuickCheck}
                    onUpgrade={upgrade}
                  />
                )}
              </TabsContent>
              <TabsContent value="catalog" forceMount className="data-[state=inactive]:hidden">
                {!canCatalog && !catalogReadOnly ? (
                  <PlusLock
                    title="My Catalog starts with Catalog Plus"
                    onQuickCheck={openQuickCheck}
                    onUpgrade={upgrade}
                  />
                ) : (
                  <>
                    <MetadataUploader
                      key={`catalog-${catalogOwner}-${catalogKey}`}
                      userId={catalogOwner}
                      mode="catalog"
                      canWav={hasTier(workTier, "management")}
                      readOnly={catalogReadOnly}
                      onShareInfo={(i) => setTabShare((m) => ({ ...m, catalog: i }))}
                      canSplit={canSplit}
                      canExport={canCollect}
                      focus={catalogFix}
                      onFocused={() => setCatalogFix(undefined)}
                      onFixAcknowledged={() => setCatalogFix(undefined)}
                      onSplitSheet={(t) => {
                        setSplitTrackId(t.id);
                        setTab("splits");
                      }}
                      onProtect={(t) => {
                        setProtectTrack(t);
                        setTab("protect");
                      }}
                      onHealthCheck={(trackId, release) => {
                        setHealthStart({ trackId, release, nonce: Date.now() });
                        setTab("health");
                      }}
                      onExpert={() => {
                        setOpenExpert(true);
                        setTab("health");
                      }}
                    />
                  </>
                )}
              </TabsContent>
              <TabsContent value="protect">
                <AIProtectionHub
                  userId={user.id}
                  purchases={purchases}
                  justPaid={search.checkout === "success" && search.bought === "ai"}
                  track={protectTrack}
                />
              </TabsContent>
              <TabsContent value="splits">
                <SplitSheets
                  userId={user.id}
                  canSplit={canSplit}
                  canCollect={canCollect}
                  prefillTrackId={splitTrackId}
                  onUpgrade={upgrade}
                />
              </TabsContent>
              {/* forceMount: a visit has state in it (the streaming pull, an agency list, the check-in answers), so
              switching to My Catalog or another tab must not throw the appointment away. */}
              <TabsContent
                value="health"
                {...(healthMounted ? { forceMount: true as const } : {})}
                className="data-[state=inactive]:hidden"
              >
                <Health
                  startView={
                    openExpert || search.view === "expert" || search.bought === "expert"
                      ? "expert"
                      : healthView
                  }
                  onExpertPicked={() => {
                    setHealthView("expert");
                    setOpenExpert(true);
                  }}
                  justPaid={search.bought === "expert"}
                  canCatalog={canCatalog}
                  onFix={() => setTab("catalog")}
                  onFixField={fixInCatalog}
                  onAuditFrom={auditFrom}
                  focusSong={search.song}
                  openReport={search.report === "yes"}
                  onAddSong={(newTitle, artist) => {
                    setCatalogFix({ newTitle, artist, nonce: Date.now() });
                    setTab("catalog");
                  }}
                  onEmbed={() => setTab("embed")}
                  userId={user.id}
                  purchases={purchases}
                  canUtility={canCollect}
                  onUpgrade={upgrade}
                  onSplitSheet={(id) => {
                    setSplitTrackId(id);
                    setTab("splits");
                  }}
                  onReportReady={routeFreeReportToJournal}
                  start={healthStart}
                />
              </TabsContent>
              {/* One mounted Studio, kept while the tab is on (founder, 2026-12-12): the header tab's menu moves it
                  between rooms, shelves and "+ List a Beat", so a change of room never reloads the book. */}
              <TabsContent value="journal-journal" forceMount className={tab === "journal" ? "" : "hidden"}>
                <StudioRoom
                  userId={user.id}
                  onUpgrade={upgrade}
                  onHubChange={setStudioHub}
                  hub={studioRoom}
                  onHub={goStudio}
                  beatMode={studioMode}
                  setBeatMode={setStudioMode}
                  listTick={listBeatTick}
                  onListed={() => setListBeatTick(0)}
                />
              </TabsContent>
              <TabsContent value="learn">
                <Learn
                  userId={user.id}
                  unlocked={hasTier(tier, "management")}
                  onUpgrade={upgrade}
                  onOpen={(link) => {
                    if (link.where === "profile") setProfileOpen(true);
                    else if (
                      link.where === "catalog" ||
                      link.where === "health" ||
                      link.where === "splits"
                    )
                      setTab(link.where);
                  }}
                />
              </TabsContent>
              <TabsContent value="pdf">
                {hasTier(tier, "management") ? (
                  <PdfTools
                    canEmail={false}
                    canSave={false}
                    title="Fill, sign and download a PDF"
                  />
                ) : (
                  <PlusLock
                    title="PDF Fill & Sign starts with Catalog Management"
                    onQuickCheck={openQuickCheck}
                    onUpgrade={upgrade}
                  />
                )}
              </TabsContent>
              <TabsContent value="support">
                <SupportCenter userId={user.id} openTicketId={search.ticket} />
              </TabsContent>
            </Tabs>
          </TourFrame>
          </div>
        </main>
      </div>
    </WorkspaceRemindersProvider>
  );
}

function PlusLock({
  title,
  onQuickCheck,
  onUpgrade,
}: {
  title: string;
  onQuickCheck: () => void;
  onUpgrade: () => void;
}) {
  return (
    <UpgradeLock
      title={title}
      tier="plus"
      onUpgrade={onUpgrade}
      free={{ label: "Run a free Royalty Health Check", onClick: onQuickCheck }}
      text="Embed your credits into every master, keep your catalog, masters, art and lyrics in one place, and generate split sheets."
    />
  );
}

/**
 * Studio Mode: the workspace's dark theme for long sessions, on by default and remembered per browser. The class
 * goes on <html> so dialogs and menus (rendered outside the page) match; leaving the workspace removes it.
 */
function useStudioMode() {
  // Starts on (matches the server render), then applies the saved choice once in the browser.
  const [on, setOn] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("cta.studioMode") === "off") setOn(false);
    } catch {
      /* storage blocked */
    }
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", on);
    try {
      localStorage.setItem("cta.studioMode", on ? "on" : "off");
    } catch {
      /* storage blocked */
    }
    return () => document.documentElement.classList.remove("dark");
  }, [on]);
  return { on, toggle: () => setOn((v) => !v) };
}

/** One on One Coaching stays hidden until there's a plan for it (founder, 2026-10-23). Set to true to bring it back. */
const SHOW_COACHING = false;

function Learn({
  userId,
  unlocked,
  onUpgrade,
  onOpen,
}: {
  userId: string;
  unlocked: boolean;
  onUpgrade: () => void;
  /** A checklist item's shortcut, so a blueprint can be worked from its own list (founder, 2026-11-06). */ onOpen: (
    link: GuideLink,
  ) => void;
}) {
  const [view, setView] = useState<"contracts" | "classes">("contracts");
  return (
    <div className="mt-6">
      {SHOW_COACHING && (
        <div className="inline-flex gap-1 rounded-lg bg-muted p-1">
          <Button
            size="sm"
            variant={view === "contracts" ? "default" : "ghost"}
            onClick={() => setView("contracts")}
          >
            <ScrollText className="h-4 w-4" />
            Contracts & Blueprints
          </Button>
          <Button
            size="sm"
            variant={view === "classes" ? "default" : "ghost"}
            onClick={() => setView("classes")}
          >
            <GraduationCap className="h-4 w-4" />
            One on One Coaching
          </Button>
        </div>
      )}
      {/* Contracts handles its own gating: blueprint guides are a preview for everyone, and contracts sent to you are always visible. */}
      {view === "contracts" || !SHOW_COACHING ? (
        <Contracts userId={userId} unlocked={unlocked} onUpgrade={onUpgrade} onOpen={onOpen} />
      ) : !unlocked ? (
        <UpgradeLock
          title="One on One Coaching"
          tier="management"
          onUpgrade={onUpgrade}
          text="Private sessions with a music business expert on your catalog, releases, royalties or deals."
        />
      ) : (
        <Coaching userId={userId} />
      )}
    </div>
  );
}

function PlansDialog({ tier, note }: { tier: Tier; note?: string | undefined }) {
  const buy = async (priceId: string) => {
    try {
      await openCheckout({ kind: "plan", priceId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Checkout could not open.");
    }
  };
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button id="plans-trigger" className="font-semibold">
          View Plans
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold">Choose your plan</DialogTitle>
        </DialogHeader>
        <PlanComparison
          currentTier={tier}
          note={note}
          action={(p) => planAction(p, { tier, onBuy: (id) => void buy(id), onSignup: () => {} })}
        />
      </DialogContent>
    </Dialog>
  );
}

/** One on One Coaching (was Masterclasses): a notify list until booking opens. Keeps the "masterclasses" interest key, so earlier sign-ups carry over. */
function Coaching({ userId }: { userId: string }) {
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  async function notifyMe() {
    setBusy(true);
    try {
      const { error } = await supabase
        .from("feature_interest" as never)
        .upsert({ user_id: userId, feature: "masterclasses" } as never, {
          onConflict: "user_id,feature",
          ignoreDuplicates: true,
        });
      if (error) {
        toast.error("Couldn't save that. Try again.");
        return;
      }
      setAsked(true);
      toast.success("You're on the list. We'll email you as soon as coaching opens.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save that. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-6 grid gap-6 md:grid-cols-2">
      <div className="rounded-2xl border border-border p-6">
        <GraduationCap className="h-8 w-8 text-primary" />
        <h2 className="mt-3 text-2xl font-bold">One on One Coaching</h2>
        <p className="mt-2 text-muted-foreground">
          A private video session with a music business expert, about your catalog, releases,
          royalties or deals.
        </p>
        <div className="mt-4 space-y-2">
          {(
            [
              ["30-minute session", "$25"],
              ["60-minute session", "$45"],
            ] as const
          ).map(([label, price]) => (
            <div key={label} className="flex items-center justify-between rounded-lg bg-muted p-4">
              <span className="font-semibold">{label}</span>
              <span className="text-xl font-bold text-primary">{price}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          Coaching sessions are being scheduled now. Join the list and we'll email you as soon as
          booking opens.
        </p>
        <Button className="mt-3 w-full" disabled={busy || asked} onClick={() => void notifyMe()}>
          {asked ? "You're on the list" : "Notify me when coaching opens"}
        </Button>
      </div>
    </div>
  );
}

function Health({
  startView,
  justPaid,
  canCatalog,
  onFix,
  onFixField,
  onAuditFrom,
  focusSong,
  openReport,
  onAddSong,
  onEmbed,
  userId,
  purchases,
  canUtility,
  onUpgrade,
  onSplitSheet,
  onReportReady,
  start,
  onExpertPicked,
}: {
  startView: "check" | "expert" | "utility";
  /** "Continue Expert Registration": the page moves to Expert Help, which the header tab's menu also offers. */
  onExpertPicked: () => void;
  justPaid: boolean;
  canCatalog: boolean;
  userId: string;
  purchases: Purchase[];
  canUtility: boolean;
  onUpgrade: () => void;
  onFix: () => void;
  onFixField: (trackId: string, field: string) => void;
  onAuditFrom: (
    from: "report" | "checklist",
    trackId: string,
    queue?: AuditSong[],
    detail?: string,
  ) => void;
  focusSong?: string | undefined;
  openReport: boolean;
  onAddSong: (title: string, artist?: string) => void;
  onEmbed: () => void;
  onSplitSheet: (trackId: string) => void;
  /** A free member's report just opened: the workspace moves them on to the Journal (founder, 2026-12-07). */
  onReportReady?: (() => void) | undefined;
  start?: HealthStart | undefined;
}) {
  // Three tools, one at a time. The header tab's own menu picks them now (founder, 2026-12-12), so the pill row that
  // used to stand here is gone; the page only draws the tool it is on.
  const view: "check" | "expert" | "utility" = start ? "check" : startView;
  return (
    <div className="mt-6 space-y-6">
      {view === "check" && (
        <RoyaltyHealthCheck
          userId={userId}
          canCatalog={canCatalog}
          canExport={canUtility}
          onUpgrade={onUpgrade}
          onFixField={onFixField}
          onAuditFrom={onAuditFrom}
          focusSong={focusSong}
          openReport={openReport}
          onEmbed={onEmbed}
          onSplitSheet={canCatalog ? onSplitSheet : undefined}
          {...(onReportReady ? { onReportReady } : {})}
          onExpert={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            onExpertPicked();
          }}
          start={start}
        />
      )}
      {view === "expert" && (
        <div id="expert-assistance">
          <ExpertAssistance
            userId={userId}
            purchases={purchases}
            justPaid={justPaid}
            onFix={onFixField}
            onCatalog={onFix}
            onAddSong={onAddSong}
          />
        </div>
      )}
      {view === "utility" && (
        <RoyaltyUtilitySuite unlocked={canUtility} onUpgrade={onUpgrade} userId={userId} />
      )}
    </div>
  );
}
