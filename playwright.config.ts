import { defineConfig, devices } from "@playwright/test";

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 35_000,
  retries: 0,
  workers: 2,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:4173",
    launchOptions: {
      executablePath,
      // Headless Shell needs explicit capture approval even with camera permission granted.
      args: ["--use-fake-device-for-media-stream", "--auto-accept-camera-and-microphone-capture"],
    },
    trace: "retain-on-failure",
  },
  webServer: [
    { command: "node scripts/preview.mjs", url: "http://127.0.0.1:4173", reuseExistingServer: !process.env.CI },
    // The signal server for shared sessions. Build with NEXT_PUBLIC_SIGNAL_URL=http://127.0.0.1:8787 to enable those tests.
    { command: "pnpm exec wrangler dev -c workers/signal/wrangler.jsonc --ip 127.0.0.1 --port 8787 --local", port: 8787, reuseExistingServer: !process.env.CI, timeout: 120_000 },
  ],
});
