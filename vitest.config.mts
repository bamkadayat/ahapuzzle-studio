import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // Next.js's guard against secrets reaching the browser; tests aren't a browser.
      "server-only": fileURLToPath(new URL("tests/support/server-only.ts", import.meta.url)),
    },
  },
  // Password hashing is slow on purpose, so tests that sign in often need more time.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 30_000 },
});
