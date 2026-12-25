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
  workers: process.env.CI ? 2 : 4,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
  outputDir: 'node_modules/.cache/e2e',
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1512, height: 945 }, trace: 'retain-on-failure' },
  projects: [{ name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1512, height: 945 } } }],
  webServer: [
    {
      command: `bunx vite preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
    },
    {
      command: `bunx vite build --mode slots && bunx vite preview --mode slots --port ${SLOTS} --strictPort`,
      url: `http://localhost:${SLOTS}`,
      reuseExistingServer: false,
    },
  ],
});
