import { Beacon } from "@rum/beacon";
import { Option, Schema } from "effect";
import { createServer } from "node:http";
import { closeServer, listenEphemeral } from "./server.ts";

export interface ReceivedBeacon {
  readonly contentType: string | undefined;
  /** The parsed JSON body; `null` when it was not a JSON object. */
  readonly body: Readonly<Record<string, unknown>> | null;
  /** Whether ingest's own Beacon schema accepts the body. */
  readonly decodes: boolean;
}

export interface StubIngest {
  /** The URL to give the Collector's init call. */
  readonly url: string;
  /** Every Beacon received so far, in arrival order. */
  readonly beacons: ReadonlyArray<ReceivedBeacon>;
  readonly close: () => Promise<void>;
}

const decodeBeacon = Schema.decodeUnknownOption(Schema.fromJsonString(Beacon));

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
          decodes: Option.isSome(decodeBeacon(text)),
        });
      }
      response.writeHead(204).end();
    });
  });
  const origin = await listenEphemeral(server);
  return {
    url: `${origin}/`,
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
  const origin = await listenEphemeral(server);
  await closeServer(server);
  return `${origin}/`;
};
