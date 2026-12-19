import { defineConfig } from "@playwright/test";

// Phone-size smoke test. Point E2E_BASE_URL at the running stack
// (docker compose: http://localhost:8080, dev servers: http://localhost:5173).
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
    viewport: { width: 360, height: 740 },
    acceptDownloads: true,
  },
});
