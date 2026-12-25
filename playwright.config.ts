import { defineConfig, devices } from '@playwright/test';

const PORT = 4188;
/** Sift with a made-up feature in every slot, for `slots.spec.ts`. WebKit refuses some ports, such as 4190. */
const SLOTS = 4187;
/** WebKit only, because that is the engine Sift runs on. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: true,
  // A shared CI machine can be too slow for one test. A second try is listed as flaky, so it does not hide.
  retries: process.env.CI ? 1 : 0,
  workers: 4,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
  outputDir: 'node_modules/.cache/e2e',
  // Recording every test took a third of the time. To record a failing one: bun run test:ui -g "its name" --trace on
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1512, height: 945 }, trace: 'on-first-retry' },
  projects: [{ name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1512, height: 945 } } }],
  webServer: [
    {
      command: `bun scripts/ui.ts show ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
    },
    {
      command: `bun scripts/ui.ts slots ${SLOTS}`,
      url: `http://localhost:${SLOTS}`,
      reuseExistingServer: false,
    },
  ],
});
