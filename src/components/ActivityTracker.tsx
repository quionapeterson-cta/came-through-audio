import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { logPageView, trackTabView } from "@/lib/platform-activity";

/**
 * Counts a visit to each public page (founder, 2026-12-06). Mounted once in the root route so every landing, pricing,
 * product and sign-up page is covered — including a signed-out visitor on their way to creating an account. Admin is
 * skipped: that is staff work, and the workspace's own tabs are logged as tab views instead.
 */
export function ActivityTracker() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // One row per page opened: a second run for the same path (a development double-mount) is the same visit, and
  // coming back to it later still counts.
  const logged = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || logged.current === pathname) return;
    logged.current = pathname;
    logPageView(pathname);
  }, [pathname]);

  return null;
}

/**
 * Logs opening a product, workspace or Admin tab. Rendered where the tab lives, so the module name is the tab's own
 * label rather than a second list that can drift. A failed log is silently dropped (see platform-activity.ts).
 *
 * One visit is one row. The tab's own label is what fires it, and the plan and role are read at that moment: a plan
 * that arrives a moment after the tab used to log the same visit twice, once as Free and once as the real tier.
 */
export function TabViewTracker({
  module,
  tier,
  role,
  ready = true,
}: {
  module?: string | null | undefined;
  tier?: string | null | undefined;
  role?: string | null | undefined;
  /** False while the plan is still being read, so a member's own tier is the one written down. */
  ready?: boolean | undefined;
}) {
  const latest = useRef({ tier, user_role: role });
  latest.current = { tier, user_role: role };
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!module || sent.current === module) return;
    const send = () => {
      if (sent.current === module) return;
      sent.current = module;
      trackTabView(module, latest.current);
    };
    if (ready) {
      send();
      return;
    }
    // A read that never settles still logs the visit, so a slow plan can delay a row but never lose it.
    const timer = setTimeout(send, 1500);
    return () => clearTimeout(timer);
  }, [module, ready]);

  return null;
}
