import { defineConfig, devices } from "@playwright/test";

/**
 * CI runs on Linux without a GPU, so WebGL comes from SwiftShader. It must be
 * turned on explicitly, otherwise Chromium refuses the context and the world
 * silently never loads. See PLAN.md "Testing, including headless WebGL".
 */
const swiftShaderArgs = [
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "--ignore-gpu-blocklist",
];

const port = Number(process.env.PORT ?? 3000);
const baseURL = process.env.BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  // SwiftShader on a 2-core CI runner takes over a minute to boot the world,
  // and ready() alone allows 90 s for it.
  timeout: process.env.CI ? 150_000 : 60_000,
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop-chromium",
      testIgnore: /no-webgl\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { args: swiftShaderArgs },
      },
    },
    {
      name: "mobile-chromium",
      testIgnore: /no-webgl\.spec\.ts|budgets\.spec\.ts/,
      use: {
        ...devices["Pixel 7"],
        launchOptions: { args: swiftShaderArgs },
      },
    },
    {
      name: "no-webgl",
      testMatch: /no-webgl\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { args: ["--disable-3d-apis"] },
      },
    },
    {
      name: "webkit",
      testMatch: /entrance\.spec\.ts|a11y\.spec\.ts/,
      use: { ...devices["Desktop Safari"] },
    },
  ],
  webServer: {
    command: process.env.CI ? "npm run start" : "npm run dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { RH_TEST: "1" },
  },
});
