import {
  ClickHouseContainer,
  type StartedClickHouseContainer,
} from "@testcontainers/clickhouse";
import { clickHouseImage } from "./images.ts";

/** Starts a throwaway ClickHouse at the pinned version. Stop it in `afterAll`. */
export const startClickHouse = (): Promise<StartedClickHouseContainer> =>
  new ClickHouseContainer(clickHouseImage).start();
