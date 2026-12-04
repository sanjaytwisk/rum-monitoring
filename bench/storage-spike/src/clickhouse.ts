// A minimal ClickHouse HTTP client on node:http. node:http has no response timeout by default,
// which OPTIMIZE ... FINAL on 100M+ rows needs; fetch would give up after 5 minutes.
import { request } from "node:http";

export type ClickHouse = {
  readonly exec: (sql: string, options?: ExecOptions) => Promise<string>;
  readonly rows: (
    sql: string,
    options?: ExecOptions,
  ) => Promise<ReadonlyArray<Row>>;
};

export type Row = Readonly<Record<string, unknown>>;

export type ExecOptions = {
  readonly params?: Readonly<Record<string, string | number>>;
  readonly settings?: Readonly<Record<string, string | number>>;
  readonly queryId?: string;
  readonly database?: string;
};

export type ClickHouseConfig = {
  readonly url: string;
  readonly user: string;
  readonly password: string;
  readonly database: string;
};

export const makeClickHouse = (config: ClickHouseConfig): ClickHouse => {
  const exec = (sql: string, options: ExecOptions = {}): Promise<string> => {
    const url = new URL(config.url);
    url.searchParams.set("database", options.database ?? config.database);
    for (const [name, value] of Object.entries(options.params ?? {})) {
      url.searchParams.set(`param_${name}`, String(value));
    }
    for (const [name, value] of Object.entries(options.settings ?? {})) {
      url.searchParams.set(name, String(value));
    }
    if (options.queryId !== undefined)
      url.searchParams.set("query_id", options.queryId);
    const auth = Buffer.from(`${config.user}:${config.password}`).toString(
      "base64",
    );

    return new Promise((resolve, reject) => {
      const req = request(
        url,
        { method: "POST", headers: { Authorization: `Basic ${auth}` } },
        (res) => {
          const chunks: Array<Buffer> = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () => {
            const body = Buffer.concat(chunks).toString("utf8");
            if (res.statusCode === 200) resolve(body);
            else
              reject(
                new Error(
                  `ClickHouse ${res.statusCode}: ${body.slice(0, 2000)}\n--- query ---\n${sql.slice(0, 500)}`,
                ),
              );
          });
          res.on("error", reject);
        },
      );
      req.on("error", reject);
      req.end(sql);
    });
  };

  const rows = async (
    sql: string,
    options: ExecOptions = {},
  ): Promise<ReadonlyArray<Row>> => {
    const text = await exec(`${sql}\nFORMAT JSON`, {
      ...options,
      settings: {
        output_format_json_quote_64bit_integers: 0,
        ...options.settings,
      },
    });
    const parsed: unknown = JSON.parse(text);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("data" in parsed) ||
      !Array.isArray(parsed.data)
    ) {
      throw new Error(`Unexpected ClickHouse JSON: ${text.slice(0, 200)}`);
    }
    return parsed.data.filter(
      (row: unknown): row is Row => typeof row === "object" && row !== null,
    );
  };

  return { exec, rows };
};

/** Splits a .sql file into statements on `;` at line ends, dropping `--` comment lines. */
export const statements = (sqlFile: string): ReadonlyArray<string> =>
  sqlFile
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*$/m)
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
