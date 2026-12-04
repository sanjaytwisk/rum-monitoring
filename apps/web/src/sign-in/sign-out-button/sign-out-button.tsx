import { Button } from "@rum/ui";
import { useHydrated, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { signOutFn } from "../sign-out-fn.ts";

/** Ends the sign-in and returns to the sign-in page. */
export function SignOutButton() {
  const router = useRouter();
  const signOut = useServerFn(signOutFn);
  // A click before hydration would do nothing, so the button waits for it.
  const hydrated = useHydrated();
  const onClick = async () => {
    await signOut();
    await router.navigate({ to: "/sign-in" });
  };
  return (
    <Button disabled={!hydrated} onClick={() => void onClick()}>
      Sign out
    </Button>
  );
}
