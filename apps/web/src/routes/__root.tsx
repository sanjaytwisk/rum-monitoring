import tokens from "@rum/ui/tokens.css?url";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, redirect } from "@tanstack/react-router";
import { RootDocument } from "../root-document/index.ts";
import { signedInUserFn } from "../sign-in/index.ts";

export const Route = createRootRouteWithContext<{
  readonly queryClient: QueryClient;
}>()({
  // Every page but sign-in needs a signed-in User, including pages that don't
  // exist, so a signed-out visitor learns nothing about the dashboard.
  beforeLoad: async ({ location }) => {
    const user = await signedInUserFn();
    const onSignIn = location.pathname === "/sign-in";
    if (user === null && !onSignIn) {
      throw redirect({ to: "/sign-in" });
    }
    if (user !== null && onSignIn) {
      throw redirect({ to: "/" });
    }
    return { user };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "RUM Monitoring" },
    ],
    links: [{ rel: "stylesheet", href: tokens }],
  }),
  component: RootDocument,
});
