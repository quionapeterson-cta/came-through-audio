import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BrandLogo } from "@/components/BrandLogo";
import { BrandLockup } from "@/components/BrandLockup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IosInstallHelp, InstallSteps } from "@/components/InstallApp";
import { usePrelaunchGuard } from "@/hooks/usePrelaunchGuard";
import { rememberLoginEmail } from "@/lib/login-memory";
import { sendPasswordResetEmail } from "@/lib/auth-emails.functions";

/**
 * The locked homepage (founder, 2026-12-03; the app download made the main offer 2026-12-10): before launch a visitor
 * meets the shop sign and the offer to download the app, never the product. Signing in, the sign-up door and the tester
 * passkey sit below that offer, and the server-checked passkey or a verified account session opens the real homepage.
 */
/** The lock screen's header: the brand and the pre-launch badge, shared with the neutral first paint. */
export function HomeLockHeader() {
  return (
    <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 max-md:px-4">
      <BrandLogo />
      <span className="inline-flex items-center gap-2 rounded-full border border-[#D97706] bg-[#FEF3C7] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.09em] text-[#92400E] dark:border-[#F59E0B]/70 dark:bg-[#F59E0B]/15 dark:text-[#F59E0B]">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden />
        Pre-launch - in production
      </span>
    </header>
  );
}

