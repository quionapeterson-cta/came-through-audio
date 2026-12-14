import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelpChat } from "@/components/HelpChat";
import { LaunchBanner } from "@/components/LaunchBanner";
import { ActivityTracker } from "@/components/ActivityTracker";
import { ConfirmHost } from "@/components/ConfirmHost";
import { CheckoutHost } from "@/components/CheckoutHost";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { installArtFallback } from "@/lib/art-fallback";
import { supabase } from "@/integrations/supabase/client";
import { takeReturn } from "@/lib/password";
import { redirect } from "@tanstack/react-router";
import { getGateStatus } from "@/lib/gate.functions";
import { isAccountPage, isSigningPage } from "@/lib/gate-pages";
import { signLinkRedirect } from "@/lib/contract-sign-link";
import { isPageLoadError, readGateWithRetry } from "@/lib/page-load";
import { Button } from "@/components/ui/button";
// Listens for the browser's one-time install prompt from the first page, for "Install the app" in the workspace.
import "@/components/InstallApp";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              // A failed module import can stay cached; fetch a fresh document instead of retrying that module.
              if (isPageLoadError(error)) {
                window.location.reload();
                return;
              }
              void router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </Button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

/** Open during pre-launch so Paddle's website review can see the business (founder, 2026-10-20). Search engines stay blocked. */
const REVIEW_PAGES = new Set([
  "/",
  "/faq",
  "/plans",
  "/contact",
  "/contact-us",
  // The SoundCloud queue is reached from Contact Us, so it stays open while the preview gate is on.
  "/soundcloud-submission",
  "/terms-of-service",
  "/terms-and-conditions",
  "/privacy-policy",
  "/privacy-notice",
  "/refund-policy",
]);

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // Staging passcode gate: clear SITE_PASSWORD to open the site at launch.
  beforeLoad: async ({ location }) => {
    // An older or hand-made signing link (`/sign/<id>?t=…`, the party named only in the query) moves to the page that
    // serves it, with both values kept, before anything else looks at it.
    const moved = signLinkRedirect(location.href);
    if (moved) throw redirect({ href: moved, replace: true });
    // Public share cards stay reachable so social sites can read their preview image; they show only the card.
    // Password reset links stay reachable so the one-time token in the link isn't lost on a detour through /unlock —
    // both the page itself and /auth/verify, the address the emailed token actually lands on (founder, 2026-12-04).
    // Invite opt-out links stay reachable so anyone who got an invite can stop them without a passcode.
    // A producer's shared beat link (/beat/<slug>) stays reachable too: the page itself shows only a beat the producer
    // has both published and made public, and a stranger paste-ing that link has no passcode to get past.
    // Signing links (/contract/<id>, /sign/<id>) stay reachable: the signer — external or our own company signer — has no
    // account or passcode, and the token plus the emailed 6-digit code already protect them.
    if (
      isSigningPage(location.pathname) ||
      location.pathname === "/unlock" ||
      location.pathname === "/reset-password" ||
      // Sign-in stays reachable while the gate is on (founder, 2026-12-11): behind the passcode, `/login` could not be
      // opened by anyone the passcode was never given to, and the unlock page dropped the way back. This page only
      // offers the sign-in form; the workspace behind it still needs a passcode or an account.
      location.pathname === "/login" ||
      // The member's own pages stay open too (founder, 2026-12-11): with only the passcode open, a signed-in
      // founder was sent back to /unlock instead of the workspace, so CTA Studio and the beat store never showed.
      isAccountPage(location.pathname) ||
      location.pathname === "/auth/verify" ||
      location.pathname === "/invites/stop" ||
      location.pathname.startsWith("/share/") ||
      location.pathname.startsWith("/beat/") ||
      // The unlisted Collective No. 01 Studio Gift stays open too: a Crown Keeper is sent the link by hand and has no
      // passcode, and the page shares nothing but its own two template downloads (founder, 2026-12-13).
      location.pathname === "/collectiveno1" ||
      // The master storefront and each producer's own shelf are the shelves those shared links sit on, so both are
      // reachable for the same reason: `/store/<slug>` is the exact link a producer copies (founder, 2026-12-09).
      location.pathname === "/store" ||
      location.pathname.startsWith("/store/") ||
      location.pathname.startsWith("/verify/")
    )
      return { siteLocked: false };
    const { unlocked } = await readGateWithRetry(() => getGateStatus());
    // The pages a payment provider reviews (product, pricing, legal, contact) are open to everyone; signup on them
    // waits until launch (siteLocked). The workspace, admin and everything else stay behind the passcode.
    if (
      !unlocked &&
      !REVIEW_PAGES.has(location.pathname) &&
      !location.pathname.startsWith("/docs/")
    )
      throw redirect({ to: "/unlock", search: { next: location.href } });
    return { siteLocked: !unlocked };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      // `maximum-scale=5` still lets a reader pinch in; `viewport-fit=cover` is what makes the safe-area insets in
      // styles.css resolve on a phone with a notch or a home indicator.
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover",
      },
      // Development-stage shield: remove before public launch.
      { name: "robots", content: "noindex, nofollow" },
      { title: "Came Through Audio" },
      {
        name: "description",
        content: "Embed metadata, organize your catalog and check your royalty health.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      // Installable app (PWA): home-screen name and status bar color on phones.
      { name: "theme-color", content: "#0b0b0b" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Came Through" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&family=Dancing+Script:wght@600&display=swap",
      },
      /* Chrome's tab strip is the ground, so the mark follows it: the ink version in a light browser, the white one in a
         dark one. Both PNGs are transparent, so the artwork sits straight on the tab with no plate behind it. */
      {
        rel: "icon",
        href: "/favicon-light.png",
        type: "image/png",
        sizes: "64x64",
        media: "(prefers-color-scheme: light)",
      },
      {
        rel: "icon",
        href: "/favicon.png",
        type: "image/png",
        sizes: "64x64",
        media: "(prefers-color-scheme: dark)",
      },
      /* Credentials matter: a protected preview host rejects the manifest's default credential-less fetch, and the
         console fills with 403s even though the page itself is signed in. */
      { rel: "manifest", href: "/manifest.webmanifest", crossOrigin: "use-credentials" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // A bucket picture that fails to load falls back to the copy in public/ (src/lib/art-fallback.ts).
  useEffect(() => installArtFallback(), []);

  // Send people back to the page they were invited to (e.g. a split sheet) after login or email confirmation.
  useEffect(() => {
    const path = window.location.pathname;
    const hash = window.location.hash;
    const search = window.location.search;
    const fromEmail =
      hash.includes("access_token") || hash.includes("type=signup") || search.includes("code=");
    if (path === "/" && fromEmail) {
      const ret = takeReturn();
      window.location.replace(`/verified${ret ? `?next=${encodeURIComponent(ret)}` : ""}${hash}`);
      return;
    }
    // Supabase also fires SIGNED_IN when an existing session is restored (tab refocus, preview login sharing),
    // so only follow the saved path on a real logged-out → logged-in change.
    let hadSession: boolean | null = null;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const wasSignedIn = hadSession;
      hadSession = !!session;
      if (event !== "SIGNED_IN" || wasSignedIn !== false) return;
      const ret = takeReturn();
      if (ret && window.location.pathname !== ret && window.location.pathname !== "/verified")
        window.location.assign(ret);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Pre-launch notice above every page; renders nothing once IS_PRELAUNCH is false (founder, 2026-11-12). */}
      <LaunchBanner />
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      {/* Counts one visit per page for Admin → Platform Insights; it renders nothing and never blocks a page. */}
      <ActivityTracker />
      <Toaster />
      <ConfirmHost />
      <CheckoutHost />
      <HelpChat />
    </QueryClientProvider>
  );
}
