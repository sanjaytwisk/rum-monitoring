import { defineConfig } from "vitest/config";

// Integration tests pull and start real database containers.
export default defineConfig({
  test: {
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
