import { randomId } from "./random-id.ts";

const cookieName = "_rum_s";
/** A Session ends after 30 minutes without a Page View. */
const maxAgeSeconds = 30 * 60;
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** The id in `_rum_s`, unless the cookie is missing, expired or not ours. */
const readSessionId = (): string | undefined => {
  for (const pair of document.cookie.split(";")) {
    const [name, value] = pair.trim().split("=");
    if (name === cookieName && value !== undefined && uuid.test(value)) {
      return value;
    }
  }
  return undefined;
};

/** A first-party cookie on this hostname only, sent on top-level visits. */
const writeCookie = (value: string, maxAge: number): void => {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${cookieName}=${value}; Max-Age=${String(maxAge)}; Path=/; SameSite=Lax${secure}`;
};

/**
 * The current Session's id, or a new one after 30 minutes of inactivity.
 * Either way its expiry starts again from now. Call only with consent.
 */
export const continueSession = (): string => {
  const id = readSessionId() ?? randomId();
  writeCookie(id, maxAgeSeconds);
  return id;
};

/** Deletes `_rum_s` at once. */
export const endSession = (): void => {
  writeCookie("", 0);
};
