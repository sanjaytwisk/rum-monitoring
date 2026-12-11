import { SignInToken } from "@rum/access";
import {
  deleteCookie,
  getCookie,
  setCookie,
} from "@tanstack/react-start/server";
import { DateTime, type Option, Schema } from "effect";

// The browser's half of a sign-in (ADR 0007). HttpOnly keeps it from page
// scripts; SameSite=Lax keeps it off cross-site posts. `Secure`, the __Host-
// prefix and CSRF protection come with the M5 hardening.
const name = "rum_sign_in";
const options = { httpOnly: true, sameSite: "lax", path: "/" } as const;

/** Sends the token back to the browser until the sign-in expires. */
export const setSignInCookie = (
  token: SignInToken,
  expiresAt: DateTime.Utc,
) => {
  setCookie(name, token, { ...options, expires: DateTime.toDate(expiresAt) });
};

/** The token the browser sent, if it is shaped like one. */
export const readSignInCookie = (): Option.Option<SignInToken> =>
  Schema.decodeUnknownOption(SignInToken)(getCookie(name));

export const clearSignInCookie = () => {
  deleteCookie(name, options);
};
