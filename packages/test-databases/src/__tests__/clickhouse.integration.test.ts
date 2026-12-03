import type { StartedClickHouseContainer } from "@testcontainers/clickhouse";
import { beforeAll, expect, test } from "vitest";
import { clickHouseImage, startClickHouse } from "../index.ts";

let clickHouse: StartedClickHouseContainer;

beforeAll(async () => {
  clickHouse = await startClickHouse();
  return async () => {
    await clickHouse.stop();
  };
});

test("starts ClickHouse at the pinned version", async () => {
  const url = new URL(clickHouse.getHttpUrl());
  url.searchParams.set("query", "SELECT version()");
  const response = await fetch(url, {
    headers: {
      "X-ClickHouse-User": clickHouse.getUsername(),
      "X-ClickHouse-Key": clickHouse.getPassword(),
    },
  });

  expect(response.status).toBe(200);
  const version = (await response.text()).trim();
  expect(clickHouseImage).toContain(`:${version}-`);
});
