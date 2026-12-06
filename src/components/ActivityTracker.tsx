import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { logPageView, trackTabView } from "@/lib/platform-activity";

/**
 * Counts a visit to each public page (founder, 2026-12-06). Mounted once in the root route so every landing, pricing,
 * product and sign-up page is covered — including a signed-out visitor on their way to creating an account. Admin is
 * skipped: that is staff work, and the workspace's own tabs are logged as tab views instead.
 */
export function ActivityTracker() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    if (!pathname) return;
    logPageView(pathname);
  }, [pathname]);

  return null;
}

/**
 * Logs opening a product, workspace or Admin tab. Rendered where the tab lives, so the module name is the tab's own
 * label rather than a second list that can drift. A failed log is silently dropped (see platform-activity.ts).
 */
export function TabViewTracker({
  module,
  tier,
  role,
}: {
  module?: string | null | undefined;
  tier?: string | null | undefined;
  role?: string | null | undefined;
}) {
  useEffect(() => {
    if (!module) return;
    trackTabView(module, { tier, user_role: role });
  }, [module, tier, role]);

  return null;
}
