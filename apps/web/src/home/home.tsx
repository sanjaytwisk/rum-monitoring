import { getRouteApi } from "@tanstack/react-router";
import { SignOutButton } from "../sign-in/index.ts";
import styles from "./home.module.css";

const signedIn = getRouteApi("/_signed-in");

/** The signed-in home. Empty until the Site list arrives. */
export function Home() {
  const { user } = signedIn.useRouteContext();
  return (
    <main className={styles.home}>
      <header className={styles.header}>
        <h1 className={styles.title}>RUM Monitoring</h1>
        <p className={styles.user}>Signed in as {user.email}</p>
        <SignOutButton />
      </header>
    </main>
  );
}
