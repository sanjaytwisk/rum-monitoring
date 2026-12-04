import { Button, TextField } from "@rum/ui";
import { useHydrated, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { signInFn } from "../sign-in-fn.ts";
import styles from "./sign-in-form.module.css";

const formText = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Email and password, and the one error both mistakes share. */
export function SignInForm() {
  const router = useRouter();
  const signIn = useServerFn(signInFn);
  const [wrongCredentials, setWrongCredentials] = useState(false);
  const [pending, setPending] = useState(false);
  // Until the page hydrates, a submit would post the form natively; keep the
  // button off until the server function can handle it.
  const hydrated = useHydrated();

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    const result = await signIn({
      data: {
        email: formText(form, "email"),
        password: formText(form, "password"),
      },
    }).finally(() => setPending(false));
    if (result.signedIn) {
      await router.navigate({ to: "/" });
    } else {
      setWrongCredentials(true);
    }
  };

  return (
    <main className={styles.page}>
      <form
        method="post"
        className={styles.form}
        onSubmit={(event) => void onSubmit(event)}
      >
        <h1 className={styles.title}>Sign in to RUM Monitoring</h1>
        <TextField
          label="Email address"
          name="email"
          type="email"
          autoComplete="username"
          required
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        {wrongCredentials && (
          <p role="alert" className={styles.error}>
            Wrong email address or password.
          </p>
        )}
        <Button type="submit" disabled={pending || !hydrated}>
          Sign in
        </Button>
      </form>
    </main>
  );
}
