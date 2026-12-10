import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { ErrorComponent } from "./routes/__root";

/**
 * A link that still says `journal` (the Journal's name inside Contracts & Blueprints) opens the Journal, whatever tab it
 * also names. In a browser the address is set here, before the router reads it, because a page loaded with such a link
 * arrives without that value: the first render stops it (founder, 2026-12-10: `?tab=learn&journal=1` opened Contracts).
 */
function settleJournalLink() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.get("journal") || url.searchParams.get("tab") === "journal") return;
  url.searchParams.set("tab", "journal");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

export const getRouter = () => {
  settleJournalLink();
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    // Lazy route imports fail outside a rendered route boundary (notably on Safari after an interrupted download).
    // Use the root recovery screen instead of leaving only the launch banner on an otherwise blank page.
    defaultErrorComponent: ErrorComponent,
  });

  return router;
};
