import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { ErrorComponent } from "./routes/__root";

export const getRouter = () => {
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
