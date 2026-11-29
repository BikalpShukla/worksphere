
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",

    globals: false,

    setupFiles: [
      "./tests/integration/setup.ts",
    ],

    include: [
      "tests/integration/**/*.test.ts",
    ],

    isolate: true,

    // Avoid interference between database test files
    fileParallelism: false,

    clearMocks: true,

    restoreMocks: true,

    testTimeout: 20000,

    hookTimeout: 30000,
  },
});
