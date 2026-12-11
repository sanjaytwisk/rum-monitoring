import { parse } from "bowser";
import { isbot } from "isbot";

/** What ingest keeps of a User-Agent string, which itself is discarded. */
export interface UserAgent {
  /**
   * A known crawler, monitor or other bot, or a client that sends no
   * User-Agent, which no browser does. Its Beacons are not stored.
   */
  readonly isBot: boolean;
  /** Such as `Chrome` or `Safari`, without a version; empty when unknown. */
  readonly browser: string;
  /** Such as `macOS` or `iOS`, without a version; empty when unknown. */
  readonly os: string;
  /** `desktop`, `mobile`, `tablet` or `tv`; empty when unknown. */
  readonly deviceType: string;
}

/** Reads the browser, OS and device type from a request's User-Agent. */
export const parseUserAgent = (userAgent: string | undefined): UserAgent => {
  if (userAgent === undefined || userAgent === "") {
    return { isBot: true, browser: "", os: "", deviceType: "" };
  }
  const { browser, os, platform } = parse(userAgent);
  return {
    isBot: isbot(userAgent) || platform.type === "bot",
    browser: browser.name ?? "",
    os: os.name ?? "",
    deviceType: platform.type ?? "",
  };
};
