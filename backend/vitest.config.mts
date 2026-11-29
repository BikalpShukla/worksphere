import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",

    globals: false,

    include: [
      "src/**/*.{test,spec}.ts",
      "tests/**/*.{test,spec}.ts",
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
      ],
    },
  },
});