import { availableParallelism } from 'node:os';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4188;
/** Sift with a made-up feature in every slot, for `slots.spec.ts`. WebKit refuses some ports, such as 4190. */
const SLOTS = 4187;
/** The design book, for `design.spec.ts`. */
const BOOK = 4186;
/** It measures time, so it never runs beside other tests: only when it is asked for by name, as `bun run check` does. */
const SPEED = /speed\.spec/;
// A pet sleeps more at night, so the tests have the same time of day on every Mac.
const safari = { ...devices['Desktop Safari'], viewport: { width: 1512, height: 945 }, timezoneId: 'UTC' };
// Kept in the environment, because every worker reads this file again without the arguments.
if (process.argv.slice(2).some((a) => a.includes('speed'))) process.env.SIFT_SPEED = 'yes';
/** WebKit only, because that is the engine Sift runs on. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: true,
  // A shared CI machine can be too slow for one test. A second try is listed as flaky, so it does not hide.
  retries: process.env.CI ? 1 : 0,
  // GitHub's Mac has three processors, and with more tests than that at once each of them is too slow.
  workers: Math.min(4, availableParallelism()),
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
  outputDir: 'node_modules/.cache/e2e',
  // Recording every test took a third of the time. To record a failing one: bun run test:ui -g "its name" --trace on
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1512, height: 945 }, trace: 'on-first-retry' },
  projects: [
    { name: 'webkit', testIgnore: SPEED, use: safari },
    // No second try, because that would hide a slowdown that shows only half of the time.
    ...(process.env.SIFT_SPEED ? [{ name: 'speed', testMatch: SPEED, retries: 0, use: safari }] : []),
  ],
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
    {
      command: `bun scripts/design.ts show ${BOOK}`,
      url: `http://localhost:${BOOK}`,
      reuseExistingServer: false,
    },
  ],
});
