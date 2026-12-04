import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom", // API route tests opt into Node with: // @vitest-environment node
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          exclude: ["e2e/**", "node_modules/**", "src/**/*.integration.test.ts"],
        },
      },
      {
        // Real-database tests (skipped without TEST_DATABASE_URL) share one database and clear its
        // tables, so their files run one at a time, after the unit tests. In parallel they wipe each
        // other's rows.
        extends: true,
        test: {
          name: "db",
          include: ["src/**/*.integration.test.ts"],
          // `extends: true` merges the root `include`, so drop every other test file here.
          exclude: ["src/**/*.test.tsx", "src/**/!(*.integration).test.ts"],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["e2e/**", "node_modules/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      // All application code counts, including files no test imports yet. Only tests, type
      // declarations and the generated Prisma client are excluded.
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/**/*.d.ts", "src/generated/**"],
      thresholds: { lines: 70 },
    },
  },
});
