/**
 * Vitest config: loads .env (when present), resolves the "@/" alias like Next.js does, gives each test
 * file its own in-memory database, and falls back to the demo webhook secret.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const env = loadEnv("test", process.cwd(), "");

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    env: {
      ...env,
      STRIPE_WEBHOOK_SECRET: env.STRIPE_WEBHOOK_SECRET || "whsec_mockcard_demo_test_secret",
      DEMO_DB_PATH: ":memory:",
    },
    testTimeout: 60_000,
  },
});
