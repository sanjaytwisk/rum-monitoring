import { Link, Outlet, getRouteApi } from "@tanstack/react-router";
import { SignOutButton } from "../sign-in/index.ts";
import styles from "./signed-in-layout.module.css";

const signedIn = getRouteApi("/_signed-in");

/** The header every signed-in page shares, above the page itself. */
export function SignedInLayout() {
  const { user } = signedIn.useRouteContext();
  return (
    <main className={styles.layout}>
      <header className={styles.header}>
        <h1 className={styles.title}>
          <Link to="/" className={styles.home}>
            RUM Monitoring
          </Link>
        </h1>
        <p className={styles.user}>Signed in as {user.email}</p>
        <SignOutButton />
      </header>
      <Outlet />
    </main>
  );
}
