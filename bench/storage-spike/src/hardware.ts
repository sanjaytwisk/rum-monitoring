// What the benchmark actually ran on, as seen by Node on the host and by ClickHouse in its container.
import { execSync } from "node:child_process";
import { cpus, release, totalmem } from "node:os";
import type { ClickHouse } from "./clickhouse.ts";

export type Hardware = {
  readonly hostCpuModel: string;
  readonly hostLogicalCpus: number;
  readonly hostMemoryGiB: number;
  readonly kernel: string;
  readonly disks: string;
  readonly clickhouseVersion: string;
  readonly clickhouseCpus: number;
  readonly clickhouseMemoryGiB: number;
  readonly settings: Readonly<Record<string, string>>;
};

const finalSettings = [
  "max_threads",
  "max_final_threads",
  "do_not_merge_across_partitions_select_final",
  "enable_automatic_decision_for_merging_across_partitions_for_final",
  "enable_vertical_final",
  "split_parts_ranges_into_intersecting_and_non_intersecting_final",
  "split_intersecting_parts_ranges_into_layers_final",
];

export const probeHardware = async (ch: ClickHouse): Promise<Hardware> => {
  const version = await ch.rows("SELECT version() AS v");
  const metrics = await ch.rows(
    `SELECT metric, value FROM system.asynchronous_metrics
     WHERE metric IN ('CGroupMaxCPU', 'CGroupMemoryTotal', 'NumberOfPhysicalCPUCores', 'OSMemoryTotal')`,
  );
  const metric = (name: string): number =>
    Number(metrics.find((row) => row["metric"] === name)?.["value"] ?? 0);
  const settingRows = await ch.rows(
    "SELECT name, value FROM system.settings WHERE name IN {names:Array(String)}",
    {
      params: {
        names: `[${finalSettings.map((name) => `'${name}'`).join(",")}]`,
      },
    },
  );
  const cgroupCpus = metric("CGroupMaxCPU");
  const cgroupMemory = metric("CGroupMemoryTotal");
  let disks = "unknown";
  try {
    disks = execSync("lsblk -d -n -o NAME,ROTA,SIZE -e 7,11", {
      encoding: "utf8",
    })
      .trim()
      .replace(/\s+/g, " ");
  } catch {
    // lsblk is Linux-only; leave "unknown".
  }
  return {
    hostCpuModel: cpus()[0]?.model ?? "unknown",
    hostLogicalCpus: cpus().length,
    hostMemoryGiB: Number((totalmem() / 2 ** 30).toFixed(1)),
    kernel: release(),
    disks,
    clickhouseVersion: String(version[0]?.["v"] ?? "unknown"),
    clickhouseCpus: cgroupCpus > 0 ? cgroupCpus : cpus().length,
    clickhouseMemoryGiB: Number(
      (
        Math.min(
          cgroupMemory > 0 ? cgroupMemory : Infinity,
          metric("OSMemoryTotal"),
        ) /
        2 ** 30
      ).toFixed(1),
    ),
    settings: Object.fromEntries(
      settingRows.map((row) => [String(row["name"]), String(row["value"])]),
    ),
  };
};
