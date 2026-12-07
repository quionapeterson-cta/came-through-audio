import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { BrandLogo } from "@/components/BrandLogo";
import { MARK_BOX, MARK_TUCK } from "@/components/BrandLockup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { forgetLoginEmail, lastLoginEmail, rememberLoginEmail } from "@/lib/login-memory";
import { sendPasswordResetEmail, sendSignupConfirmation } from "@/lib/auth-emails.functions";
import { emailNeedsConfirmation } from "@/lib/auth-links";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { GoogleButton } from "@/components/GoogleButton";
import { usePrelaunchGuard } from "@/hooks/usePrelaunchGuard";

export const Route = createFileRoute("/login")({
  // Signing in is a browser session, so there is nothing to render on the server.
  ssr: false,
  head: () => ({
    meta: [
      { title: "Log in — Came Through Audio" },
      { name: "description", content: "Log in to your Came Through Audio workspace." },
      { property: "og:title", content: "Log in — Came Through Audio" },
      { property: "og:description", content: "Log in to your Came Through Audio workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Login,
});

/**
 * The dedicated log-in page (founder, 2026-11-05). A returning member lands here from "Log in" anywhere on the site,
 * finds the address they last used already filled in, and types only a password. The homepage box stays the sign-up
 * path for new members; this page is the one that never mixes the two.
 */
function Login() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [email, setEmail] = useState("");
  // True when the address came from this browser, not from typing: it changes the wording and offers "Use a different account".
  const [remembered, setRemembered] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  // The address exists but was never confirmed: the provider's own answer is "Email not confirmed", which tells a member
  // nothing and offers no way forward (founder, 2026-12-07).
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  // Google opens an account on the first visit, so it waits with the sign-up form until launch (founder, 2026-11-20).
  const guard = usePrelaunchGuard();
  // A page that sent someone here to buy or sign something passes ?next=: once the session exists they go back to it,
  // instead of landing in the workspace and having to find the beat again (founder, 2026-12-07).
  const [nextPath] = useState(() =>
    safeRedirectPath(new URLSearchParams(window.location.search).get("next"), "/workspace"),
  );

  useEffect(() => {
    const saved = lastLoginEmail();
    if (!saved) return;
    setEmail(saved);
    setRemembered(true);
    // The cursor starts where the work is: a returning member only has a password to type.
    passwordRef.current?.focus();
  }, []);

  // Already signed in (a bookmark, or a second tab): go straight to the workspace.
  useEffect(() => {
    if (loading || !user) return;
    if (nextPath !== "/workspace") window.location.replace(nextPath);
    else navigate({ to: "/workspace", search: { tab: undefined }, replace: true });
  }, [loading, user, navigate, nextPath]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNeedsConfirm(false);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      rememberLoginEmail(email);
      // The effect above takes the member on once the session is in hand. Navigating here as well fired a second
      // navigation over the first, and the workspace could be left asking for the password again (founder, 2026-12-06).
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (emailNeedsConfirmation(message)) {
        setNeedsConfirm(true);
        toast.error("Confirm your email first — the link is in your inbox.");
      } else {
        toast.error(message || "Couldn't log in. Check your email and password.");
      }
    } finally {
      setBusy(false);
    }
  }

  /** The same link the sign-up screen sends, from the page they are stuck on. Nothing on the account changes. */
  async function resendConfirm() {
    if (!email.trim()) {
      toast.error("Type the email on your account first.");
      return;
    }
    setBusy(true);
    try {
      await sendSignupConfirmation({ data: { email: email.trim(), next: "/workspace" } });
      toast.success(`Sent again to ${email.trim()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send it again. Try once more.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReset() {
    if (!email.trim()) {
      toast.error("Type the email on your account first.");
      return;
    }
    setBusy(true);
    try {
      // Our own branded email, not the provider's default template (founder, 2026-11-05).
      await sendPasswordResetEmail({ data: { email: email.trim() } });
      setResetSent(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the reset email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-ink text-ink-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <BrandLogo />
        <Link to="/" className="text-sm font-semibold text-ink-muted hover:text-primary">
          Home
        </Link>
      </header>
      <main className="mx-auto max-w-md px-4 py-8 sm:px-6">
        <div className="rounded-2xl bg-background p-8 text-foreground shadow-2xl">
          {/* The welcome-back lockup (founder, 2026-11-05): the same C as the browser tab, standing in for the first
              letter of the name. No celebration art here — the popper is for moments worth marking, not for a form
              somebody opens every week. The tab icon is white, so the card uses the light-scheme copy the same way the
              tab does; MARK_BOX keeps it on the name's baseline in em, like the header. */}
          <p className="flex items-center gap-[0.02em] text-lg font-bold uppercase tracking-[2px] text-foreground">
            <img
              src="/favicon-light.png"
              alt=""
              aria-hidden
              width={26}
              height={26}
              className={`${MARK_BOX} ${MARK_TUCK}`}
            />
            <span aria-hidden>ame Through Audio</span>
            <span className="sr-only">Came Through Audio</span>
          </p>
          {resetSent ? (
            <div className="mt-4 space-y-3">
              <h1 className="text-2xl font-bold">Check your email</h1>
              <p className="text-muted-foreground">
                If an account uses <span className="font-semibold text-foreground">{email}</span>, a
                reset link is on its way. It works once and expires in an hour.
              </p>
              <button
                type="button"
                className="text-sm font-semibold text-primary"
                onClick={() => setResetSent(false)}
              >
                Back to log in
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-4">
              <div>
                <h1 className="text-2xl font-bold">Welcome back</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {remembered
                    ? "You signed in on this browser before. Your email is already in place — just enter your password."
                    : "Log in to your catalog, splits and contracts."}
                </p>
              </div>
              {!guard.locked && (
                <>
                  {/* A second door, not a replacement: the email and password fields below are untouched. */}
                  <GoogleButton />
                  <div
                    className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                    aria-hidden
                  >
                    <span className="h-px flex-1 bg-border" />
                    or
                    <span className="h-px flex-1 bg-border" />
                  </div>
                </>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                {remembered ? (
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary"
                    onClick={() => {
                      forgetLoginEmail();
                      setRemembered(false);
                      setEmail("");
                    }}
                  >
                    Use a different account
                  </button>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <Label htmlFor="login-password">Password</Label>
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary"
                    onClick={() => void sendReset()}
                  >
                    Forgot password?
                  </button>
                </div>
                <Input
                  id="login-password"
                  ref={passwordRef}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={busy}>
                {busy ? "Please wait…" : "Log in"}
              </Button>
              {needsConfirm && (
                <div
                  role="status"
                  className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm"
                >
                  <p className="font-semibold">Confirm your email first</p>
                  <p className="mt-1 text-muted-foreground">
                    This address hasn&apos;t been confirmed yet. Open the link we emailed you, then
                    log in. Your account and anything you picked are waiting — nothing is lost.
                  </p>
                  <button
                    type="button"
                    className="mt-2 font-semibold text-primary disabled:opacity-60"
                    disabled={busy}
                    onClick={() => void resendConfirm()}
                  >
                    Send the confirmation link again
                  </button>
                </div>
              )}
              <p className="text-center text-sm text-muted-foreground">
                New here?{" "}
                <Link to="/" className="font-semibold text-primary">
                  Create a free account
                </Link>
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
