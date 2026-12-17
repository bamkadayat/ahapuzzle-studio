import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  // Password hashing is slow on purpose, so tests that sign in often need more time.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 30_000 },
});
