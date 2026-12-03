import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { clickHouseImage, postgresImage } from "../index.ts";

const composeDev = new URL("../../../../compose.dev.yaml", import.meta.url);

test.each([clickHouseImage, postgresImage])(
  "compose.dev.yaml runs %s, the version the tests use",
  async (image) => {
    const compose = await readFile(composeDev, "utf8");
    expect(compose).toContain(`image: ${image}\n`);
  },
);
