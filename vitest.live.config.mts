import { defineConfig } from "vitest/config";
import path from "node:path";

// Live tests hit the real CoinGecko API using COINGECKO_API_KEY from .env.local.
// Run: npm run test:live
export default defineConfig({
  test: { environment: "node", include: ["tests/live/**/*.test.ts"], testTimeout: 90_000, hookTimeout: 90_000, fileParallelism: false },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "tests/server-only-stub.ts"),
    },
  },
});
