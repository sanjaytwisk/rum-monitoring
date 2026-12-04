import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { closeServer, portOf } from "./stub-ingest.ts";

export interface FixtureSite {
  /** The Site's origin; every path on it serves the fixture page. */
  readonly origin: string;
  readonly close: () => Promise<void>;
}

const packageRoot = join(import.meta.dirname, "..", "..");

/** The Collector bundled from source, as the `build` script does. */
const bundleCollector = async (): Promise<string> => {
  const result = await build({
    entryPoints: [join(packageRoot, "src", "index.ts")],
    bundle: true,
    format: "esm",
    target: "es2020",
    write: false,
  });
  const output = result.outputFiles[0];
  if (output === undefined) throw new Error("esbuild produced no output");
  return output.text;
};

let collector: Promise<string> | undefined;

/**
 * A Site on an ephemeral port that embeds the Collector, sending Beacons to
 * `ingestUrl`.
 */
export const startFixtureSite = async (
  ingestUrl: string,
): Promise<FixtureSite> => {
  collector ??= bundleCollector();
  const script = await collector;
  const page = (
    await readFile(join(import.meta.dirname, "page.html"), "utf8")
  ).replace("__INGEST_URL__", ingestUrl);

  const server = createServer((request, response) => {
    if (request.url === "/collector.js") {
      response.writeHead(200, { "content-type": "text/javascript" });
      response.end(script);
    } else if (request.url === "/favicon.ico") {
      response.writeHead(404).end();
    } else {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(page);
    }
  });
  // Another port than the stub ingest's, so Beacons go cross-origin as they
  // do in production.
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${portOf(server.address())}`,
    close: () => closeServer(server),
  };
};
