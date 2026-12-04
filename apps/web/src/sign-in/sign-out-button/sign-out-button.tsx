import { Button } from "@rum/ui";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { signOutFn } from "../sign-out-fn.ts";

/** Ends the sign-in and returns to the sign-in page. */
export function SignOutButton() {
  const router = useRouter();
  const signOut = useServerFn(signOutFn);
  const onClick = async () => {
    await signOut();
    await router.navigate({ to: "/sign-in" });
  };
  return <Button onClick={() => void onClick()}>Sign out</Button>;
}
