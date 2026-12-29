import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const e2eDbPath = path.join(os.tmpdir(), "solo_ship_playwright_e2e.db");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: {
    timeout: 15_000,
  },
  use: {
    baseURL: "http://localhost:3000",
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command:
        "python -m uvicorn backend.main:app --host localhost --port 8000 --workers 1",
      cwd: path.resolve(__dirname, ".."),
      url: "http://localhost:8000/health",
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        SOLO_SHIP_DB_PATH: e2eDbPath,
        DATABASE_URL: " ",
        SARVAM_API_KEY: " ",
        SUPABASE_URL: " ",
        SUPABASE_SERVICE_ROLE_KEY: " ",
        SOLO_SHIP_SESSION_SECRET: "playwright-e2e-session-secret-not-for-prod-123456",
        ALLOWED_ORIGINS: "http://localhost:3000,http://127.0.0.1:3000",
      },
    },
    {
      command: "npm run dev -- -H localhost -p 3000",
      cwd: __dirname,
      url: "http://localhost:3000",
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        NEXT_PUBLIC_API_BASE_URL: "http://localhost:8000",
      },
    },
  ],
});
