import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { routeTree } from "./routeTree.gen.ts";

export function getRouter() {
  // Data streamed with the page is fresh on arrival; refetching it straight
  // after hydration would only repeat the query.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000 } },
  });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
  });
  // Streams each query a loader starts to the browser as it resolves (ADR 0008).
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}
