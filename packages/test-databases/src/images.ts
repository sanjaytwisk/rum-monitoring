// The pinned database versions (ADR 0011). compose.dev.yaml uses the same
// images; a test keeps the two in step. Upgrade both together, deliberately.
export const clickHouseImage = "clickhouse/clickhouse-server:26.8.54.12-alpine";
export const postgresImage = "postgres:18.7-alpine";
