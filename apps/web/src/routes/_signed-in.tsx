import { createFileRoute, redirect } from "@tanstack/react-router";

/** The pages for a signed-in User, who their context carries. */
export const Route = createFileRoute("/_signed-in")({
  beforeLoad: ({ context }) => {
    if (context.user === null) {
      throw redirect({ to: "/sign-in" });
    }
    return { user: context.user };
  },
});
