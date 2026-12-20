import styles from "./chart-skeleton.module.css";

/**
 * Holds a Chart's place until its data arrives, at exactly the size the
 * drawn Chart takes, so the layout never shifts (ADR 0008).
 */
export function ChartSkeleton({ label }: { readonly label: string }) {
  return (
    <div
      className={styles.skeleton}
      role="img"
      aria-label={label}
      aria-busy="true"
    />
  );
}
