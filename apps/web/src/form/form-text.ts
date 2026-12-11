/**
 * The text a form sent for a field: an empty string when the field is missing
 * or holds a file, so a server function always receives a string.
 */
export const formText = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};
