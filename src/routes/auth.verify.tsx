import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { authLanding, verifyVerdict, type AuthLinkKind } from "@/lib/auth-links";

export const Route = createFileRoute("/auth/verify")({
  // The session this makes lives in the browser, so there is nothing for the server to render.
  ssr: false,
  head: () => ({
    meta: [
      { title: "Opening your link — Came Through Audio" },
      { name: "description", content: "Finishing the link from your Came Through Audio email." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VerifyLink,
});

/**
 * Where a reset, invite, sign-up or email-change link lands (founder, 2026-12-04). The token arrives here, on our own
 * address, instead of on the auth provider's: this page exchanges it for a session, then hands over to `/reset-password`
 * to choose a new password, to `/verified` for a confirmed new account, or to `/profile` for a changed address.
 */
function VerifyLink() {
  const [failed, setFailed] = useState(false);
  // A change of address confirmed from one side only: the provider sends no session until the other side is opened too.
  const [half, setHalf] = useState(false);
  // A confirmed address finishes on /verified, so a dead confirmation link goes back to the log-in page instead of asking
  // for a password the member never had.
  const [kind, setKind] = useState<AuthLinkKind>("recovery");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token_hash") ?? "";
    const type = params.get("type");
    const linkKind: AuthLinkKind =
      type === "invite"
        ? "invite"
        : type === "signup"
          ? "signup"
          : type === "email_change"
            ? "email_change"
            : "recovery";
    setKind(linkKind);
    const landing = authLanding(linkKind, params.get("next") ?? undefined);
    if (!token) {
      setFailed(true);
      return;
    }
    let active = true;
    supabase.auth
      .verifyOtp({ token_hash: token, type: linkKind })
      .then(({ data, error }) => {
        if (!active) return;
        // A change of address confirmed from one side comes back with no session, which is a step forward rather
        // than a dead link; every other answer is read the same way the page always read it (2026-12-05).
        const verdict = verifyVerdict(linkKind, {
          failed: Boolean(error),
          hasSession: Boolean(data.session),
        });
        if (verdict === "open") window.location.replace(landing);
        else if (verdict === "half") setHalf(true);
        // A used or expired token is the same story as no token: ask for a fresh link.
        else setFailed(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-ink text-ink-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <BrandLogo />
        <Link to="/" className="text-sm font-semibold text-ink-muted hover:text-primary">
          Home
        </Link>
      </header>
      <main className="mx-auto max-w-md px-4 py-10 sm:px-6">
        <div className="rounded-2xl bg-background p-8 text-foreground shadow-2xl">
          {half ? (
            <div className="space-y-3">
              <h1 className="text-2xl font-bold">Confirmed on this address</h1>
              <p className="text-muted-foreground">
                One step left: open the other link we emailed to finish moving your sign-in email.
                Nothing changes until both addresses are confirmed.
              </p>
              <Button asChild className="h-11 w-full text-base font-semibold">
                <Link to="/profile">Back to Profile</Link>
              </Button>
            </div>
          ) : failed ? (
            <div className="space-y-3">
              <h1 className="text-2xl font-bold">This link has expired</h1>
              <p className="text-muted-foreground">
                Links work once and expire after an hour. Enter your email and we&apos;ll send a
                fresh one.
              </p>
              <Button asChild className="h-11 w-full text-base font-semibold">
                {kind === "signup" ? (
                  <Link to="/login">Log in and send it again</Link>
                ) : kind === "email_change" ? (
                  <Link to="/profile">Start the change again</Link>
                ) : (
                  <Link to="/reset-password">Get a new link</Link>
                )}
              </Button>
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <span
                className="mx-auto block h-8 w-8 animate-spin rounded-full border-2 border-primary/25 border-t-primary"
                aria-hidden
              />
              <h1 className="text-2xl font-bold">Opening your link</h1>
              <p className="text-muted-foreground">One moment — your account is opening.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
