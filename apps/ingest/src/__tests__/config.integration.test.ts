import { describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { beforeAll } from "vitest";
import { startDatabases } from "./test-ingest.ts";

const main = fileURLToPath(new URL("../main.ts", import.meta.url));

/** Runs ingest's entry point as its own process with exactly this env. */
const start = (env: Record<string, string>) =>
  new Promise<{ code: number | null; output: string }>((exited) => {
    execFile(
      process.execPath,
      [main],
      { env, timeout: 20_000 },
      (error, stdout, stderr) =>
        exited({
          code: error?.code === undefined ? 0 : Number(error.code),
          output: stdout + stderr,
        }),
    );
  });

let env: Record<string, string>;

beforeAll(async () => {
  const databases = await startDatabases();
  env = databases.env;
  return databases.stop;
});

describe("starting ingest without a required environment variable", () => {
  it.each([
    "CLICKHOUSE_URL",
    "CLICKHOUSE_USER",
    "CLICKHOUSE_PASSWORD",
    "CLICKHOUSE_DATABASE",
    "POSTGRES_URL",
  ])("exits with a JSON log line naming %s", async (missing) => {
    const { [missing]: _, ...rest } = env;

    const { code, output } = await start(rest);

    expect(code).not.toBe(0);
    const lines = output.trim().split("\n");
    const logged = lines.map((line) => JSON.parse(line) as unknown);
    expect(JSON.stringify(logged)).toContain(missing);
  });
});
