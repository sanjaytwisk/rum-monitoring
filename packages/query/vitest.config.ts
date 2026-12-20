import { defineConfig } from "vitest/config";

// Integration tests pull and start a real ClickHouse container.
export default defineConfig({
  test: {
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
