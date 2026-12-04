import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface ReceivedBeacon {
  readonly contentType: string | undefined;
  /** The parsed JSON body; `null` when it was not a JSON object. */
  readonly body: Readonly<Record<string, unknown>> | null;
}

export interface StubIngest {
  /** The URL to give the Collector's init call. */
  readonly url: string;
  /** Every Beacon received so far, in arrival order. */
  readonly beacons: ReadonlyArray<ReceivedBeacon>;
  readonly close: () => Promise<void>;
}

/** Stands in for ingest on an ephemeral port: it records each Beacon. */
export const startStubIngest = async (): Promise<StubIngest> => {
  const beacons: Array<ReceivedBeacon> = [];
  const server = createServer((request, response) => {
    let text = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      text += chunk;
    });
    request.on("end", () => {
      if (request.method === "POST") {
        beacons.push({
          contentType: request.headers["content-type"],
          body: parseObject(text),
        });
      }
      response.writeHead(204).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${portOf(server.address())}/`,
    beacons,
    close: () => closeServer(server),
  };
};

const parseObject = (text: string): Record<string, unknown> | null => {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null ? { ...parsed } : null;
  } catch {
    return null;
  }
};

/** A URL on a port nothing listens on, so every request to it fails. */
export const unreachableUrl = async (): Promise<string> => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = portOf(server.address());
  await closeServer(server);
  return `http://127.0.0.1:${port}/`;
};

export const portOf = (address: string | AddressInfo | null): number => {
  if (address === null || typeof address === "string") {
    throw new Error("Expected a TCP server address");
  }
  return address.port;
};

export const closeServer = (server: {
  close: (callback: (error?: Error) => void) => unknown;
}): Promise<void> =>
  new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
