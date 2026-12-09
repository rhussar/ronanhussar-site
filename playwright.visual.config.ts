import { defineConfig, devices } from "@playwright/test";

/**
 * Visual snapshots run on the Mac only, against the installed Chrome with
 * ANGLE on Metal (a real GPU). Baselines are committed but never run in CI,
 * because pixels differ between GPUs.
 */
export default defineConfig({
  testDir: "tests/visual",
  snapshotPathTemplate: "{testDir}/__snapshots__/{testFilePath}/{arg}{ext}",
  timeout: 90_000,
  reporter: "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
  },
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: "disabled" },
  },
  projects: [
    {
      name: "chrome-metal",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chrome",
        launchOptions: { args: ["--use-angle=metal", "--ignore-gpu-blocklist"] },
      },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
    env: { RH_TEST: "1" },
  },
});
