import { createFileRoute, redirect } from "@tanstack/react-router";
import { SignedInLayout } from "../signed-in-layout/index.ts";

/** The pages for a signed-in User, who their context carries. */
export const Route = createFileRoute("/_signed-in")({
  // The root route already redirects a signed-out visitor; checking again
  // here narrows the User in the context of every page below.
  beforeLoad: ({ context }) => {
    if (context.user === null) {
      throw redirect({ to: "/sign-in" });
    }
    return { user: context.user };
  },
  component: SignedInLayout,
});
