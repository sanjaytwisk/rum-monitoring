// Entry point: `node src/main.ts load | bench | all`. See ../README.md.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { argv } from "node:process";
import { bench, type BenchResult } from "./bench.ts";
import { makeClickHouse } from "./clickhouse.ts";
import { readConfig } from "./config.ts";
import { probeHardware } from "./hardware.ts";
import { load } from "./load.ts";
import { report } from "./report.ts";

const command = argv[2] ?? "all";
if (!["load", "bench", "all", "report"].includes(command)) {
  console.error("usage: node src/main.ts [load|bench|all|report]");
  process.exit(2);
}

const config = readConfig();
const url = new URL(config.clickhouseUrl);
const ch = makeClickHouse({
  url: `${url.protocol}//${url.host}/`,
  user: decodeURIComponent(url.username) || "default",
  password: decodeURIComponent(url.password),
  database: config.database,
});

const resultsDir = new URL("../results/", import.meta.url);
await mkdir(resultsDir, { recursive: true });
const jsonFile = new URL(`${config.scenario}.json`, resultsDir);
const markdownFile = new URL(`${config.scenario}.md`, resultsDir);

await ch.exec(`CREATE DATABASE IF NOT EXISTS ${config.database}`, {
  database: "default",
});
const hardware = await probeHardware(ch);
console.log(
  `ClickHouse ${hardware.clickhouseVersion}, ${hardware.clickhouseCpus} CPUs, ${hardware.clickhouseMemoryGiB} GiB`,
);

let loadSeconds: number | null = null;
if (command === "load" || command === "all") {
  const loaded = await load(ch, config);
  loadSeconds = loaded.seconds;
  console.log(`load: ${loaded.seconds.toFixed(0)} s`);
}

if (command === "bench" || command === "all") {
  if (loadSeconds === null) {
    const rows = await ch.rows(
      "SELECT value FROM bench_run WHERE key = 'load_seconds'",
    );
    loadSeconds = Number(rows[0]?.["value"] ?? Number.NaN);
  }
  const result = await bench(ch, config, jsonFile.pathname);
  await writeFile(
    jsonFile,
    JSON.stringify({ config, hardware, loadSeconds, ...result }, null, 2),
  );
  await writeFile(markdownFile, report(config, hardware, loadSeconds, result));
  console.log(`wrote ${markdownFile.pathname}`);
}

if (command === "report") {
  // Rebuilds the Markdown from a saved JSON file, e.g. after changing the report layout.
  const saved: unknown = JSON.parse(await readFile(jsonFile, "utf8"));
  if (!isSaved(saved))
    throw new Error(`${jsonFile.pathname} is not a finished benchmark run`);
  await writeFile(
    markdownFile,
    report(saved.config, saved.hardware, saved.loadSeconds, saved),
  );
  console.log(`wrote ${markdownFile.pathname}`);
}

type Saved = BenchResult & {
  readonly config: ReturnType<typeof readConfig>;
  readonly hardware: Awaited<ReturnType<typeof probeHardware>>;
  readonly loadSeconds: number | null;
};

function isSaved(value: unknown): value is Saved {
  return (
    typeof value === "object" &&
    value !== null &&
    "config" in value &&
    "hardware" in value &&
    "measurements" in value
  );
}
