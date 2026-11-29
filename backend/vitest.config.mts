
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",

    globals: false,

    setupFiles: ["./tests/setup.ts"],

    isolate: true,

    include: [
      "src/**/*.{test,spec}.ts",
      "tests/**/*.{test,spec}.ts",
    ],

    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "tests/integration/**",
    ],

    clearMocks: true,

    restoreMocks: true,

    coverage: {
      provider: "v8",

      reporter: ["text", "html", "json-summary"],

      reportsDirectory: "./coverage",

      include: ["src/**/*.ts"],

      exclude: [
        "**/*.test.ts",
        "**/*.spec.ts",
        "**/*.d.ts",
        "src/generated/**",
      ],
    },
  },
});
