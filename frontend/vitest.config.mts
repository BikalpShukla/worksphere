import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  resolve: {
    tsconfigPaths: true,
  },

  test: {
    environment: "jsdom",

    globals: false,

    setupFiles: ["./src/test/setup.ts"],

    include: ["src/**/*.{test,spec}.{ts,tsx}"],

    clearMocks: true,

    restoreMocks: true,

    coverage: {
      provider: "v8",

      reporter: ["text", "html", "json-summary"],

      reportsDirectory: "./coverage",

      include: [
        "src/components/**/*.{ts,tsx}",
        "src/lib/validations/**/*.ts",
      ],

      exclude: [
        "**/*.test.{ts,tsx}",
        "**/*.spec.{ts,tsx}",
        "**/*.d.ts",
      ],
    },
  },
});