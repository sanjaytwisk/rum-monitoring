import { Link, getRouteApi } from "@tanstack/react-router";
import styles from "./site-list.module.css";

const home = getRouteApi("/_signed-in/");

/** Every Site, each linking to its own page. */
export function SiteList() {
  const sites = home.useLoaderData();
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Sites</h2>
      {sites.length === 0 ? (
        <p className={styles.empty}>
          No Sites yet. An Admin creates one with rum site create.
        </p>
      ) : (
        <ul className={styles.list}>
          {sites.map((site) => (
            <li key={site.id}>
              <Link to="/sites/$siteId" params={{ siteId: site.id }}>
                {site.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
