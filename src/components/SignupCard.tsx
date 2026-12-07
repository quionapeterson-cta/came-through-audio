import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { passwordValid, rememberReturn } from "@/lib/password";
import { sendPasswordResetEmail, sendSignupConfirmation } from "@/lib/auth-emails.functions";
import { emailNeedsConfirmation } from "@/lib/auth-links";
import { rememberLoginEmail } from "@/lib/login-memory";
import { logPlatformActivity } from "@/lib/platform-activity";
import { PasswordField } from "@/components/PasswordField";
import {
  PLAN_INTENT_EVENT,
  PLAN_TIERS,
  PRICE_TIER,
  TIER_LABEL,
  peekPlanIntent,
  planIntentFromSearch,
  planSignupNext,
  rememberPlanIntent,
  takePlanIntent,
} from "@/lib/plans";
import { openCheckout } from "@/lib/checkout";
import { usePrelaunchGuard } from "@/hooks/usePrelaunchGuard";
import { GoogleButton } from "@/components/GoogleButton";

export function SignupCard({
  returnPath,
  onAuthed,
  inviteMode,
}: { returnPath?: string; onAuthed?: () => void; inviteMode?: boolean } = {}) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signup" | "login" | "forgot">("signup");
  const [stageName, setStageName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [email, setEmail] = useState("");
  // Password rules stay hidden behind the strength bar until a signup attempt fails them.
  const [showRules, setShowRules] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  // Logging in before the confirmation link was opened: say what to do instead of the provider's "Email not confirmed".
  const [needsConfirm, setNeedsConfirm] = useState(false);
  // Pre-launch: sign-up waits for launch unless this browser is a tester (link, passkey or a signed-in session).
  const guard = usePrelaunchGuard();
  const [passkeyOpen, setPasskeyOpen] = useState(false);
  const [passkey, setPasskey] = useState("");
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  // A paid tier picked on the plan cards: this is that tier's sign-up, and its checkout opens once the email is confirmed.
  const [intent, setIntent] = useState<string | null>(null);
  useEffect(() => {
    // The plan can arrive in the URL (a link that names it) as well as in this browser, so the form still knows which
    // tier it is signing up for when storage was blocked or the link came from somewhere else.
    const read = () =>
      setIntent(
        inviteMode
          ? null
          : (planIntentFromSearch(new URLSearchParams(window.location.search).get("plan")) ??
              peekPlanIntent()),
      );
    read();
    window.addEventListener(PLAN_INTENT_EVENT, read);
    return () => window.removeEventListener(PLAN_INTENT_EVENT, read);
  }, [inviteMode]);
  const paid = intent ? PLAN_TIERS.find((t) => t.priceId === intent) : undefined;

  /**
   * The account exists and is signed in: paying for the plan they picked is part of this same step (founder, 2026-11-06),
   * so Stripe opens right here over the page they signed up on. If it cannot open, the plan is kept and the workspace
   * shows it waiting, rather than dropping them into a free account with the purchase forgotten.
   */
  async function afterAuth() {
    rememberLoginEmail(email);
    if (onAuthed) {
      onAuthed();
      return;
    }
    if (intent) {
      try {
        await openCheckout({ kind: "plan", priceId: intent });
        takePlanIntent();
        return;
      } catch (e) {
        rememberPlanIntent(intent);
        toast.error(
          e instanceof Error
            ? e.message
            : "Checkout could not open. Your plan is saved — finish it in your workspace.",
        );
      }
    }
    navigate({ to: "/workspace", search: { tab: "health", plan: intent ?? undefined } });
  }

  /**
   * Where a confirmation link lands. The plan picked on this form travels in the link, so confirming on another device
   * still resumes the purchase in the workspace (founder, 2026-11-05). The first email and a resent one both use it.
   */
  const confirmNext = () => planSignupNext(intent, returnPath ?? "/workspace?tab=health");

  /** Back from the inbox: refresh the session so a confirmed address counts, then carry on where they were going. */
  async function continueAfterConfirm() {
    const { data } = await supabase.auth.refreshSession();
    // Still unconfirmed: say so here instead of handing them a workspace that bounces them back to the log-in page.
    if (!data.session) {
      toast.error("Not confirmed yet. Open the link in your inbox, then try again.");
      return;
    }
    if (onAuthed) onAuthed();
    else navigate({ to: "/workspace", search: { tab: undefined } });
  }

  async function resendConfirmation() {
    try {
      // Our own mailer, so the confirmation never comes from the auth provider's hosted template (founder, 2026-12-05).
      // The landing path keeps the waiting plan: without it the link falls back to the home page and the plan is lost.
      await sendSignupConfirmation({ data: { email: email.trim(), next: confirmNext() } });
      toast.success(`Sent again to ${email.trim()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send it again. Try once more.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "signup" && !passwordValid(password)) {
      setShowRules(true);
      toast.error("Your password needs to pass every check below.");
      return;
    }
    if (returnPath) rememberReturn(returnPath);
    setBusy(true);
    setNeedsConfirm(false);
    try {
      if (mode === "forgot") {
        // Our own branded mail, from our own address (founder, 2026-11-05): the provider's default template is never sent.
        await sendPasswordResetEmail({ data: { email: email.trim() } });
        setSent(true);
      } else if (mode === "signup") {
        // The account is created and its confirmation link minted in one call, and the email is ours rather than the
        // provider's hosted template (founder, 2026-12-05). The link names the plan, so confirming on another device
        // still resumes the purchase in the workspace.
        await sendSignupConfirmation({
          data: {
            email: email.trim(),
            password,
            next: confirmNext(),
            stageName: stageName.trim(),
            legalName: legalName.trim(),
          },
        });
        // Platform Insights (2026-12-06): the product this account arrived for and where it came from. Fire-and-forget,
        // so a failed log can never stop the confirmation email or the checkout behind it.
        const signupTier = intent ? (PRICE_TIER[intent] ?? "free") : "free";
        void logPlatformActivity({
          event_type: "signup",
          product: TIER_LABEL[signupTier],
          tier: signupTier,
          source: inviteMode ? "invite" : intent ? "plan_card" : "signup_form",
        });
        // Sign in right here when the project lets us, so the plan's checkout opens in this same sitting. This project
        // does not: "Confirm email" is on and the provider refuses an unconfirmed address, so the inbox screen below is
        // what a buyer actually sees — it says the plan is saved and that checkout opens once the email is confirmed.
        const { data: signedIn, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError || !signedIn.session) {
          setSent(true);
          return;
        }
        await afterAuth();
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        // So /login fills this address in next time, whichever box they used today.
        await afterAuth();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (emailNeedsConfirmation(message)) {
        setNeedsConfirm(true);
        toast.error("Confirm your email first — the link is in your inbox.");
      } else {
        toast.error(message || "Something went wrong");
      }
    } finally {
      setBusy(false);
    }
  }

  /**
   * The passkey is checked on the server, so this waits for that answer before it says yes: the gate used to read the
   * un-awaited Promise as a pass, which let any visitor through (founder, 2026-12-06). A request that fails refuses
   * too, rather than unlocking on an error.
   */
  async function unlockWithPasskey(e: React.FormEvent) {
    e.preventDefault();
    setPasskeyBusy(true);
    try {
      if (await guard.tryPasskey(passkey)) {
        setPasskey("");
        setPasskeyOpen(false);
        toast.success("Tester mode unlocked.");
      } else toast.error("That passkey doesn't match.");
    } catch {
      toast.error("Couldn't check tester access. Try again.");
    } finally {
      setPasskeyBusy(false);
    }
  }

  /**
   * Sign-up is shut before launch (founder, 2026-11-12). Signing in stays open at all times, because locking a returning
   * member out of their own account would be a bug rather than a launch guard. A tester follows a ?preview=true link or
   * types the passkey here, and the normal form appears the moment that works.
   */
  // An invite link is its own key: a co-writer opening a split sheet, a seat holder or a contract signer was invited by
  // us or by another member, and that private token is not a public sign-up. Locking it would stall real paperwork.
  if (guard.locked && mode === "signup" && !inviteMode) {
    return (
      <div className="rounded-2xl bg-background p-8 text-foreground shadow-2xl">
        <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.09em] text-[#92400E] dark:text-[#F59E0B]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden />
          Pre-launch - in production
        </p>
        <h2 className="mt-2 text-2xl font-bold leading-tight">Sign-ups open at launch</h2>
        <p className="mt-2 text-muted-foreground">
          Came Through Audio isn&apos;t finished yet, so we&apos;re not taking new accounts.
          There&apos;s nothing you need to do today — check back for our official launch.
        </p>
        <div className="mt-4 rounded-xl border border-[#D97706] bg-[#FEF3C7] p-4 text-sm text-[#92400E] dark:border-[#F59E0B]/60 dark:bg-[#F59E0B]/10 dark:text-[#F59E0B]">
          <p className="font-semibold">Please don&apos;t register or pay yet.</p>
          <p className="mt-1">
            An account made now, or a payment sent now, would land on a build that is still
            changing.
          </p>
        </div>
        <Button type="button" className="mt-4 h-11 w-full" onClick={() => setMode("login")}>
          I already have an account — log in
        </Button>
        {passkeyOpen ? (
          <form className="mt-4 space-y-2" onSubmit={(e) => void unlockWithPasskey(e)}>
            <Label htmlFor="tester-passkey">Tester passkey</Label>
            <Input
              id="tester-passkey"
              value={passkey}
              onChange={(e) => setPasskey(e.target.value)}
              autoComplete="off"
            />
            <Button type="submit" disabled={passkeyBusy} className="w-full">
              {passkeyBusy ? "Checking…" : "Unlock sign-ups"}
            </Button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setPasskeyOpen(true)}
            className="mx-auto mt-5 block text-xs text-muted-foreground underline hover:text-foreground"
          >
            Tester Access
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-background p-8 text-foreground shadow-2xl">
      {sent ? (
        <div className="space-y-3 text-center">
          <h2 className="text-2xl font-bold">Check your email</h2>
          {mode === "forgot" ? (
            // Same message whether or not an account exists, so this form can't be used to discover who has one.
            <p className="text-muted-foreground">
              If an account uses <span className="font-semibold text-foreground">{email}</span>, we
              sent a link to reset your password. It expires in one hour.
            </p>
          ) : (
            <p className="text-muted-foreground">
              We sent a confirmation link to{" "}
              <span className="font-semibold text-foreground">{email}</span>.{" "}
              {paid
                ? `Your ${TIER_LABEL[PRICE_TIER[intent!]!]} plan is saved, and nothing has been charged yet. This account can't sign in until the address is confirmed, so checkout opens as soon as you open that link — on this device or any other.`
                : "Open that link to confirm your address and reach your workspace. This account can't sign in until the address is confirmed."}
            </p>
          )}
          {/* A buyer waiting on their inbox is where this flow loses people, so it gets a way forward, not just an
              instruction: the button re-checks the address and carries on to checkout (founder, 2026-11-05). */}
          {mode === "signup" && (
            <div className="space-y-2 pt-1">
              <Button className="w-full" onClick={() => void continueAfterConfirm()}>
                {paid ? "I've confirmed — open checkout" : "I've confirmed — open my workspace"}
              </Button>
              <button
                type="button"
                className="text-sm font-semibold text-primary"
                onClick={() => void resendConfirmation()}
              >
                Send the link again
              </button>
            </div>
          )}
          {mode === "forgot" && (
            <button
              type="button"
              className="text-sm font-semibold text-primary"
              onClick={() => {
                setSent(false);
                setMode("login");
              }}
            >
              Back to log in
            </button>
          )}
        </div>
      ) : (
        <>
          <h2 className="text-2xl font-bold leading-tight">
            {mode === "signup" ? (
              paid ? (
                <>
                  Sign up and pay for {TIER_LABEL[PRICE_TIER[intent!]!]}
                  <span className="mt-1 block text-lg font-normal text-primary">
                    {paid.price} a year. Your account is created now, and Stripe&apos;s checkout
                    opens once your email is confirmed.
                  </span>
                </>
              ) : (
                <>
                  Musicians, sign up free.
                  <span className="mt-1 block text-lg font-normal text-primary">
                    Includes Free Unlimited Royalty Health Checks.
                  </span>
                </>
              )
            ) : mode === "forgot" ? (
              <>
                Reset your password
                <span className="mt-1 block text-base font-normal text-muted-foreground">
                  Enter your account email and we'll send you a reset link.
                </span>
              </>
            ) : (
              "Welcome back"
            )}
          </h2>
          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode !== "forgot" && (!guard.locked || inviteMode) && (
              <>
                {/* The same second door as /login (founder, 2026-11-20). Google opens an account on the first visit, so
                    while sign-ups are shut it waits with the pre-launch panel: switching this card to log in must not
                    hand a visitor a way round it (founder, 2026-12-03). An invited signer's private link is its own
                    key, so Google stays for them. */}
                <GoogleButton
                  label={mode === "signup" ? "Sign up with Google" : "Continue with Google"}
                  onBeforeRedirect={() => {
                    if (returnPath) rememberReturn(returnPath);
                  }}
                />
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
            {mode === "signup" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="stage">Artist name</Label>
                  <Input
                    id="stage"
                    value={stageName}
                    onChange={(e) => setStageName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="legal">Legal name</Label>
                  <Input
                    id="legal"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {inviteMode && (
                <p className="text-xs font-medium text-primary">
                  Use your invite email: the same address your signature request was sent to.
                </p>
              )}
            </div>
            {mode === "signup" ? (
              <PasswordField
                id="password"
                value={password}
                onChange={setPassword}
                rules={showRules}
              />
            ) : (
              mode === "login" && (
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between">
                    <Label htmlFor="password">Password</Label>
                    <button
                      type="button"
                      className="text-xs font-semibold text-primary"
                      onClick={() => setMode("forgot")}
                    >
                      Forgot password?
                    </button>
                  </div>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              )
            )}
            <Button type="submit" disabled={busy} className="h-12 w-full text-base font-semibold">
              {busy
                ? "Please wait…"
                : mode === "signup"
                  ? paid
                    ? `Sign up & pay ${paid.price}`
                    : "Create my free account"
                  : mode === "forgot"
                    ? "Send reset link"
                    : "Log in"}
            </Button>
            {mode === "login" && needsConfirm && (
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
                  onClick={() => void resendConfirmation()}
                >
                  Send the confirmation link again
                </button>
              </div>
            )}
            {mode === "signup" &&
              (paid ? (
                <p className="text-center text-xs text-muted-foreground">
                  Your account is created now; you pay once your email is confirmed. Card details
                  stay in Stripe.
                </p>
              ) : (
                <p className="text-center text-xs text-muted-foreground">
                  Free forever plan. No card needed.
                </p>
              ))}
            {mode === "signup" && (
              <p className="text-center text-xs text-muted-foreground">
                By creating an account you agree to our{" "}
                <a
                  className="font-semibold text-primary underline"
                  href="/terms-of-service"
                  target="_blank"
                  rel="noreferrer"
                >
                  Terms of Service
                </a>{" "}
                and{" "}
                <a
                  className="font-semibold text-primary underline"
                  href="/privacy-policy"
                  target="_blank"
                  rel="noreferrer"
                >
                  Privacy Policy
                </a>
                , including how an artist seat shares catalog, split-sheet and contract access with
                the account that pays for it.
              </p>
            )}
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            {mode === "signup"
              ? "Already have an account?"
              : mode === "forgot"
                ? "Remembered it?"
                : "New here?"}{" "}
            <button
              type="button"
              className="font-semibold text-primary"
              onClick={() =>
                setMode(mode === "signup" ? "login" : mode === "forgot" ? "login" : "signup")
              }
            >
              {mode === "signup" || mode === "forgot"
                ? "Log in"
                : paid
                  ? "Sign up"
                  : "Sign up free"}
            </button>
          </p>
        </>
      )}
    </div>
  );
}
