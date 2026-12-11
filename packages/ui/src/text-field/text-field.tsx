import { Field } from "@base-ui/react/field";
import styles from "./text-field.module.css";

/** A labelled text input that shows the browser's validation message. */
export function TextField(props: {
  readonly label: string;
  readonly name: string;
  readonly type?: "text" | "email" | "password";
  readonly autoComplete?: string;
  readonly required?: boolean;
}) {
  return (
    <Field.Root name={props.name} className={styles.field}>
      <Field.Label className={styles.label}>{props.label}</Field.Label>
      <Field.Control
        type={props.type ?? "text"}
        autoComplete={props.autoComplete}
        required={props.required}
        className={styles.input}
      />
      <Field.Error className={styles.error} />
    </Field.Root>
  );
}
