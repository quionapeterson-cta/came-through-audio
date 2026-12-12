import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { DollarSign, Headphones, Loader2, Music, Tag } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { BeatLeaseTermsDialog } from "@/components/BeatLeaseTerms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import {
  BEAT_PREVIEW_MISSING_DESCRIPTION,
  BEAT_PREVIEW_MISSING_TITLE,
  beatCoverUrl,
  beatShareDescription,
  beatShareTitle,
  beatShareUrlFor,
} from "@/lib/beat-preview";
import { formatCents, type BeatTier } from "@/lib/journal";
import { BEAT_LEASE_TERMS, beatTierOffers } from "@/lib/beat-lease-terms";
import { MIN_OFFER_CENTS, offerStatusLabel, type BeatOfferStatus } from "@/lib/beat-offers";
import {
  cardOnFile,
  confirmBeatOrder,
  getPublicBeat,
  listOffersIMade,
  offerBeatLicense,
  payAcceptedOffer,
  startCardSetup,
  withdrawBeatLicenseOffer,
} from "@/lib/journal.functions";

type CardOnFile = { brand: string | null; last4: string | null };

type Beat = NonNullable<Awaited<ReturnType<typeof getPublicBeat>>>;

export const Route = createFileRoute("/beat/$slug")({
  /**
   * The beat is read before the page renders, so the browser tab, a DM's preview card and the page itself all carry
   * the same title, description and cover — a crawler reads the served HTML and never runs the page's JavaScript
   * (founder, 2026-12-07).
   */
  loader: async ({ params }) => {
    const beat = (await getPublicBeat({ data: { slug: params.slug } })) as Beat | null;
    if (!beat) return { beat: null, share: null };
    const shareSlug = beat.slug || params.slug;
    return {
      beat,
      share: {
        title: beatShareTitle(beat),
        description: beatShareDescription(beat),
        image: beatCoverUrl(shareSlug, !!beat.coverUrl),
        url: beatShareUrlFor(shareSlug),
      },
    };
  },
  head: ({ loaderData }) => {
    const share = loaderData?.share ?? null;
    if (!share) {
      return {
        meta: [
          { title: BEAT_PREVIEW_MISSING_TITLE },
          { name: "description", content: BEAT_PREVIEW_MISSING_DESCRIPTION },
          { property: "og:title", content: BEAT_PREVIEW_MISSING_TITLE },
          { property: "og:description", content: BEAT_PREVIEW_MISSING_DESCRIPTION },
          { name: "twitter:card", content: "summary" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const imageTags = share.image
      ? [
          { property: "og:image", content: share.image },
          { property: "og:image:alt", content: `${share.title} cover art` },
          { name: "twitter:image", content: share.image },
        ]
      : [];
    return {
      meta: [
        { title: `${share.title} — Came Through Audio` },
        { name: "description", content: share.description },
        { property: "og:site_name", content: "Came Through Audio" },
        { property: "og:title", content: share.title },
        { property: "og:description", content: share.description },
        { property: "og:url", content: share.url },
        // A card with no picture asks for the small layout, so the text is not shown beside an empty box.
        { name: "twitter:card", content: share.image ? "summary_large_image" : "summary" },
        { name: "twitter:title", content: share.title },
        { name: "twitter:description", content: share.description },
        ...imageTags,
      ],
    };
  },
  component: PublicBeatPage,
});

/**
 * One beat's own page (founder, 2026-12-07): a signed-out visitor hears the preview and sees its prices, and signs in
 * to license it. Nothing else about the producer or the store is exposed here.
 */
function PublicBeatPage() {
  const { slug } = Route.useParams();
  const { beat } = Route.useLoaderData();
  const { user, loading } = useAuth();
  // The direct-charge checkout returns here (founder, 2026-12-08), so the page says how it ended instead of leaving the
  // buyer to guess. The card fee and the download live in the journal; this is the answer to the tap.
  const [checkout, setCheckout] = useState<"success" | "cancelled" | null>(null);
  // The order the return names, and whether this page has already asked Stripe about it. A payment is confirmed from
  // here as well as from the Connect webhook (founder, 2026-12-09): the buyer is on the page the moment they paid, and
  // their downloads must not wait on an event that may land late.
  const returnedOrder = useRef<{ orderId: string; sessionId: string | null } | null>(null);
  const confirmTried = useRef(false);
  const [confirmed, setConfirmed] = useState(false);
  // Stripe answered, and the answer was not "paid": the banner says so instead of claiming the checkout went through.
  const [confirmRefused, setConfirmRefused] = useState(false);
  const fnConfirm = useServerFn(confirmBeatOrder);
  useEffect(() => {
    const url = new URL(window.location.href);
    const status = url.searchParams.get("checkout");
    if (status !== "success" && status !== "cancelled") return;
    setCheckout(status);
    const orderId = url.searchParams.get("order");
    if (status === "success" && orderId)
      returnedOrder.current = { orderId, sessionId: url.searchParams.get("session_id") };
    url.searchParams.delete("checkout");
    url.searchParams.delete("order");
    url.searchParams.delete("session_id");
    window.history.replaceState({}, "", url.toString());
  }, []);
  // The confirmation waits until the page knows who is signed in, because only the order's own buyer can mark it paid.
  useEffect(() => {
    const returned = returnedOrder.current;
    if (!returned || loading || !user || confirmTried.current) return;
    confirmTried.current = true;
    void fnConfirm({
      data: returned.sessionId
        ? { orderId: returned.orderId, sessionId: returned.sessionId }
        : { orderId: returned.orderId },
    })
      .then((result) => {
        if (!result.paid) return setConfirmRefused(true);
        setConfirmed(true);
        toast.success("Payment confirmed. Your license and downloads are in your journal.");
      })
      // The webhook records the same payment, so a refusal here is not a lost purchase: the banner still explains it.
      .catch(() => setConfirmRefused(true));
  }, [user?.id, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  // Which lease's terms are open, so a buyer can read what they are paying for before signing in (founder, 2026-12-07).
  const [termsTier, setTermsTier] = useState<BeatTier | null>(null);
  // A buyer can name their own price instead of paying the listed one (founder, 2026-12-07); the producer answers it.
  const [offerOpen, setOfferOpen] = useState(false);
  const [myOffers, setMyOffers] = useState<OfferRow[]>([]);
  const fnMine = useServerFn(listOffersIMade);
  const fnWithdraw = useServerFn(withdrawBeatLicenseOffer);
  const fnCard = useServerFn(cardOnFile);
  const fnPay = useServerFn(payAcceptedOffer);
  // A card is saved before an offer (founder, 2026-12-07): the acceptance charges it, so the offer form waits for one.
  const [card, setCard] = useState<CardOnFile | null>(null);
  const loadCard = async () => {
    if (!user) return setCard(null);
    try {
      setCard(await fnCard());
    } catch {
      setCard(null);
    }
  };
  useEffect(() => {
    void loadCard();
    // Returning from Stripe's setup checkout lands with ?card=saved; the row exists by then.
    if (new URLSearchParams(window.location.search).get("card") === "saved") {
      toast.success("Card saved. You can make an offer now.");
      const url = new URL(window.location.href);
      url.searchParams.delete("card");
      window.history.replaceState({}, "", url.toString());
    }
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadMyOffers = async () => {
    if (!user || !beat) return setMyOffers([]);
    try {
      const rows = await fnMine();
      setMyOffers(rows.filter((row) => row.beat_id === beat.id));
    } catch {
      // A buyer with no offers reads an empty list; a read failure must not break the beat page.
    }
  };
  useEffect(() => {
    void loadMyOffers();
  }, [user?.id, beat?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const withdrawOffer = async (id: string) => {
    try {
      await fnWithdraw({ data: { id } });
      toast.success("Offer withdrawn.");
      await loadMyOffers();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't withdraw that offer.");
    }
  };

  const payOffer = async (offerId: string) => {
    try {
      const result = await fnPay({ data: { offerId } });
      if (result.paid)
        toast.success("That offer is already paid — the downloads are in your journal.");
      else if (result.url) window.location.assign(result.url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't open that payment.");
    }
  };

  const next = `/beat/${encodeURIComponent(slug)}`;
  const offers = beat ? beatTierOffers(beat) : [];
  const openTerms = offers.find((offer) => offer.tier === termsTier) ?? null;
  const meta = beat
    ? [beat.musicalKey, beat.bpm ? `${beat.bpm} BPM` : "", beat.genre].filter(Boolean).join(" · ")
    : "";

  return (
    <main className="min-h-screen bg-[#0b0b0b] px-4 py-10 text-[#E5E4E2] sm:py-14">
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex justify-center">
          <BrandLogo />
        </div>

        {!beat ? (
          <div className="mt-10 rounded-3xl border border-[#FFD700]/30 bg-[#111] p-6 text-center sm:p-9">
            <h1 className="text-2xl font-black">This beat isn't public</h1>
            <p className="mt-2 text-sm text-[#E5E4E2]/70">
              The producer hasn't shared it, or the link is older than the listing.
            </p>
            <Link to="/" className="mt-6 inline-block">
              <Button variant="outline">Back to Came Through Audio</Button>
            </Link>
          </div>
        ) : (
          <div className="mt-8 overflow-hidden rounded-3xl border border-[#FFD700]/25 bg-[#111] shadow-2xl">
            {beat.coverUrl ? (
              <img
                src={beat.coverUrl}
                alt=""
                className="aspect-[16/9] w-full object-cover"
                loading="lazy"
              />
            ) : (
              <div className="grid aspect-[16/9] w-full place-items-center bg-gradient-to-br from-[#004AAD]/40 via-[#111] to-[#FFD700]/20">
                <Music className="h-10 w-10 text-[#FFD700]" />
              </div>
            )}
            <div className="p-5 sm:p-8">
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#FFD700]">
                Beat for license
              </p>
              <h1 className="mt-2 text-2xl font-black leading-tight sm:text-3xl">{beat.title}</h1>
              <p className="mt-1 text-sm text-[#E5E4E2]/70">
                {beat.producerName ? <span className="text-[#E5E4E2]/50">Prod. by</span> : null}{" "}
                {beat.producerName ? <span className="font-semibold text-white">{beat.producerName}</span> : null}
                {meta ? ` · ${meta}` : ""}
              </p>

              {checkout ? (
                <p
                  role="status"
                  className={
                    checkout === "success"
                      ? "mt-4 rounded-xl border border-[#004AAD]/60 bg-[#004AAD]/15 px-3 py-2 text-sm text-white"
                      : "mt-4 rounded-xl border border-white/15 px-3 py-2 text-sm text-[#E5E4E2]/70"
                  }
                >
                  {checkout === "cancelled"
                    ? "Checkout was cancelled and nothing was charged. The beat is still here when you're ready."
                    : confirmed
                      ? "Payment confirmed. Stripe pays the producer directly, and your licence and downloads are in your journal and your email."
                      : confirmRefused
                        ? "Stripe has not confirmed this payment yet. If the card was charged, your licence and downloads unlock in your journal as soon as Stripe reports it."
                        : "Stripe is confirming your payment. Your licence and downloads appear in your journal as soon as it clears."}
                </p>
              ) : null}

              <div className="mt-5 rounded-2xl border border-white/10 p-3">
                {beat.previewUrl ? (
                  <audio
                    controls
                    src={beat.previewUrl}
                    className="h-10 w-full"
                    preload="metadata"
                  />
                ) : (
                  <p className="text-sm text-[#E5E4E2]/60">No preview uploaded.</p>
                )}
                {beat.taggedPreview ? (
                  <p className="mt-2 flex items-center gap-1 text-[11px] text-[#E5E4E2]/50">
                    <Tag className="h-3 w-3" /> Tagged preview · the license carries the untagged
                    master
                  </p>
                ) : null}
              </div>

              {/* Every lease is a button that opens its terms. An available one is gold and says so; a tier the
                  producer did not price (or priced under the checkout's $1 floor) is greyed out, never "$0.00". */}
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {offers.map((offer) => {
                  const terms = BEAT_LEASE_TERMS[offer.tier];
                  return (
                    <button
                      key={offer.tier}
                      type="button"
                      disabled={!offer.available}
                      aria-haspopup="dialog"
                      aria-label={
                        offer.available
                          ? `${terms.name} — ${formatCents(offer.cents!)} — see the lease terms`
                          : `${terms.name} — unavailable`
                      }
                      onClick={() => offer.available && setTermsTier(offer.tier)}
                      className={
                        offer.available
                          ? "rounded-xl border border-[#FFD700]/50 bg-[#FFD700]/[0.07] px-3 py-2 text-center transition hover:border-[#FFD700] hover:bg-[#FFD700]/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
                          : "cursor-not-allowed rounded-xl border border-dashed border-white/10 px-3 py-2 text-center opacity-45"
                      }
                    >
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E5E4E2]/50">
                        {terms.name.replace(" lease", "")}
                      </p>
                      <p className="text-lg font-black text-[#FFD700]">
                        {offer.available ? formatCents(offer.cents!) : "—"}
                      </p>
                      <p
                        className={
                          offer.available
                            ? "mt-0.5 text-[10px] font-semibold text-[#FFD700]"
                            : "mt-0.5 text-[10px] font-semibold text-[#E5E4E2]/50"
                        }
                      >
                        {offer.available ? "Available · terms" : "Not offered"}
                      </p>
                    </button>
                  );
                })}
              </div>

              {loading ? (
                <div className="mt-5 flex justify-center">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : user ? (
                <div className="mt-5 space-y-2">
                  <Link
                    to="/workspace"
                    search={{ tab: "journal", journal: "beats", beat: beat.id }}
                    className="block"
                  >
                    <Button className="w-full bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
                      <Headphones className="h-4 w-4" /> Open the beat in your journal
                    </Button>
                  </Link>
                  <Button
                    variant="outline"
                    className="w-full border-[#FFD700]/40 bg-transparent text-[#FFD700] hover:bg-[#FFD700]/10 hover:text-[#FFD700]"
                    onClick={() => setOfferOpen(true)}
                  >
                    <DollarSign className="h-4 w-4" /> Make an offer for a license
                  </Button>
                  {myOffers.length ? (
                    <ul className="space-y-1 rounded-xl border border-white/10 p-3 text-xs">
                      {myOffers.map((offer) => (
                        <li
                          key={offer.id}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span>
                            {offer.license_tier.replace(/_/g, " ")} ·{" "}
                            {formatCents(offer.amount_cents)} ·{" "}
                            <span className="text-[#E5E4E2]/60">
                              {offerStatusLabel(offer.status as BeatOfferStatus)}
                            </span>
                          </span>
                          {offer.status === "pending" ? (
                            <button
                              type="button"
                              className="font-semibold text-[#FFD700] underline underline-offset-2"
                              onClick={() => void withdrawOffer(offer.id)}
                            >
                              Withdraw
                            </button>
                          ) : offer.status === "accepted" ? (
                            <button
                              type="button"
                              className="font-semibold text-[#FFD700] underline underline-offset-2"
                              onClick={() => void payOffer(offer.id)}
                            >
                              Pay now
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : (
                <Link to="/login" search={{ next }} className="mt-5 block">
                  <Button className="w-full bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
                    Create a free account to license this beat
                  </Button>
                </Link>
              )}
              <p className="mt-3 text-center text-[11px] text-[#E5E4E2]/50">
                The license is issued in your legal name with your PRO and IPI.
              </p>
            </div>
          </div>
        )}
        {beat ? (
          <MakeOfferDialog
            beat={beat}
            offers={offers}
            card={card}
            open={offerOpen}
            onClose={() => setOfferOpen(false)}
            onMade={async () => {
              setOfferOpen(false);
              await loadMyOffers();
            }}
          />
        ) : null}
        {beat ? (
          <BeatLeaseTermsDialog
            terms={openTerms ? BEAT_LEASE_TERMS[openTerms.tier] : null}
            priceCents={openTerms?.cents ?? 0}
            beatTitle={beat.title}
            beatId={beat.id}
            signedIn={!!user}
            next={next}
            onClose={() => setTermsTier(null)}
          />
        ) : null}
      </div>
    </main>
  );
}

/** One offer as this page reads it: the offer row the server returns, with the beat title joined on. */
type OfferRow = {
  id: string;
  beat_id: string;
  license_tier: string;
  amount_cents: number;
  status: string;
};

/**
 * A buyer names their own price for a licence (founder, 2026-12-07). An offer is not a sale: it waits on the producer,
 * and only their acceptance opens the ordinary checkout at the offered amount. Nothing here can charge a card.
 */
function MakeOfferDialog({
  beat,
  offers,
  card,
  open,
  onClose,
  onMade,
}: {
  beat: Beat;
  offers: ReturnType<typeof beatTierOffers>;
  card: CardOnFile | null;
  open: boolean;
  onClose: () => void;
  onMade: () => Promise<void>;
}) {
  const fn = useServerFn(offerBeatLicense);
  const available = offers.filter((offer) => offer.available);
  const [tier, setTier] = useState<BeatTier>(available[0]?.tier ?? "non_exclusive");
  const [amount, setAmount] = useState("");
  const [legalName, setLegalName] = useState("");
  const [pro, setPro] = useState("");
  const [ipi, setIpi] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fnSetup = useServerFn(startCardSetup);
  const addCard = async () => {
    setError(null);
    setBusy(true);
    try {
      const { url } = await fnSetup();
      window.location.assign(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open card setup.");
      setBusy(false);
    }
  };

  const submit = () => {
    if (!card) {
      setError("Add a card first — acceptance charges it automatically.");
      return;
    }
    const dollars = Number(amount);
    const cents = Math.round(dollars * 100);
    if (!Number.isFinite(dollars) || cents < MIN_OFFER_CENTS) {
      setError("Name an offer of at least $1.");
      return;
    }
    if (!legalName.trim()) {
      setError("Add your legal name — it goes on the license.");
      return;
    }
    setError(null);
    setBusy(true);
    void fn({
      data: {
        beatId: beat.id,
        tier,
        amountCents: cents,
        legalName,
        pro,
        ipi,
        message,
      },
    })
      .then(async () => {
        toast.success(`Offer sent to ${beat.producerName}.`);
        await onMade();
        setAmount("");
        setMessage("");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't send that offer."))
      .finally(() => setBusy(false));
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-[#FFD700]/25 bg-[#111] text-[#E5E4E2] sm:max-w-md">
        <DialogHeader>
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#FFD700]">
            Make an offer
          </p>
          <DialogTitle className="text-left text-xl font-black text-[#E5E4E2]">
            {beat.title}
          </DialogTitle>
          <DialogDescription className="text-left text-[#E5E4E2]/70">
            Name the price you want to pay for one license. {beat.producerName} accepts or declines
            it; if they accept, the card on file is charged and the beat unlocks at once. If the
            card needs you, they email you a secure link to finish.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="text-[#E5E4E2]/80">License</Label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as BeatTier)}
              className="mt-1 w-full rounded-md border border-white/15 bg-[#0b0b0b] px-3 py-2 text-sm text-[#E5E4E2]"
            >
              {available.map((offer) => (
                <option key={offer.tier} value={offer.tier}>
                  {BEAT_LEASE_TERMS[offer.tier].name} · listed {formatCents(offer.cents!)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label className="text-[#E5E4E2]/80">Your offer (USD)</Label>
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="25.00"
              className="mt-1 border-white/15 bg-[#0b0b0b] text-[#E5E4E2]"
            />
            <p className="mt-1 text-[11px] text-[#E5E4E2]/50">Minimum $1. Whole cents only.</p>
          </div>
          <div>
            <Label className="text-[#E5E4E2]/80">Legal name</Label>
            <Input
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              className="mt-1 border-white/15 bg-[#0b0b0b] text-[#E5E4E2]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-[#E5E4E2]/80">PRO</Label>
              <Input
                value={pro}
                onChange={(e) => setPro(e.target.value)}
                placeholder="BMI"
                className="mt-1 border-white/15 bg-[#0b0b0b] text-[#E5E4E2]"
              />
            </div>
            <div>
              <Label className="text-[#E5E4E2]/80">IPI</Label>
              <Input
                value={ipi}
                onChange={(e) => setIpi(e.target.value)}
                className="mt-1 border-white/15 bg-[#0b0b0b] text-[#E5E4E2]"
              />
            </div>
          </div>
          <div>
            <Label className="text-[#E5E4E2]/80">Note to the producer (optional)</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={500}
              className="mt-1 border-white/15 bg-[#0b0b0b] text-[#E5E4E2]"
            />
          </div>
          {card ? (
            <p className="rounded-lg border border-white/10 px-3 py-2 text-xs text-[#E5E4E2]/70">
              Card on file: {card.brand ?? "Card"} •••• {card.last4 ?? "----"} — an accepted offer
              charges it straight away.
            </p>
          ) : (
            <div className="rounded-lg border border-[#FFD700]/30 bg-[#FFD700]/5 p-3">
              <p className="text-xs text-[#E5E4E2]/80">
                Add a card before you make an offer. If {beat.producerName} accepts, the card is
                charged at your offer and the beat unlocks immediately.
              </p>
              <Button
                className="mt-2 w-full bg-[#FFD700] text-black hover:bg-[#FFD700]/90"
                disabled={busy}
                onClick={() => void addCard()}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <DollarSign className="h-4 w-4" />
                )}{" "}
                Add a card
              </Button>
            </div>
          )}
          {error ? (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          ) : null}
          <Button
            className="w-full bg-[#004AAD] text-white hover:bg-[#004AAD]/90"
            disabled={busy || !available.length || !card}
            onClick={submit}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <DollarSign className="h-4 w-4" />
            )}{" "}
            Send offer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
