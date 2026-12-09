import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Gift, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { SignupCard } from "@/components/SignupCard";
import { FirstRunSetup } from "@/components/FirstRunSetup";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { myLaunchGift, redeemLaunchGift, type MyLaunchGift } from "@/lib/launch-gift.functions";

export const Route = createFileRoute("/launch-gift")({
  head: () => ({
    meta: [
      { title: "Your Launch Gift — Came Through Audio" },
      {
        name: "description",
        content:
          "The free catalog gift included with the Photo, Video & Testimonial Release you signed.",
      },
      { property: "og:title", content: "Your launch gift is waiting" },
      {
        property: "og:description",
        content:
          "The catalog gift your release promises, free. Start it whenever you're ready — it begins that day.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LaunchGiftPage,
});

const day = (d: string) =>
  new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

/**
 * Where a release signer starts their launch gift (founder, 2026-12-04): the plan and length their own release promises
 * — three months of Catalog Management, or the shorter term a release names (founder, 2026-12-07: a 30-day Catalog Plus
 * account for the release signed by DrewStarproductions@gmail.com). Signing reserves it, launch day emails it, and the
 * signer starts it here; the clock begins on that press, so someone who comes back later still gets the whole gift. The
 * gift is matched to the account by the email the release was signed with, so the page only ever shows someone their
 * own.
 */
function LaunchGiftPage() {
  const { user, loading } = useAuth();
  const read = useServerFn(myLaunchGift);
  const claim = useServerFn(redeemLaunchGift);
  // undefined while reading, null when this account has no signed release.
  const [gift, setGift] = useState<MyLaunchGift | null>();
  const [busy, setBusy] = useState(false);

  const load = () => {
    setGift(undefined);
    read()
      .then(setGift)
      .catch(() => setGift(null));
  };
  useEffect(() => {
    if (loading) return;
    if (!user) {
      setGift(null);
      return;
    }
    load();
  }, [user?.id, loading]);

  const start = async () => {
    setBusy(true);
    try {
      const r = await claim();
      toast.success(`Your free launch gift is active through ${day(r.endsAt)}.`);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The gift couldn't be started.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-ink text-ink-foreground">
      {/* A signer who just created an account stays on this page, so the setup walkthrough opens here. */}
      <FirstRunSetup userId={user?.id} />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <BrandLogo />
        <Link
          to="/plans"
          className="text-sm font-semibold text-ink-muted hover:text-ink-foreground"
        >
          See the plans
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-16">
        <div className="space-y-6">
          <div className="rounded-2xl border border-ink-border bg-ink p-6">
            <p className="text-xs font-bold uppercase tracking-[2px] text-brand-electric">
              Your launch gift
            </p>
            {/* Until the signer's own release loads, the page says nothing about a plan or a length: a 30-day signer
             * must never read "3 months" while the lookup is still running (founder, 2026-12-07). */}
            <h1 className="mt-2 text-3xl font-bold">
              {gift?.endsAt
                ? `Your free ${gift.label} of ${gift.plan} are running`
                : gift
                  ? `${gift.label} of ${gift.plan}, free`
                  : "Your free launch gift"}
            </h1>
            <p className="mt-3 text-sm text-ink-muted">
              You signed our Photo, Video &amp; Testimonial Release, and its launch-gift section
              includes free catalog access.{" "}
              <b className="text-ink-foreground">Nothing is counting down yet</b>: the gift begins
              the day you start it here, on the account that uses the email you signed with. If your
              account isn't there yet, create it with that address and start it then.
            </p>
            {gift ? (
              <p className="mt-2 text-sm font-semibold">
                Your release promises {gift.label} of {gift.plan}.
              </p>
            ) : null}
            <p className="mt-3 text-sm">
              <Gift className="mr-1 inline h-4 w-4 align-[-2px] text-brand-electric" />
              {gift
                ? `${gift.plan} unlocks your catalog, metadata embedding, your master vault, contracts and blueprints. It ends on its own after ${gift.label}, and you won't be charged.`
                : "The catalog plan unlocks your catalog, metadata embedding, your master vault, contracts and blueprints. It ends on its own after its term, and you won't be charged."}
            </p>
            {gift && (
              <p className="mt-2 text-xs text-ink-muted">
                Signed {day(gift.signedAt)} · {gift.contractTitle}
              </p>
            )}
          </div>

          {loading ? (
            <p className="flex items-center gap-2 text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking your session…
            </p>
          ) : !user ? (
            <div className="space-y-3">
              <p className="text-sm text-ink-muted">
                Sign in or sign up free with the email you signed the release with — the gift is
                tied to that address, and it waits for you until you start it.
              </p>
              <SignupCard returnPath="/launch-gift" onAuthed={load} />
            </div>
          ) : gift === undefined ? (
            <p className="flex items-center gap-2 text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" />
              Looking for your release…
            </p>
          ) : !gift ? (
            <div className="rounded-2xl border border-ink-border bg-ink p-6">
              <p className="text-sm text-ink-muted">
                We couldn't find a Photo, Video &amp; Testimonial Release signed with{" "}
                <b className="text-ink-foreground">{user.email}</b>. The gift only matches the inbox
                the release was sent to.
              </p>
              <Button
                variant="outline"
                className="mt-3 text-ink"
                onClick={() => void supabase.auth.signOut().then(load)}
              >
                Sign in with another email
              </Button>
            </div>
          ) : gift.endsAt ? (
            <div className="rounded-2xl border border-brand-electric/40 bg-brand-electric/10 p-6">
              <p className="flex items-center gap-2 font-bold">
                <Check className="h-4 w-4 text-brand-electric" />
                Active through {day(gift.endsAt)}
              </p>
              <p className="mt-2 text-sm text-ink-muted">
                Everything in {gift.plan} is open. When it ends you keep your catalog, songs and
                splits; only the paid tools close.
              </p>
              <Button asChild className="mt-4">
                <Link to="/workspace">Open my workspace</Link>
              </Button>
            </div>
          ) : (
            <div className="rounded-2xl border border-ink-border bg-ink p-6">
              <p className="text-sm">Signed in as {user.email}.</p>
              <Button className="mt-3" disabled={busy} onClick={() => void start()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />}
                Start my free {gift.label}
              </Button>
              <p className="mt-2 text-xs text-ink-muted">
                This starts today and runs for {gift.label}. Claim it whenever you like.
              </p>
            </div>
          )}

          <p className="flex items-start gap-2 text-xs text-ink-muted">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-electric" />
            Your name, songs and splits are always yours. The gift only decides which tools are open
            for its term.
          </p>
        </div>
      </main>
    </div>
  );
}
