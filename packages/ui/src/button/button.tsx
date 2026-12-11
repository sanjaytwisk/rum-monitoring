import { Button as BaseButton } from "@base-ui/react/button";
import type { ComponentProps } from "react";
import styles from "./button.module.css";

/** A button styled with the design tokens. */
export function Button(
  props: Omit<ComponentProps<typeof BaseButton>, "className">,
) {
  return <BaseButton {...props} className={styles.button} />;
}