export function HomeLock() {
  const guard = usePrelaunchGuard();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  // The sign-in form sits behind the same pre-launch panel as sign-up, so the visitor meets the lock first and opens the
  // door only when they say they already have an account (founder, 2026-12-03).
  const [signInOpen, setSignInOpen] = useState(false);
  const [passkeyOpen, setPasskeyOpen] = useState(false);
  const [passkey, setPasskey] = useState("");
  // The app offer here is the same one the homepage makes: a one-tap prompt where the browser offers it, the steps
  // everywhere else, and iPhone always gets its Share → Add to Home Screen steps.
  const [steps, setSteps] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  /** Install the app where the browser offers it; every other browser, and iPhone, gets the steps instead. */
  function offerApp() {
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(display-mode: standalone)").matches) {
      toast.info("You're using the app already.");
      return;
    }
    const engine = window.navigator;
    const iPhone =
      /iphone|ipad|ipod/i.test(engine.userAgent) ||
      (engine.platform === "MacIntel" && engine.maxTouchPoints > 1);
    // Android and a computer can be installed from the browser's own menu even after a dismissed prompt, so the steps
    // stay the answer there; iPhone has only the Share sheet.
    if (iPhone) setIosHelp(true);
    else setSteps(true);
  }

  /** The link is the whole point today: a visitor keeps it and comes back when we open. */
  async function copyLink() {
    const link = window.location.origin;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Older browsers and blocked clipboard permissions: the selection route still copies it.
      const box = document.createElement("textarea");
      box.value = link;
      box.setAttribute("readonly", "");
      box.style.position = "fixed";
      box.style.opacity = "0";
      document.body.appendChild(box);
      box.select();
      document.execCommand("copy");
      document.body.removeChild(box);
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      // The guard hears the new session and the real homepage takes over here, so nobody is bounced to another page.
      rememberLoginEmail(email);
      toast.success("Signed in. Welcome back.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't log in. Check your email and password.");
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
      await sendPasswordResetEmail({ data: { email: email.trim() } });
      setResetSent(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the reset email.");
    } finally {
      setBusy(false);
    }
  }

  async function usePasskey(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (await guard.tryPasskey(passkey)) {
        setPasskey("");
        setPasskeyOpen(false);
        toast.success("Tester mode unlocked.");
      } else toast.error("That passkey doesn't match.");
    } catch {
      toast.error("Couldn't check tester access. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-ink text-ink-foreground">
      <HomeLockHeader />

      <main className="mx-auto max-w-5xl px-6 pb-20 pt-6">
        {/* The main offer: the app, first and largest. Tapping the icon or the button installs it, or opens the steps. */}
        <section className="pb-12 pt-4 text-center sm:pt-8">
          <BrandLockup
            className="mb-8 text-center"
            nameClassName="text-lg"
            sloganClassName="text-sm"
          />
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={offerApp}
              aria-label="Download the app"
              title="Download the app"
              className="group rounded-[22px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-ink"
            >
              <img
                src="/icon-512.png"
                alt=""
                width={88}
                height={88}
                draggable={false}
                className="h-[88px] w-[88px] rounded-[22px] shadow-2xl transition group-hover:-translate-y-0.5 group-active:translate-y-0"
              />
            </button>
            <h1 className="mt-6 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Take Came Through with you.
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-lg text-ink-muted">
              Download the app for a full-screen home on your phone or computer. It&apos;s free.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button type="button" size="lg" className="h-12 text-base font-bold" onClick={offerApp}>
                <Download className="mr-1 h-5 w-5" aria-hidden />
                Download the app
              </Button>
              <Button type="button" size="lg" onClick={() => void copyLink()} className="h-12 px-5">
                {copied ? "Link copied!" : "Copy site link"}
              </Button>
            </div>
            <p className="mt-4 max-w-xl text-sm text-ink-muted">
              Android and computers install in one tap. On iPhone it&apos;s Share &rarr; Add to Home
              Screen, and the steps are one tap away on the download button.
            </p>
            <p className="mt-4 text-sm text-ink-muted">
              Came Through Audio isn&apos;t finished yet. Save this link and check back for the
              official launch.{" "}
              <a
                href="mailto:admin@camethroughaudio.com"
                className="font-semibold text-ink-foreground underline"
              >
                Questions? Email us
              </a>
            </p>
          </div>
        </section>

        {/* The one door, under the offer: staff and testers sign in, and the homepage opens under them. */}
        <section className="mx-auto max-w-md rounded-2xl bg-background p-7 text-foreground shadow-2xl sm:p-8">
          {resetSent ? (
            <div className="space-y-3 text-center">
              <h2 className="text-xl font-bold">Check your email</h2>
              <p className="text-sm text-muted-foreground">
                If an account uses{" "}
                <span className="font-semibold text-foreground">{email}</span>, a reset link is on
                its way. It works once and expires in an hour.
              </p>
              <button
                type="button"
                className="text-sm font-semibold text-primary"
                onClick={() => setResetSent(false)}
              >
                Back to sign in
              </button>
            </div>
          ) : !signInOpen ? (
            <div>
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.09em] text-[#92400E] dark:text-[#F59E0B]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden />
                Pre-launch - in production
              </p>
              <h2 className="mt-2 text-2xl font-bold leading-tight">Sign-ups open at launch</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Came Through Audio isn&apos;t finished yet, so we&apos;re not taking new accounts.
                There&apos;s nothing you need to do today — check back for our official launch.
              </p>
              {!guard.signedIn && (
                <Button
                  type="button"
                  className="mt-4 h-11 w-full"
                  onClick={() => setSignInOpen(true)}
                >
                  I already have an account — log in
                </Button>
              )}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold">Sign in</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  For the founder, staff and testers. The site opens once you&apos;re in.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="home-lock-email">Email</Label>
                <Input
                  id="home-lock-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <Label htmlFor="home-lock-password">Password</Label>
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary"
                    onClick={() => void sendReset()}
                  >
                    Forgot password?
                  </button>
                </div>
                <Input
                  id="home-lock-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={busy}>
                {busy ? "Please wait…" : "Sign in"}
              </Button>
            </form>
          )}

          {guard.signedIn ? (
            // A tester who locked the view is still signed in; this is their way back, since the banner that carries the
            // Lock button is hidden here.
            <button
              type="button"
              onClick={guard.unlock}
              className="mx-auto mt-5 block text-xs text-muted-foreground underline hover:text-foreground"
            >
              You&apos;re signed in — continue to the site
            </button>
          ) : passkeyOpen ? (
            <form className="mt-5 space-y-2" onSubmit={usePasskey}>
              <Label htmlFor="home-lock-passkey">Tester passkey</Label>
              <Input
                id="home-lock-passkey"
                value={passkey}
                onChange={(e) => setPasskey(e.target.value)}
                autoComplete="off"
              />
              <Button type="submit" className="w-full" disabled={busy}>
                Open the site
              </Button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setPasskeyOpen(true)}
              className="mx-auto mt-5 block text-xs text-muted-foreground underline hover:text-foreground"
            >
              Tester access
            </button>
          )}
        </section>
      </main>
      <IosInstallHelp open={iosHelp} onOpenChange={setIosHelp} />
      <InstallSteps open={steps} onOpenChange={setSteps} />
    </div>
  );
}
